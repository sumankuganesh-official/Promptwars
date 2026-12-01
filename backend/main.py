from __future__ import annotations

from datetime import datetime, timezone
import logging
from pathlib import Path
import re
from typing import Any, Dict, List, Optional
import uuid

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from config import ANNOTATED_DIR, UPLOAD_DIR, settings
from models.schemas import (
    AgentRunRequest,
    AnalysisReport,
    Coordinates,
    HealthResponse,
)
from services.demo_data import (
    DEMO_RESOURCES,
    DEMO_SCENARIO,
    ensure_sample_test_images,
)
from services.detection_service import detection_service
from services.geospatial_agent import DEMO_FACILITIES, DEMO_ROADS
from services.orchestrator import run_multi_agent_pipeline
from services.report_store import report_store
from utils.csv_export import build_reports_csv
from utils.geojson_export import build_geojson_feature_collection
from utils.image_processing import (
    cleanup_old_uploads,
    compute_visual_metrics,
    draw_detections,
    extract_exif_gps,
    save_upload_bytes,
)
from utils.security import (
    RateLimitMiddleware,
    SecurityHeadersMiddleware,
    SlidingWindowRateLimiter,
)


logging.basicConfig(
    level=getattr(logging, settings.log_level, logging.INFO),
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("floodguard.api")

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    description="FloodGuard AI — Agentic AI-Powered Disaster Assessment and Emergency Response API",
)

rate_limiter = SlidingWindowRateLimiter(max_requests=settings.rate_limit_per_minute, window_seconds=60)

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware, limiter=rate_limiter)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, exc)
    detail = "Internal server error." if settings.is_production else f"Internal server error: {exc}"
    return JSONResponse(status_code=500, content={"detail": detail})

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


def _safe_filename_token(raw: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]", "", raw)[:40] or "report"


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        version=settings.app_version,
        app_env=settings.app_env,
        yolo_available=detection_service.yolo_available,
        yolo_model=settings.yolo_model_path,
        detector_mode=detection_service.detector_mode,
        detector_note=detection_service.detector_note,
        gemini_configured=settings.gemini_configured,
        gemini_model=settings.gemini_model,
        ai_mode=settings.ai_mode,
        reports_count=len(report_store.list_reports()),
    )


@app.get("/demo/context")
async def get_demo_context() -> Dict[str, Any]:
    """Return clearly labeled DEMO DATA scenario, facilities, roads, resources, and test images."""
    return {
        "scenario": DEMO_SCENARIO,
        "facilities": DEMO_FACILITIES,
        "roads": DEMO_ROADS,
        "resources": DEMO_RESOURCES,
        "sample_images": ensure_sample_test_images(),
        "is_demo_data": True,
    }


@app.post("/analyze", response_model=AnalysisReport)
async def analyze_image(
    file: UploadFile = File(...),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    location_label: Optional[str] = Form(default=None),
    coord_source: Optional[str] = Form(default=None),
    scenario_name: Optional[str] = Form(default=None),
    context_notes: Optional[str] = Form(default=None),
    confidence_threshold: Optional[float] = Form(default=None),
    ai_mode: Optional[str] = Form(default="auto"),
) -> AnalysisReport:
    """
    Validate uploaded JPG/JPEG/PNG image, extract EXIF GPS (if present),
    run YOLO/OpenCV detection, generate annotated image, and execute the 5-agent pipeline.
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing image filename.")

    ext = Path(file.filename).suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png"}:
        raise HTTPException(
            status_code=400,
            detail="Invalid file type. Only JPG, JPEG, and PNG images are supported.",
        )

    max_bytes = settings.max_upload_mb * 1024 * 1024
    content = await file.read(max_bytes + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds {settings.max_upload_mb} MB limit.",
        )

    conf = confidence_threshold if confidence_threshold is not None else settings.detection_confidence
    if not (0.05 <= conf <= 0.95):
        raise HTTPException(status_code=400, detail="confidence_threshold must be between 0.05 and 0.95.")

    if (latitude is None) != (longitude is None):
        raise HTTPException(status_code=400, detail="Both latitude and longitude must be provided together.")

    try:
        saved_name, saved_path = save_upload_bytes(content, file.filename, UPLOAD_DIR)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    annotated_name = f"ann_{saved_name}"
    annotated_path = ANNOTATED_DIR / annotated_name

    try:
        exif_coords = extract_exif_gps(saved_path)
        resolved_coords: Optional[Coordinates] = None

        if latitude is not None and longitude is not None:
            if not (-90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0):
                raise HTTPException(status_code=400, detail="Latitude/longitude out of valid range.")
            src = coord_source if coord_source in {"user_provided", "demo_simulated"} else "user_provided"
            resolved_coords = Coordinates(
                latitude=round(float(latitude), 6),
                longitude=round(float(longitude), 6),
                source=src,  # type: ignore[arg-type]
                location_label=location_label or (
                    "Simulated Demo Coordinate" if src == "demo_simulated" else "User-Provided Coordinate"
                ),
            )
        elif exif_coords is not None:
            resolved_coords = exif_coords
            if location_label:
                resolved_coords.location_label = location_label

        visual_metrics = compute_visual_metrics(saved_path, has_exif_gps=(exif_coords is not None))
        detections, detection_summary = detection_service.detect(saved_path, conf_threshold=conf)
        draw_detections(saved_path, detections, annotated_path)
    except HTTPException:
        saved_path.unlink(missing_ok=True)
        annotated_path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        saved_path.unlink(missing_ok=True)
        annotated_path.unlink(missing_ok=True)
        logger.exception("Image analysis failed for %s: %s", file.filename, exc)
        detail = (
            "Image processing failed. Verify file format and integrity."
            if settings.is_production
            else f"Image processing failed: {exc}"
        )
        raise HTTPException(status_code=400, detail=detail) from exc

    pipeline = await run_multi_agent_pipeline(
        detections=detections,
        detection_summary=detection_summary,
        visual_metrics=visual_metrics,
        coordinates=resolved_coords,
        context_notes=context_notes,
        ai_mode=ai_mode or "auto",
    )

    analysis_id = f"FG-{uuid.uuid4().hex[:6].upper()}"
    safe_original_name = Path(file.filename).name
    report = AnalysisReport(
        analysis_id=analysis_id,
        timestamp=datetime.now(timezone.utc).isoformat(),
        scenario_name=scenario_name or DEMO_SCENARIO["name"],
        is_demo_data=False,
        image_filename=safe_original_name,
        original_image_url=f"/uploads/{saved_name}",
        annotated_image_url=f"/uploads/annotated/{annotated_name}",
        context_notes=context_notes,
        visual_metrics=visual_metrics,
        detection_summary=detection_summary,
        detections=detections,
        coordinates=resolved_coords,
        pipeline=pipeline,
    )

    report_store.add_report(report)
    cleanup_old_uploads(UPLOAD_DIR, ANNOTATED_DIR, max_files=settings.max_stored_uploads)
    logger.info("Completed analysis %s (%s detections, %s)", analysis_id, len(detections), detection_summary.detector_backend)
    return report


@app.post("/analyze/sample", response_model=AnalysisReport)
async def analyze_sample_image(
    sample_id: str = Query(default="sample_uav_corridor"),
    attach_demo_coords: bool = Query(default=True),
    confidence_threshold: float = Query(default=0.25, ge=0.05, le=0.95),
    ai_mode: str = Query(default="auto"),
) -> AnalysisReport:
    """Run the full real detection + 5-agent pipeline on the built-in synthetic UAV flood sample image."""
    samples = ensure_sample_test_images()
    sample = next((s for s in samples if s["id"] == sample_id), samples[0])
    sample_path = UPLOAD_DIR / "demo_samples" / sample["filename"]
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Sample test image not found.")

    visual_metrics = compute_visual_metrics(sample_path, has_exif_gps=False)
    detections, detection_summary = detection_service.detect(sample_path, conf_threshold=confidence_threshold)

    annotated_name = f"ann_sample_{uuid.uuid4().hex[:6]}.png"
    annotated_path = ANNOTATED_DIR / annotated_name
    draw_detections(sample_path, detections, annotated_path)

    coords = None
    if attach_demo_coords:
        coords = Coordinates(
            latitude=sample["suggested_lat"],
            longitude=sample["suggested_lon"],
            source="demo_simulated",
            location_label="Sample UAV Corridor (Simulated Demo Coords)",
        )

    pipeline = await run_multi_agent_pipeline(
        detections=detections,
        detection_summary=detection_summary,
        visual_metrics=visual_metrics,
        coordinates=coords,
        context_notes="Synthetic UAV sample test frame run through live backend detection pipeline.",
        ai_mode=ai_mode,
    )

    report = AnalysisReport(
        analysis_id=f"FG-{uuid.uuid4().hex[:6].upper()}",
        timestamp=datetime.now(timezone.utc).isoformat(),
        scenario_name=DEMO_SCENARIO["name"],
        is_demo_data=False,
        image_filename=sample["filename"],
        original_image_url=sample["url"],
        annotated_image_url=f"/uploads/annotated/{annotated_name}",
        context_notes="Live detection executed on synthetic UAV sample image.",
        visual_metrics=visual_metrics,
        detection_summary=detection_summary,
        detections=detections,
        coordinates=coords,
        pipeline=pipeline,
    )
    report_store.add_report(report)
    cleanup_old_uploads(UPLOAD_DIR, ANNOTATED_DIR, max_files=settings.max_stored_uploads)
    return report


@app.post("/agents/run")
async def run_agents_endpoint(req: AgentRunRequest) -> Dict[str, Any]:
    """
    Execute the 5-agent orchestration pipeline on an existing analysis_id
    or on structured detection/coordinate inputs.
    """
    detections = req.detections or []
    visual_metrics = req.visual_metrics
    coordinates = req.coordinates
    detection_summary = None
    context_notes = req.context_notes

    if req.analysis_id:
        existing = report_store.get_report(req.analysis_id)
        if not existing:
            raise HTTPException(status_code=404, detail=f"Analysis '{req.analysis_id}' not found.")
        if not detections:
            detections = existing.detections
        if visual_metrics is None:
            visual_metrics = existing.visual_metrics
        if coordinates is None:
            coordinates = existing.coordinates
        detection_summary = existing.detection_summary
        if not context_notes:
            context_notes = existing.context_notes

    pipeline = await run_multi_agent_pipeline(
        detections=detections,
        detection_summary=detection_summary,
        visual_metrics=visual_metrics,
        coordinates=coordinates,
        context_notes=context_notes,
        ai_mode=req.ai_mode or "auto",
        affected_population_estimate=req.affected_population_estimate,
    )
    return {
        "analysis_id": req.analysis_id,
        "scenario_name": req.scenario_name,
        "pipeline": pipeline.model_dump(),
    }


@app.get("/reports", response_model=List[AnalysisReport])
async def list_reports() -> List[AnalysisReport]:
    return report_store.list_reports()


@app.post("/reports/reset-demo", response_model=List[AnalysisReport])
async def reset_demo_reports() -> List[AnalysisReport]:
    return report_store.reset_to_demo()


@app.get("/reports/export/csv")
async def export_reports_csv(analysis_id: Optional[str] = Query(default=None)) -> Response:
    reports = report_store.list_reports()
    if analysis_id:
        reports = [r for r in reports if r.analysis_id == analysis_id]
        if not reports:
            raise HTTPException(status_code=404, detail=f"Report '{analysis_id}' not found.")

    csv_text = build_reports_csv(reports)
    safe_id = _safe_filename_token(analysis_id) if analysis_id else ""
    filename = f"floodguard_report_{safe_id}.csv" if analysis_id else "floodguard_all_reports.csv"
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/reports/export/geojson")
async def export_reports_geojson(analysis_id: Optional[str] = Query(default=None)) -> JSONResponse:
    reports = report_store.list_reports()
    if analysis_id:
        reports = [r for r in reports if r.analysis_id == analysis_id]
        if not reports:
            raise HTTPException(status_code=404, detail=f"Report '{analysis_id}' not found.")

    fc = build_geojson_feature_collection(reports)
    safe_id = _safe_filename_token(analysis_id) if analysis_id else ""
    filename = f"floodguard_geo_{safe_id}.geojson" if analysis_id else "floodguard_all_geo.geojson"
    return JSONResponse(
        content=fc,
        media_type="application/geo+json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

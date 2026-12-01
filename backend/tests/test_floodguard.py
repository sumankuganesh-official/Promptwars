from __future__ import annotations

import asyncio
import csv
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image
from PIL.TiffImagePlugin import IFDRational

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import ANNOTATED_DIR, UPLOAD_DIR  # noqa: E402
from main import app  # noqa: E402
from models.schemas import (  # noqa: E402
    BoundingBox,
    Coordinates,
    DamageAssessmentOutput,
    DetectedObject,
    GeospatialOutput,
    VisualMetrics,
)
from services.geospatial_agent import haversine_km, run_geospatial_agent  # noqa: E402
from services.orchestrator import run_multi_agent_pipeline  # noqa: E402
from services.report_store import STORE_PATH, report_store  # noqa: E402
from services.risk_agent import run_risk_prioritisation_agent  # noqa: E402
from utils.csv_export import build_reports_csv  # noqa: E402
from utils.geojson_export import build_geojson_feature_collection  # noqa: E402
from utils.security import SlidingWindowRateLimiter  # noqa: E402


def _make_png_bytes(width: int = 320, height: int = 240, color=(190, 195, 200)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="PNG")
    return buf.getvalue()


def _make_jpeg_with_exif_gps(lat_deg: int = 12, lon_deg: int = 80) -> bytes:
    img = Image.new("RGB", (320, 240), (90, 110, 130))
    exif = Image.Exif()
    gps_ifd = {
        1: "N",
        2: (IFDRational(lat_deg, 1), IFDRational(58, 1), IFDRational(45, 1)),
        3: "E",
        4: (IFDRational(lon_deg, 1), IFDRational(13, 1), IFDRational(17, 1)),
    }
    exif[34853] = gps_ifd  # GPSInfo IFD tag
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return buf.getvalue()


class FloodGuardBackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)
        cls._backup_store = STORE_PATH.read_text(encoding="utf-8") if STORE_PATH.exists() else None
        cls._initial_uploads = set(UPLOAD_DIR.iterdir()) if UPLOAD_DIR.exists() else set()
        cls._initial_annotated = set(ANNOTATED_DIR.iterdir()) if ANNOTATED_DIR.exists() else set()

    @classmethod
    def tearDownClass(cls) -> None:
        if cls._backup_store is not None:
            STORE_PATH.write_text(cls._backup_store, encoding="utf-8")
            report_store._load()
        else:
            report_store.reset_to_demo()

        for p in set(UPLOAD_DIR.iterdir()) - cls._initial_uploads:
            if p.is_file():
                p.unlink(missing_ok=True)
        for p in set(ANNOTATED_DIR.iterdir()) - cls._initial_annotated:
            if p.is_file():
                p.unlink(missing_ok=True)

    def test_01_health_endpoint(self) -> None:
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertIn("detector_mode", body)
        self.assertIn("yolo_available", body)
        self.assertIn("gemini_configured", body)
        self.assertNotIn("gemini_api_key", body)

    def test_02_demo_context_endpoint(self) -> None:
        res = self.client.get("/demo/context")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["is_demo_data"])
        self.assertGreaterEqual(len(body["facilities"]), 1)
        self.assertGreaterEqual(len(body["roads"]), 1)
        self.assertGreaterEqual(len(body["resources"]), 1)

    def test_03_invalid_extension_rejected(self) -> None:
        res = self.client.post(
            "/analyze",
            files={"file": ("malware.exe", b"not-an-image", "application/octet-stream")},
        )
        self.assertEqual(res.status_code, 400)

    def test_04_corrupted_png_rejected(self) -> None:
        res = self.client.post(
            "/analyze",
            files={"file": ("fake.png", b"this is plain text pretending to be png", "image/png")},
        )
        self.assertEqual(res.status_code, 400)

    def test_05_empty_file_rejected(self) -> None:
        res = self.client.post(
            "/analyze",
            files={"file": ("empty.jpg", b"", "image/jpeg")},
        )
        self.assertEqual(res.status_code, 400)

    def test_06_invalid_coordinates_rejected(self) -> None:
        res = self.client.post(
            "/analyze",
            files={"file": ("valid.png", _make_png_bytes(), "image/png")},
            data={"latitude": "99.5", "longitude": "80.2"},
        )
        self.assertEqual(res.status_code, 400)

        res_half = self.client.post(
            "/analyze",
            files={"file": ("valid.png", _make_png_bytes(), "image/png")},
            data={"latitude": "12.9"},
        )
        self.assertEqual(res_half.status_code, 400)

    def test_07_blank_image_missing_gps_returns_unknown_and_unassigned(self) -> None:
        res = self.client.post(
            "/analyze",
            files={"file": ("blank.png", _make_png_bytes(), "image/png")},
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertIsNone(body["coordinates"])
        self.assertEqual(body["pipeline"]["damage_assessment_agent"]["damage_level"], "Unknown")
        self.assertTrue(body["pipeline"]["damage_assessment_agent"]["insufficient_evidence"])
        self.assertEqual(body["pipeline"]["risk_prioritisation_agent"]["priority_level"], "Unassigned")
        self.assertFalse(body["pipeline"]["geospatial_agent"]["georeferenced"])

    def test_08_exif_gps_extraction_and_annotation_created(self) -> None:
        jpg_bytes = _make_jpeg_with_exif_gps(12, 80)
        res = self.client.post(
            "/analyze",
            files={"file": ("geotagged.jpg", jpg_bytes, "image/jpeg")},
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertIsNotNone(body["coordinates"])
        self.assertEqual(body["coordinates"]["source"], "exif_gps")
        self.assertAlmostEqual(body["coordinates"]["latitude"], 12.979167, places=4)
        self.assertAlmostEqual(body["coordinates"]["longitude"], 80.221389, places=4)
        self.assertTrue(body["annotated_image_url"].startswith("/uploads/annotated/ann_"))

    def test_09_sample_analyze_and_detector_honesty(self) -> None:
        res = self.client.post("/analyze/sample?attach_demo_coords=true")
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        summary = body["detection_summary"]
        self.assertIn(summary["detector_backend"], {"ultralytics_yolo", "opencv_fallback"})
        if not summary["model_available"]:
            self.assertEqual(summary["detector_backend"], "opencv_fallback")
        self.assertEqual(len(body["pipeline"]["trace"]), 5)

    def test_10_haversine_and_out_of_coverage_geospatial(self) -> None:
        dist = haversine_km(12.9792, 80.2214, 13.0067, 80.2565)
        self.assertTrue(4.0 < dist < 6.0)

        out_geo = asyncio.run(
            run_geospatial_agent(
                Coordinates(latitude=48.8566, longitude=2.3522, source="user_provided"),
                ai_mode="fallback",
            )
        )
        self.assertTrue(out_geo.georeferenced)
        self.assertEqual(len(out_geo.nearby_facilities), 0)
        self.assertEqual(len(out_geo.nearby_roads), 0)
        self.assertIn("outside", out_geo.accessibility_summary.lower())

    def test_11_risk_scoring_consistency_and_no_arbitrary_high_alerts(self) -> None:
        unknown_dmg = DamageAssessmentOutput(
            execution_mode="deterministic_fallback",
            damage_level="Unknown",
            confidence=0.2,
            infrastructure_indicators=[],
            affected_structures_estimate=0,
            reasoning="Insufficient evidence.",
            insufficient_evidence=True,
            caveat="Test",
        )
        located_geo = asyncio.run(
            run_geospatial_agent(
                Coordinates(latitude=12.9768, longitude=80.2232, source="demo_simulated"),
                ai_mode="fallback",
            )
        )
        risk = asyncio.run(
            run_risk_prioritisation_agent(
                damage_out=unknown_dmg,
                geo_out=located_geo,
                detections=[],
                ai_mode="fallback",
            )
        )
        self.assertEqual(risk.priority_level, "Unassigned")
        self.assertLessEqual(risk.risk_score, 20.0)

    def test_12_orchestrator_order_and_failure_isolation(self) -> None:
        dets = [
            DetectedObject(
                id="d1",
                class_name="person",
                confidence=0.88,
                bbox=BoundingBox(x1=10, y1=10, x2=40, y2=80),
                category="person",
                source="yolo",
            )
        ]
        metrics = VisualMetrics(
            width=640,
            height=480,
            mean_brightness=110.0,
            contrast_std=40.0,
            water_hue_ratio=0.2,
            turbid_water_ratio=0.2,
            edge_density=0.06,
            vegetation_ratio=0.1,
            has_exif_gps=False,
        )
        result = asyncio.run(
            run_multi_agent_pipeline(
                detections=dets,
                visual_metrics=metrics,
                coordinates=Coordinates(latitude=12.9792, longitude=80.2214, source="user_provided"),
                ai_mode="fallback",
            )
        )
        self.assertEqual([t.step for t in result.trace], [1, 2, 3, 4, 5])
        self.assertEqual(result.overall_mode, "deterministic_fallback")

        # Verify stage failure isolation if Agent 2 raises unexpectedly
        with patch("services.orchestrator.run_damage_assessment_agent", side_effect=RuntimeError("boom")):
            degraded = asyncio.run(
                run_multi_agent_pipeline(detections=dets, visual_metrics=metrics, ai_mode="fallback")
            )
            self.assertEqual(degraded.trace[1].status, "degraded")
            self.assertEqual(degraded.damage_assessment_agent.damage_level, "Unknown")
            self.assertEqual(len(degraded.trace), 5)

    def test_13_agents_run_endpoint_and_gemini_fallback(self) -> None:
        res = self.client.post(
            "/agents/run",
            json={
                "scenario_name": "Unit Test Fallback",
                "detections": [
                    {
                        "id": "t1",
                        "class_name": "car",
                        "confidence": 0.9,
                        "bbox": {"x1": 10, "y1": 10, "x2": 100, "y2": 80},
                        "category": "vehicle",
                        "source": "yolo",
                    }
                ],
                "ai_mode": "auto",
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        pipe = res.json()["pipeline"]
        self.assertEqual(len(pipe["trace"]), 5)
        self.assertIn(pipe["overall_mode"], {"deterministic_fallback", "gemini", "hybrid_gemini_fallback"})

    def test_14_csv_and_geojson_exports_integrity(self) -> None:
        # Upload an unlocated image and verify it is excluded from GeoJSON Point features
        res_unlocated = self.client.post(
            "/analyze",
            files={"file": ("=EVIL().png", _make_png_bytes(), "image/png")},
        )
        self.assertEqual(res_unlocated.status_code, 200)
        unlocated_id = res_unlocated.json()["analysis_id"]

        csv_res = self.client.get("/reports/export/csv")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("text/csv", csv_res.headers["content-type"])
        rows = list(csv.DictReader(io.StringIO(csv_res.text)))
        matching = [r for r in rows if r["analysis_id"] == unlocated_id]
        self.assertTrue(len(matching) >= 1)
        # Verify CSV injection neutralization on filename starting with '='
        self.assertTrue(matching[0]["image_filename"].startswith("'="))

        geo_res = self.client.get("/reports/export/geojson")
        self.assertEqual(geo_res.status_code, 200)
        fc = geo_res.json()
        self.assertEqual(fc["type"], "FeatureCollection")
        feature_ids = {f["id"] for f in fc["features"]}
        self.assertNotIn(unlocated_id, feature_ids)
        for feat in fc["features"]:
            self.assertEqual(feat["geometry"]["type"], "Point")
            lon, lat = feat["geometry"]["coordinates"]
            self.assertTrue(-180.0 <= lon <= 180.0 and -90.0 <= lat <= 90.0)

    def test_15_security_headers_and_rate_limiter(self) -> None:
        res = self.client.get("/health")
        self.assertEqual(res.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(res.headers.get("x-frame-options"), "DENY")
        self.assertIn("geolocation=()", res.headers.get("permissions-policy", ""))

        limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
        self.assertTrue(limiter.allow("127.0.0.1:/analyze"))
        self.assertTrue(limiter.allow("127.0.0.1:/analyze"))
        self.assertFalse(limiter.allow("127.0.0.1:/analyze"))
        limiter.reset()
        self.assertTrue(limiter.allow("127.0.0.1:/analyze"))


if __name__ == "__main__":
    unittest.main(verbosity=2)

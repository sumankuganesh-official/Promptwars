from __future__ import annotations

from datetime import datetime, timezone
import logging
import time
from typing import List, Optional
import uuid

from models.schemas import (
    AgentPipelineTrace,
    Coordinates,
    DamageAssessmentOutput,
    DetectedObject,
    DetectionSummary,
    GeospatialOutput,
    ImageAnalysisAgentOutput,
    MultiAgentPipelineResult,
    ResponsePlanOutput,
    RiskFactorBreakdown,
    RiskPrioritisationOutput,
    VisualMetrics,
)
from services.damage_agent import run_damage_assessment_agent
from services.geospatial_agent import run_geospatial_agent
from services.image_agent import run_image_analysis_agent
from services.response_agent import run_response_planning_agent
from services.risk_agent import run_risk_prioritisation_agent


logger = logging.getLogger("floodguard.orchestrator")


async def run_multi_agent_pipeline(
    detections: List[DetectedObject],
    detection_summary: Optional[DetectionSummary] = None,
    visual_metrics: Optional[VisualMetrics] = None,
    coordinates: Optional[Coordinates] = None,
    context_notes: Optional[str] = None,
    ai_mode: str = "auto",
    affected_population_estimate: Optional[int] = None,
) -> MultiAgentPipelineResult:
    """
    Execute the 5-agent FloodGuard AI orchestration pipeline sequentially,
    passing structured Pydantic outputs between stages with per-agent failure isolation.
    """
    trace: List[AgentPipelineTrace] = []

    # Step 1: Image Analysis Agent
    t0 = time.perf_counter()
    try:
        img_out = await run_image_analysis_agent(
            detections=detections,
            detection_summary=detection_summary,
            visual_metrics=visual_metrics,
            context_notes=context_notes,
            ai_mode=ai_mode,
        )
        step1_status = "completed"
    except Exception as exc:
        logger.exception("Agent 1 (Image Analysis) failed: %s", exc)
        step1_status = "degraded"
        img_out = ImageAnalysisAgentOutput(
            execution_mode="deterministic_fallback",
            visual_observations=["Agent 1 encountered a processing error; raw count preserved."],
            key_object_groups={},
            water_presence_indicator="Unclear",
            visibility_quality="Moderate",
            evidence_limitations=["Stage 1 fallback output due to runtime error."],
            summary=f"Observed {len(detections)} object(s); visual summary degraded.",
        )
    trace.append(
        AgentPipelineTrace(
            step=1,
            agent_name=img_out.agent_name,
            status=step1_status,
            execution_mode=img_out.execution_mode,
            duration_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            summary=img_out.summary,
        )
    )

    # Step 2: Damage Assessment Agent
    t1 = time.perf_counter()
    try:
        dmg_out = await run_damage_assessment_agent(
            image_agent_out=img_out,
            detections=detections,
            visual_metrics=visual_metrics,
            context_notes=context_notes,
            ai_mode=ai_mode,
        )
        step2_status = "completed"
    except Exception as exc:
        logger.exception("Agent 2 (Damage Assessment) failed: %s", exc)
        step2_status = "degraded"
        dmg_out = DamageAssessmentOutput(
            execution_mode="deterministic_fallback",
            damage_level="Unknown",
            confidence=0.1,
            infrastructure_indicators=["Damage stage failed; returning Unknown safely."],
            affected_structures_estimate=0,
            reasoning="Damage assessment degraded due to internal stage error.",
            insufficient_evidence=True,
            caveat="Returned Unknown because stage failed.",
        )
    trace.append(
        AgentPipelineTrace(
            step=2,
            agent_name=dmg_out.agent_name,
            status=step2_status,
            execution_mode=dmg_out.execution_mode,
            duration_ms=round((time.perf_counter() - t1) * 1000.0, 2),
            summary=f"Damage: {dmg_out.damage_level} (conf {dmg_out.confidence:.2f}). {dmg_out.reasoning}",
        )
    )

    # Step 3: Geospatial Intelligence Agent
    t2 = time.perf_counter()
    try:
        geo_out = await run_geospatial_agent(
            coordinates=coordinates,
            ai_mode=ai_mode,
        )
        step3_status = "completed"
    except Exception as exc:
        logger.exception("Agent 3 (Geospatial Intelligence) failed: %s", exc)
        step3_status = "degraded"
        geo_out = GeospatialOutput(
            execution_mode="deterministic_fallback",
            georeferenced=False,
            coordinates=None,
            affected_zone_name="Spatial Stage Unavailable",
            nearby_facilities=[],
            nearby_roads=[],
            accessibility_summary="Geospatial stage degraded; verify location manually.",
            spatial_caveat="No location data fabricated after stage failure.",
        )
    trace.append(
        AgentPipelineTrace(
            step=3,
            agent_name=geo_out.agent_name,
            status=step3_status,
            execution_mode=geo_out.execution_mode,
            duration_ms=round((time.perf_counter() - t2) * 1000.0, 2),
            summary=geo_out.accessibility_summary,
        )
    )

    # Step 4: Risk Prioritisation Agent
    t3 = time.perf_counter()
    try:
        risk_out = await run_risk_prioritisation_agent(
            damage_out=dmg_out,
            geo_out=geo_out,
            detections=detections,
            affected_population_estimate=affected_population_estimate,
            ai_mode=ai_mode,
        )
        step4_status = "completed"
    except Exception as exc:
        logger.exception("Agent 4 (Risk Prioritisation) failed: %s", exc)
        step4_status = "degraded"
        risk_out = RiskPrioritisationOutput(
            execution_mode="deterministic_fallback",
            priority_level="Unassigned",
            priority_rank=5,
            risk_score=0.0,
            factor_breakdown=RiskFactorBreakdown(
                damage_score=0.0,
                exposure_score=0.0,
                accessibility_penalty=0.0,
                critical_facility_proximity_score=0.0,
                total_score=0.0,
            ),
            prioritisation_reasons=["Risk scoring degraded due to internal error."],
            summary="Priority unassigned pending manual review.",
        )
    trace.append(
        AgentPipelineTrace(
            step=4,
            agent_name=risk_out.agent_name,
            status=step4_status,
            execution_mode=risk_out.execution_mode,
            duration_ms=round((time.perf_counter() - t3) * 1000.0, 2),
            summary=risk_out.summary,
        )
    )

    # Step 5: Emergency Response Planning Agent
    t4 = time.perf_counter()
    try:
        resp_out = await run_response_planning_agent(
            damage_out=dmg_out,
            geo_out=geo_out,
            risk_out=risk_out,
            ai_mode=ai_mode,
        )
        step5_status = "completed"
    except Exception as exc:
        logger.exception("Agent 5 (Response Planning) failed: %s", exc)
        step5_status = "degraded"
        resp_out = ResponsePlanOutput(
            execution_mode="deterministic_fallback",
            recommended_first_actions=["Escalate to duty officer for manual assessment."],
            resource_allocations=[],
            suggested_routes=["Route planning unavailable due to stage error."],
            target_sector=geo_out.affected_zone_name,
            reasoning="Response stage degraded; human review required.",
        )
    trace.append(
        AgentPipelineTrace(
            step=5,
            agent_name=resp_out.agent_name,
            status=step5_status,
            execution_mode=resp_out.execution_mode,
            duration_ms=round((time.perf_counter() - t4) * 1000.0, 2),
            summary=resp_out.reasoning,
        )
    )

    modes = {t.execution_mode for t in trace}
    if modes == {"gemini"}:
        overall_mode = "gemini"
    elif "gemini" in modes:
        overall_mode = "hybrid_gemini_fallback"
    else:
        overall_mode = "deterministic_fallback"

    return MultiAgentPipelineResult(
        pipeline_id=f"pipe_{uuid.uuid4().hex[:10]}",
        timestamp=datetime.now(timezone.utc).isoformat(),
        overall_mode=overall_mode,
        image_analysis_agent=img_out,
        damage_assessment_agent=dmg_out,
        geospatial_agent=geo_out,
        risk_prioritisation_agent=risk_out,
        response_planning_agent=resp_out,
        trace=trace,
    )

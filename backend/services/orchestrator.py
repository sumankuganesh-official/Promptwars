from __future__ import annotations

from datetime import datetime, timezone
import time
from typing import List, Optional
import uuid

from models.schemas import (
    AgentPipelineTrace,
    Coordinates,
    DetectedObject,
    DetectionSummary,
    MultiAgentPipelineResult,
    VisualMetrics,
)
from services.damage_agent import run_damage_assessment_agent
from services.geospatial_agent import run_geospatial_agent
from services.image_agent import run_image_analysis_agent
from services.response_agent import run_response_planning_agent
from services.risk_agent import run_risk_prioritisation_agent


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
    passing structured Pydantic outputs from each stage to the next.
    """
    trace: List[AgentPipelineTrace] = []

    # Step 1: Image Analysis Agent
    t0 = time.perf_counter()
    img_out = await run_image_analysis_agent(
        detections=detections,
        detection_summary=detection_summary,
        visual_metrics=visual_metrics,
        context_notes=context_notes,
        ai_mode=ai_mode,
    )
    trace.append(
        AgentPipelineTrace(
            step=1,
            agent_name=img_out.agent_name,
            status="completed",
            execution_mode=img_out.execution_mode,
            duration_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            summary=img_out.summary,
        )
    )

    # Step 2: Damage Assessment Agent
    t1 = time.perf_counter()
    dmg_out = await run_damage_assessment_agent(
        image_agent_out=img_out,
        detections=detections,
        visual_metrics=visual_metrics,
        context_notes=context_notes,
        ai_mode=ai_mode,
    )
    trace.append(
        AgentPipelineTrace(
            step=2,
            agent_name=dmg_out.agent_name,
            status="completed",
            execution_mode=dmg_out.execution_mode,
            duration_ms=round((time.perf_counter() - t1) * 1000.0, 2),
            summary=f"Damage: {dmg_out.damage_level} (conf {dmg_out.confidence:.2f}). {dmg_out.reasoning}",
        )
    )

    # Step 3: Geospatial Intelligence Agent
    t2 = time.perf_counter()
    geo_out = await run_geospatial_agent(
        coordinates=coordinates,
        ai_mode=ai_mode,
    )
    trace.append(
        AgentPipelineTrace(
            step=3,
            agent_name=geo_out.agent_name,
            status="completed",
            execution_mode=geo_out.execution_mode,
            duration_ms=round((time.perf_counter() - t2) * 1000.0, 2),
            summary=geo_out.accessibility_summary,
        )
    )

    # Step 4: Risk Prioritisation Agent
    t3 = time.perf_counter()
    risk_out = await run_risk_prioritisation_agent(
        damage_out=dmg_out,
        geo_out=geo_out,
        detections=detections,
        affected_population_estimate=affected_population_estimate,
        ai_mode=ai_mode,
    )
    trace.append(
        AgentPipelineTrace(
            step=4,
            agent_name=risk_out.agent_name,
            status="completed",
            execution_mode=risk_out.execution_mode,
            duration_ms=round((time.perf_counter() - t3) * 1000.0, 2),
            summary=risk_out.summary,
        )
    )

    # Step 5: Emergency Response Planning Agent
    t4 = time.perf_counter()
    resp_out = await run_response_planning_agent(
        damage_out=dmg_out,
        geo_out=geo_out,
        risk_out=risk_out,
        ai_mode=ai_mode,
    )
    trace.append(
        AgentPipelineTrace(
            step=5,
            agent_name=resp_out.agent_name,
            status="completed",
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

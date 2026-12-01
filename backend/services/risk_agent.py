from __future__ import annotations

from typing import List, Optional

from models.schemas import (
    DamageAssessmentOutput,
    DetectedObject,
    GeospatialOutput,
    PriorityLevel,
    RiskFactorBreakdown,
    RiskPrioritisationOutput,
)
from services.gemini_client import call_gemini_json


DAMAGE_BASE_SCORES = {
    "Critical": 45.0,
    "High": 34.0,
    "Moderate": 22.0,
    "Low": 10.0,
    "Unknown": 8.0,
}

SYSTEM_PROMPT = """You are Agent 4 (Risk Prioritisation Agent) in FloodGuard AI.
You are given deterministic factor_breakdown numbers (damage_score, exposure_score, accessibility_penalty, critical_facility_proximity_score, total_score) and priority_level.
Explain transparently WHY the location received that priority using ONLY the supplied telemetry.
Return valid JSON with exact keys:
- prioritisation_reasons: list of 2-4 crisp bullet strings
- summary: concise 2-sentence justification for emergency commanders
"""


async def run_risk_prioritisation_agent(
    damage_out: DamageAssessmentOutput,
    geo_out: GeospatialOutput,
    detections: List[DetectedObject],
    affected_population_estimate: Optional[int] = None,
    ai_mode: str = "auto",
) -> RiskPrioritisationOutput:
    """Agent 4: Compute transparent multi-factor priority level and justification."""
    person_count = sum(1 for d in detections if d.class_name == "person")
    vehicle_count = sum(1 for d in detections if d.category == "vehicle")

    damage_score = DAMAGE_BASE_SCORES.get(damage_out.damage_level, 8.0)

    # Exposure score (0..25)
    pop_est = affected_population_estimate if affected_population_estimate is not None else person_count * 12
    exposure_score = min(25.0, person_count * 4.0 + (pop_est / 25.0) + vehicle_count * 1.5)

    # Accessibility penalty (0..20)
    blocked_roads = sum(1 for r in geo_out.nearby_roads if r.status == "blocked")
    partial_roads = sum(1 for r in geo_out.nearby_roads if r.status == "partially_flooded")
    if not geo_out.georeferenced:
        accessibility_penalty = 5.0  # Unknown access adds modest uncertainty flag
    else:
        accessibility_penalty = min(20.0, blocked_roads * 7.5 + partial_roads * 4.0)

    # Critical facility proximity / impact weight (0..10)
    close_hospitals = sum(
        1 for f in geo_out.nearby_facilities if f.facility_type == "hospital" and f.distance_km <= 4.0
    )
    proximity_score = min(10.0, close_hospitals * 4.0 + (2.0 if geo_out.nearby_facilities else 0.0))

    total_score = round(min(100.0, damage_score + exposure_score + accessibility_penalty + proximity_score), 1)

    if damage_out.insufficient_evidence and not geo_out.georeferenced and len(detections) == 0:
        priority: PriorityLevel = "Unassigned"
        rank = 5
    elif total_score >= 72.0 or damage_out.damage_level == "Critical":
        priority = "P1 - Critical"
        rank = 1
    elif total_score >= 50.0 or damage_out.damage_level == "High":
        priority = "P2 - High"
        rank = 2
    elif total_score >= 28.0 or damage_out.damage_level == "Moderate":
        priority = "P3 - Moderate"
        rank = 3
    else:
        priority = "P4 - Low"
        rank = 4

    breakdown = RiskFactorBreakdown(
        damage_score=round(damage_score, 1),
        exposure_score=round(exposure_score, 1),
        accessibility_penalty=round(accessibility_penalty, 1),
        critical_facility_proximity_score=round(proximity_score, 1),
        total_score=total_score,
    )

    payload = {
        "priority_level": priority,
        "factor_breakdown": breakdown.model_dump(),
        "damage_level": damage_out.damage_level,
        "insufficient_evidence": damage_out.insufficient_evidence,
        "person_detections": person_count,
        "vehicle_detections": vehicle_count,
        "affected_population_estimate": pop_est,
        "georeferenced": geo_out.georeferenced,
        "blocked_roads": blocked_roads,
        "partial_roads": partial_roads,
    }

    gemini_res = await call_gemini_json(SYSTEM_PROMPT, payload, ai_mode=ai_mode)
    if gemini_res and isinstance(gemini_res.get("prioritisation_reasons"), list):
        return RiskPrioritisationOutput(
            execution_mode="gemini",
            priority_level=priority,
            priority_rank=rank,
            risk_score=total_score,
            factor_breakdown=breakdown,
            prioritisation_reasons=[str(x) for x in gemini_res["prioritisation_reasons"][:4]],
            summary=str(gemini_res.get("summary", f"Assigned {priority} with score {total_score}/100.")),
        )

    reasons: List[str] = [
        f"Damage severity ({damage_out.damage_level}) contributed {breakdown.damage_score}/45 pts.",
        f"Human/vehicle exposure ({person_count} person(s), {vehicle_count} vehicle(s)) contributed {breakdown.exposure_score}/25 pts.",
    ]
    if geo_out.georeferenced:
        reasons.append(
            f"Road access constraints ({blocked_roads} blocked, {partial_roads} partially flooded corridors) added {breakdown.accessibility_penalty}/20 pts."
        )
    else:
        reasons.append("Location is un-georeferenced; spatial accessibility remains unverified (+5.0 uncertainty buffer).")

    if priority == "Unassigned":
        summary = "Priority left Unassigned due to insufficient visual damage evidence and missing geospatial coordinates."
    else:
        summary = (
            f"Assigned {priority} (risk score {total_score}/100) in {geo_out.affected_zone_name}, "
            f"driven primarily by {damage_out.damage_level.lower()} estimated damage and access constraints."
        )

    return RiskPrioritisationOutput(
        execution_mode="deterministic_fallback",
        priority_level=priority,
        priority_rank=rank,
        risk_score=total_score,
        factor_breakdown=breakdown,
        prioritisation_reasons=reasons,
        summary=summary,
    )

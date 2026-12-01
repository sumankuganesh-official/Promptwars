from __future__ import annotations

from typing import List

from models.schemas import (
    DamageAssessmentOutput,
    GeospatialOutput,
    ResourceAllocationItem,
    ResponsePlanOutput,
    RiskPrioritisationOutput,
)
from services.gemini_client import call_gemini_json


SYSTEM_PROMPT = """You are Agent 5 (Emergency Response Planning Agent) in FloodGuard AI.
Generate decision-support recommendations for human emergency coordinators.
STRICT RULES:
- Never claim recommendations are verified operational orders.
- Only recommend specific road routes from the provided `open_or_partial_roads` list. If none exist or georeferenced=false, state that field route verification is required.
Return valid JSON with exact keys:
- recommended_first_actions: list of 3-4 actionable decision-support steps
- reasoning: concise 2-sentence explanation for human reviewers
"""


async def run_response_planning_agent(
    damage_out: DamageAssessmentOutput,
    geo_out: GeospatialOutput,
    risk_out: RiskPrioritisationOutput,
    ai_mode: str = "auto",
) -> ResponsePlanOutput:
    """Agent 5: Suggest resource allocations, priorities, and verified-road routes for human review."""
    allocations: List[ResourceAllocationItem] = []

    if risk_out.priority_level == "P1 - Critical":
        allocations = [
            ResourceAllocationItem(
                resource_type="Swift-Water Rescue Boat Team",
                recommended_units=3,
                unit_label="teams",
                rationale="Critical priority and suspected inundation require immediate watercraft access.",
            ),
            ResourceAllocationItem(
                resource_type="Emergency Medical & Triage Unit",
                recommended_units=2,
                unit_label="units",
                rationale="Support potential stranded civilians and rapid stabilization.",
            ),
            ResourceAllocationItem(
                resource_type="High-Capacity Dewatering Pump",
                recommended_units=2,
                unit_label="pumps",
                rationale="Reduce standing water on primary access corridors.",
            ),
        ]
    elif risk_out.priority_level == "P2 - High":
        allocations = [
            ResourceAllocationItem(
                resource_type="Swift-Water Rescue Boat Team",
                recommended_units=2,
                unit_label="teams",
                rationale="High-risk zone requiring rapid evacuation readiness.",
            ),
            ResourceAllocationItem(
                resource_type="High-Clearance Utility Vehicle",
                recommended_units=2,
                unit_label="vehicles",
                rationale="Navigate partially flooded collector roads safely.",
            ),
            ResourceAllocationItem(
                resource_type="Reconnaissance UAV Sortie",
                recommended_units=1,
                unit_label="drone",
                rationale="Re-survey perimeter for changing water levels.",
            ),
        ]
    elif risk_out.priority_level == "P3 - Moderate":
        allocations = [
            ResourceAllocationItem(
                resource_type="Rapid Assessment & Debris Crew",
                recommended_units=1,
                unit_label="crew",
                rationale="Verify road clearance and inspect localized pooling.",
            ),
            ResourceAllocationItem(
                resource_type="Reconnaissance UAV Sortie",
                recommended_units=1,
                unit_label="drone",
                rationale="Monitor upstream drainage trends.",
            ),
        ]
    else:
        allocations = [
            ResourceAllocationItem(
                resource_type="Analyst Verification / Secondary Imagery",
                recommended_units=1,
                unit_label="review",
                rationale="Confirm scene status or acquire geotagged imagery before committing heavy assets.",
            )
        ]

    # Suggest routes ONLY where road status data exists
    suggested_routes: List[str] = []
    if not geo_out.georeferenced:
        suggested_routes.append(
            "No route suggested: image has no GPS coordinates. Geotag or locate sector first."
        )
    elif not geo_out.nearby_roads:
        suggested_routes.append(
            "No local road status records available for this coordinate; consult live municipal GIS before routing."
        )
    else:
        open_roads = [r for r in geo_out.nearby_roads if r.status == "open"]
        partial_roads = [r for r in geo_out.nearby_roads if r.status == "partially_flooded"]
        blocked_roads = [r for r in geo_out.nearby_roads if r.status == "blocked"]

        for r in open_roads:
            suggested_routes.append(f"OPEN CORRIDOR: Use {r.name} ({r.distance_km} km away) — {r.note}")
        for r in partial_roads:
            suggested_routes.append(
                f"HIGH-CLEARANCE ONLY: {r.name} ({r.distance_km} km away) — {r.note}"
            )
        for r in blocked_roads:
            suggested_routes.append(f"AVOID (BLOCKED): {r.name} ({r.distance_km} km away) — {r.note}")

    payload = {
        "target_sector": geo_out.affected_zone_name,
        "priority_level": risk_out.priority_level,
        "damage_level": damage_out.damage_level,
        "insufficient_evidence": damage_out.insufficient_evidence,
        "georeferenced": geo_out.georeferenced,
        "open_or_partial_roads": [
            r.model_dump() for r in geo_out.nearby_roads if r.status in ("open", "partially_flooded")
        ],
        "nearby_facilities": [f.model_dump() for f in geo_out.nearby_facilities[:3]],
        "allocations": [a.model_dump() for a in allocations],
    }

    gemini_res = await call_gemini_json(SYSTEM_PROMPT, payload, ai_mode=ai_mode)
    if gemini_res and isinstance(gemini_res.get("recommended_first_actions"), list):
        return ResponsePlanOutput(
            execution_mode="gemini",
            recommended_first_actions=[str(x) for x in gemini_res["recommended_first_actions"][:4]],
            resource_allocations=allocations,
            suggested_routes=suggested_routes,
            target_sector=geo_out.affected_zone_name,
            reasoning=str(gemini_res.get("reasoning", "Decision-support plan synthesized by Gemini.")),
        )

    # Deterministic fallback actions
    actions: List[str] = []
    if risk_out.priority_level in ("P1 - Critical", "P2 - High"):
        actions.append(
            f"Flag {geo_out.affected_zone_name} for immediate supervisor review ({risk_out.priority_level})."
        )
        if geo_out.nearby_facilities:
            hosp = next((f for f in geo_out.nearby_facilities if f.facility_type == "hospital"), None)
            if hosp:
                actions.append(f"Coordinate staging standby with {hosp.name} ({hosp.distance_km} km).")
        actions.append("Pre-position swift-water rescue and high-clearance transport along verified open corridors.")
        actions.append("Task follow-up UAV pass to confirm water recession or stranded persons before entry.")
    elif risk_out.priority_level == "P3 - Moderate":
        actions.append(f"Schedule field reconnaissance for {geo_out.affected_zone_name} during next dispatch cycle.")
        actions.append("Monitor local drainage and road passability status for escalation.")
    else:
        actions.append("Log observation and request higher-resolution or geotagged imagery if operational concern persists.")
        actions.append("Do not dispatch heavy rescue units until visual damage or location is confirmed.")

    reasoning = (
        f"Recommendations calibrated to {risk_out.priority_level} (risk score {risk_out.risk_score}/100) "
        f"and {len(geo_out.nearby_roads)} local road corridor record(s). All actions are advisory for human commanders."
    )

    return ResponsePlanOutput(
        execution_mode="deterministic_fallback",
        recommended_first_actions=actions,
        resource_allocations=allocations,
        suggested_routes=suggested_routes,
        target_sector=geo_out.affected_zone_name,
        reasoning=reasoning,
    )

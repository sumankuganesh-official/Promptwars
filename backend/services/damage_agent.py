from __future__ import annotations

from typing import List, Optional

from models.schemas import (
    DamageAssessmentOutput,
    DamageLevel,
    DetectedObject,
    ImageAnalysisAgentOutput,
    VisualMetrics,
)
from services.gemini_client import call_gemini_json


SYSTEM_PROMPT = """You are Agent 2 (Damage Assessment Agent) in FloodGuard AI.
Assess visible flood/infrastructure impact conservatively using ONLY the supplied visual observations, detections, and telemetry.
IMPORTANT: If evidence is insufficient (e.g., zero objects and unclear water/structure telemetry, or poor visibility with no indicators), return damage_level="Unknown" and insufficient_evidence=true rather than inventing damage.
Never pretend an object detector directly classified roof collapse or foundation damage.
Return valid JSON with exact keys:
- damage_level: one of ["Unknown", "Low", "Moderate", "High", "Critical"]
- confidence: float 0.0 to 1.0
- infrastructure_indicators: list of concise factual indicator strings
- affected_structures_estimate: integer >= 0
- reasoning: 2-3 sentence transparent explanation
- insufficient_evidence: boolean
- caveat: short caveat string on assessment limits
"""

VALID_LEVELS = {"Unknown", "Low", "Moderate", "High", "Critical"}


async def run_damage_assessment_agent(
    image_agent_out: ImageAnalysisAgentOutput,
    detections: List[DetectedObject],
    visual_metrics: Optional[VisualMetrics],
    context_notes: Optional[str] = None,
    ai_mode: str = "auto",
) -> DamageAssessmentOutput:
    """Agent 2: Evaluate infrastructure indicators and return DamageLevel (or Unknown if insufficient)."""
    payload = {
        "image_analysis": image_agent_out.model_dump(),
        "detection_count": len(detections),
        "detections_sample": [
            {"class": d.class_name, "confidence": d.confidence, "category": d.category}
            for d in detections[:25]
        ],
        "visual_metrics": visual_metrics.model_dump() if visual_metrics else None,
        "context_notes": context_notes,
    }

    gemini_res = await call_gemini_json(SYSTEM_PROMPT, payload, ai_mode=ai_mode)
    if gemini_res and gemini_res.get("damage_level") in VALID_LEVELS:
        level: DamageLevel = gemini_res["damage_level"]
        return DamageAssessmentOutput(
            execution_mode="gemini",
            damage_level=level,
            confidence=round(min(0.95, max(0.1, float(gemini_res.get("confidence", 0.55)))), 2),
            infrastructure_indicators=[str(x) for x in (gemini_res.get("infrastructure_indicators") or [])[:5]],
            affected_structures_estimate=max(0, int(gemini_res.get("affected_structures_estimate", 0))),
            reasoning=str(gemini_res.get("reasoning", "Assessment synthesized by Gemini.")),
            insufficient_evidence=bool(gemini_res.get("insufficient_evidence", level == "Unknown")),
            caveat=str(
                gemini_res.get(
                    "caveat",
                    "Estimated from 2D imagery and object counts; field inspection is required to confirm structural integrity.",
                )
            ),
        )

    # Deterministic rule-based damage assessment
    person_count = sum(1 for d in detections if d.class_name == "person")
    vehicle_count = sum(1 for d in detections if d.category == "vehicle")
    watercraft_count = sum(1 for d in detections if d.category == "watercraft")
    structure_count = sum(1 for d in detections if d.category == "structure")

    water_ratio = 0.0
    if visual_metrics:
        water_ratio = visual_metrics.water_hue_ratio + visual_metrics.turbid_water_ratio

    # Guard against inventing damage when evidence is genuinely absent
    if (
        len(detections) == 0
        and (visual_metrics is None or (water_ratio < 0.10 and visual_metrics.edge_density < 0.04))
        and not context_notes
    ):
        return DamageAssessmentOutput(
            execution_mode="deterministic_fallback",
            damage_level="Unknown",
            confidence=0.25,
            infrastructure_indicators=[
                "Insufficient object detections and negligible floodwater/structural signatures in frame."
            ],
            affected_structures_estimate=0,
            reasoning=(
                "Image evidence is insufficient to verify disaster damage: no target objects were detected "
                "and surface water/structural telemetry does not indicate clear inundation or impact."
            ),
            insufficient_evidence=True,
            caveat="Returned Unknown to avoid fabricating damage without clear visual evidence.",
        )

    if visual_metrics is None and len(detections) == 0:
        return DamageAssessmentOutput(
            execution_mode="deterministic_fallback",
            damage_level="Unknown",
            confidence=0.2,
            infrastructure_indicators=["No visual metrics or object detections supplied."],
            affected_structures_estimate=0,
            reasoning="Cannot estimate damage without visual telemetry or detected objects.",
            insufficient_evidence=True,
            caveat="Returned Unknown because evidence is missing.",
        )

    indicators: List[str] = []
    severity_points = 0.0

    if water_ratio >= 0.40:
        severity_points += 38.0
        indicators.append(f"Extensive floodwater/turbid surface signature ({water_ratio * 100:.1f}% frame area).")
    elif water_ratio >= 0.22:
        severity_points += 24.0
        indicators.append(f"Moderate surface water coverage ({water_ratio * 100:.1f}% frame area).")
    elif water_ratio >= 0.10:
        severity_points += 10.0
        indicators.append(f"Localized water signature ({water_ratio * 100:.1f}% frame area).")

    if person_count > 0:
        severity_points += min(24.0, person_count * 6.0)
        indicators.append(f"{person_count} person(s) detected within scene (human exposure indicator).")

    if vehicle_count > 0:
        severity_points += min(18.0, vehicle_count * 4.5)
        indicators.append(f"{vehicle_count} vehicle(s) detected; potential road obstruction or stranded assets.")

    if watercraft_count > 0:
        severity_points += min(16.0, watercraft_count * 8.0)
        indicators.append(f"{watercraft_count} watercraft detected, consistent with inundated access routes.")

    if structure_count > 0:
        severity_points += min(14.0, structure_count * 3.5)
        indicators.append(f"{structure_count} structural/road-furniture candidate(s) observed.")

    notes_lower = (context_notes or "").lower()
    if any(k in notes_lower for k in ("submerged", "breach", "collapsed", "critical", "trapped")):
        severity_points += 18.0
        indicators.append("Operator context notes cite severe flood/structural conditions.")

    if not indicators:
        indicators.append("Minimal impact indicators observed across object and color telemetry.")

    if severity_points >= 68:
        level = "Critical"
        conf = 0.78
    elif severity_points >= 46:
        level = "High"
        conf = 0.72
    elif severity_points >= 24:
        level = "Moderate"
        conf = 0.66
    else:
        level = "Low"
        conf = 0.58

    affected_est = structure_count + (1 if vehicle_count >= 2 and water_ratio >= 0.2 else 0)

    reasoning = (
        f"Classified as {level} (score {severity_points:.0f}/100) based on "
        f"{len(detections)} detected object(s) and {image_agent_out.water_presence_indicator.lower()}. "
        f"This reflects estimated surface/exposure severity rather than verified structural engineering inspection."
    )

    return DamageAssessmentOutput(
        execution_mode="deterministic_fallback",
        damage_level=level,
        confidence=conf,
        infrastructure_indicators=indicators,
        affected_structures_estimate=affected_est,
        reasoning=reasoning,
        insufficient_evidence=False,
        caveat="Estimated damage assessment inferred from visible detections and surface water cues; requires human verification.",
    )

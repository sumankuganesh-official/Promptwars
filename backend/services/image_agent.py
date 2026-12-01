from __future__ import annotations

from typing import Dict, List, Optional

from models.schemas import (
    DetectedObject,
    DetectionSummary,
    ImageAnalysisAgentOutput,
    VisualMetrics,
)
from services.gemini_client import call_gemini_json


SYSTEM_PROMPT = """You are Agent 1 (Image Analysis Agent) in FloodGuard AI, a disaster assessment decision-support system.
You receive objective object detections and OpenCV visual telemetry (never raw unverified claims).
Return valid JSON with exact keys:
- visual_observations: list of concise strings citing only observed detections and pixel telemetry
- water_presence_indicator: one of ["High Water Signature", "Moderate Water Signature", "Low Water Signature", "Unclear"]
- visibility_quality: one of ["Good", "Moderate", "Poor / Low Light"]
- evidence_limitations: list of strings noting model/image limitations
- summary: concise 2-sentence factual summary distinguishing observed detections from inferred context
"""


async def run_image_analysis_agent(
    detections: List[DetectedObject],
    detection_summary: Optional[DetectionSummary],
    visual_metrics: Optional[VisualMetrics],
    context_notes: Optional[str] = None,
    ai_mode: str = "auto",
) -> ImageAnalysisAgentOutput:
    """Agent 1: Interpret object detection counts and image telemetry into structured visual observations."""
    group_counts: Dict[str, int] = {}
    for det in detections:
        group_counts[det.category] = group_counts.get(det.category, 0) + 1

    payload = {
        "total_detections": len(detections),
        "class_counts": detection_summary.class_counts if detection_summary else {},
        "detector_backend": detection_summary.detector_backend if detection_summary else "manual_or_demo",
        "group_counts": group_counts,
        "visual_metrics": visual_metrics.model_dump() if visual_metrics else None,
        "context_notes": context_notes,
    }

    gemini_res = await call_gemini_json(SYSTEM_PROMPT, payload, ai_mode=ai_mode)
    if gemini_res and isinstance(gemini_res.get("visual_observations"), list):
        return ImageAnalysisAgentOutput(
            execution_mode="gemini",
            visual_observations=[str(x) for x in gemini_res["visual_observations"][:6]],
            key_object_groups=group_counts,
            water_presence_indicator=str(gemini_res.get("water_presence_indicator", "Unclear")),
            visibility_quality=str(gemini_res.get("visibility_quality", "Moderate")),
            evidence_limitations=[str(x) for x in (gemini_res.get("evidence_limitations") or [])[:4]],
            summary=str(gemini_res.get("summary", "Visual telemetry processed via Gemini.")),
        )

    # Deterministic rule-based fallback
    observations: List[str] = []
    limitations: List[str] = []

    if detections:
        cls_summary = ", ".join(
            f"{cnt} {cls}" for cls, cnt in sorted((detection_summary.class_counts if detection_summary else {}).items())
        )
        if not cls_summary:
            cls_summary = f"{len(detections)} detected objects"
        observations.append(f"Detector identified {len(detections)} object(s): {cls_summary}.")
    else:
        observations.append("No target COCO/object classes exceeded the confidence threshold in this frame.")

    water_indicator = "Unclear"
    visibility = "Moderate"

    if visual_metrics:
        combined_water = visual_metrics.water_hue_ratio + visual_metrics.turbid_water_ratio
        if combined_water >= 0.35:
            water_indicator = "High Water Signature"
            observations.append(
                f"Color telemetry shows elevated water-hue/turbid surface coverage ({combined_water * 100:.1f}% of frame)."
            )
        elif combined_water >= 0.16:
            water_indicator = "Moderate Water Signature"
            observations.append(
                f"Moderate water-like/turbid pixel ratio detected ({combined_water * 100:.1f}% of frame)."
            )
        else:
            water_indicator = "Low Water Signature"
            observations.append(
                f"Low surface water signature in HSV color profile ({combined_water * 100:.1f}% of frame)."
            )

        if visual_metrics.mean_brightness < 65 or visual_metrics.contrast_std < 28:
            visibility = "Poor / Low Light"
            limitations.append("Low brightness or contrast reduces visual verification certainty.")
        elif visual_metrics.mean_brightness >= 95 and visual_metrics.contrast_std >= 38:
            visibility = "Good"
        else:
            visibility = "Moderate"

        observations.append(
            f"Frame resolution {visual_metrics.width}x{visual_metrics.height}px; "
            f"edge density {visual_metrics.edge_density * 100:.1f}%."
        )
    else:
        limitations.append("Pixel-level OpenCV telemetry was not attached to this agent run.")

    if detection_summary and detection_summary.detector_backend == "opencv_fallback":
        limitations.append(
            "Ran OpenCV fallback detector instead of YOLOv8 weights; structural candidates are heuristic."
        )
    else:
        limitations.append(
            "Pretrained COCO object detectors identify discrete objects (people, vehicles, boats), not floodwater depth or structural cracks directly."
        )

    summary = (
        f"Detected {len(detections)} object(s) across {len(group_counts)} category group(s) with "
        f"{water_indicator.lower()} and {visibility.lower()} visibility."
    )

    return ImageAnalysisAgentOutput(
        execution_mode="deterministic_fallback",
        visual_observations=observations,
        key_object_groups=group_counts,
        water_presence_indicator=water_indicator,
        visibility_quality=visibility,
        evidence_limitations=limitations,
        summary=summary,
    )

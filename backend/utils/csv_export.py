from __future__ import annotations

import csv
import io
from typing import List

from models.schemas import AnalysisReport


CSV_COLUMNS = [
    "analysis_id",
    "timestamp",
    "scenario_name",
    "data_origin",
    "image_filename",
    "object_class",
    "confidence_score",
    "bbox_x1",
    "bbox_y1",
    "bbox_x2",
    "bbox_y2",
    "latitude",
    "longitude",
    "coordinate_source",
    "damage_assessment",
    "damage_confidence",
    "priority_level",
    "risk_score",
    "agent_recommendations",
]


def build_reports_csv(reports: List[AnalysisReport]) -> str:
    """Serialize analysis reports and detections into structured CSV."""
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=CSV_COLUMNS)
    writer.writeheader()

    for report in reports:
        origin = "DEMO_DATA" if report.is_demo_data else "UPLOADED_ANALYSIS"
        lat = report.coordinates.latitude if report.coordinates else ""
        lon = report.coordinates.longitude if report.coordinates else ""
        coord_src = report.coordinates.source if report.coordinates else "none"
        damage = report.pipeline.damage_assessment_agent.damage_level
        damage_conf = report.pipeline.damage_assessment_agent.confidence
        priority = report.pipeline.risk_prioritisation_agent.priority_level
        risk_score = report.pipeline.risk_prioritisation_agent.risk_score
        recs = " | ".join(report.pipeline.response_planning_agent.recommended_first_actions)

        if not report.detections:
            writer.writerow(
                {
                    "analysis_id": report.analysis_id,
                    "timestamp": report.timestamp,
                    "scenario_name": report.scenario_name,
                    "data_origin": origin,
                    "image_filename": report.image_filename,
                    "object_class": "none_detected",
                    "confidence_score": "",
                    "bbox_x1": "",
                    "bbox_y1": "",
                    "bbox_x2": "",
                    "bbox_y2": "",
                    "latitude": lat,
                    "longitude": lon,
                    "coordinate_source": coord_src,
                    "damage_assessment": damage,
                    "damage_confidence": damage_conf,
                    "priority_level": priority,
                    "risk_score": risk_score,
                    "agent_recommendations": recs,
                }
            )
            continue

        for det in report.detections:
            writer.writerow(
                {
                    "analysis_id": report.analysis_id,
                    "timestamp": report.timestamp,
                    "scenario_name": report.scenario_name,
                    "data_origin": origin,
                    "image_filename": report.image_filename,
                    "object_class": det.class_name,
                    "confidence_score": round(det.confidence, 4),
                    "bbox_x1": round(det.bbox.x1, 2),
                    "bbox_y1": round(det.bbox.y1, 2),
                    "bbox_x2": round(det.bbox.x2, 2),
                    "bbox_y2": round(det.bbox.y2, 2),
                    "latitude": lat,
                    "longitude": lon,
                    "coordinate_source": coord_src,
                    "damage_assessment": damage,
                    "damage_confidence": damage_conf,
                    "priority_level": priority,
                    "risk_score": risk_score,
                    "agent_recommendations": recs,
                }
            )

    return output.getvalue()

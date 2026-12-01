from __future__ import annotations

from typing import Any, Dict, List
from models.schemas import AnalysisReport


def build_geojson_feature_collection(reports: List[AnalysisReport]) -> Dict[str, Any]:
    """
    Build a strict RFC 7946 GeoJSON FeatureCollection.
    Only records with explicit coordinates are emitted as Point Features;
    un-georeferenced uploads are excluded rather than assigned fabricated coordinates.
    """
    features: List[Dict[str, Any]] = []

    for report in reports:
        if report.coordinates is None:
            continue

        coords = report.coordinates
        class_counts = report.detection_summary.class_counts
        damage = report.pipeline.damage_assessment_agent
        risk = report.pipeline.risk_prioritisation_agent
        resp = report.pipeline.response_planning_agent

        features.append(
            {
                "type": "Feature",
                "id": report.analysis_id,
                "geometry": {
                    "type": "Point",
                    "coordinates": [coords.longitude, coords.latitude],
                },
                "properties": {
                    "analysis_id": report.analysis_id,
                    "timestamp": report.timestamp,
                    "scenario_name": report.scenario_name,
                    "is_demo_data": report.is_demo_data,
                    "coordinate_source": coords.source,
                    "location_label": coords.location_label or report.pipeline.geospatial_agent.affected_zone_name,
                    "total_detected_objects": report.detection_summary.total_objects,
                    "class_counts": class_counts,
                    "detector_backend": report.detection_summary.detector_backend,
                    "damage_level": damage.damage_level,
                    "damage_confidence": damage.confidence,
                    "affected_structures_estimate": damage.affected_structures_estimate,
                    "priority_level": risk.priority_level,
                    "risk_score": risk.risk_score,
                    "recommended_first_actions": resp.recommended_first_actions,
                    "human_review_notice": resp.human_review_notice,
                },
            }
        )

    return {
        "type": "FeatureCollection",
        "metadata": {
            "generated_by": "FloodGuard AI",
            "included_georeferenced_reports": len(features),
            "total_reports_inspected": len(reports),
            "note": (
                "Only reports with valid EXIF GPS, user-provided coordinates, "
                "or explicitly marked demo coordinates are included as GeoJSON Points."
            ),
        },
        "features": features,
    }

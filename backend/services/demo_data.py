from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np

from config import UPLOAD_DIR
from models.schemas import (
    AgentPipelineTrace,
    AnalysisReport,
    BoundingBox,
    Coordinates,
    DamageAssessmentOutput,
    DetectedObject,
    DetectionSummary,
    GeospatialOutput,
    ImageAnalysisAgentOutput,
    MultiAgentPipelineResult,
    NearbyFacility,
    NearbyRoad,
    ResourceAllocationItem,
    ResponsePlanOutput,
    RiskFactorBreakdown,
    RiskPrioritisationOutput,
    VisualMetrics,
)
from services.geospatial_agent import DEMO_FACILITIES, DEMO_ROADS, haversine_km


DEMO_SCENARIO = {
    "id": "demo_monsoon_sector4",
    "name": "DEMO: Coastal Monsoon Surge — Sector 4 Basin",
    "region": "Adyar–Velachery Urban Floodplain (Simulated)",
    "status": "Active Demonstration",
    "is_demo_data": True,
}

DEMO_RESOURCES = [
    {
        "id": "res_boats",
        "resource_type": "Swift-Water Rescue Boat Team",
        "total_available": 8,
        "allocated": 5,
        "unit": "teams",
        "staging_base": "Taramani Swift-Water Rescue Station (DEMO)",
        "status": "Ready / Partially Deployed",
        "is_demo_data": True,
    },
    {
        "id": "res_med",
        "resource_type": "Emergency Medical & Triage Unit",
        "total_available": 6,
        "allocated": 3,
        "unit": "units",
        "staging_base": "Velachery Relief & Trauma Center (DEMO)",
        "status": "Active",
        "is_demo_data": True,
    },
    {
        "id": "res_pumps",
        "resource_type": "High-Capacity Dewatering Pump",
        "total_available": 10,
        "allocated": 4,
        "unit": "pumps",
        "staging_base": "Sector 4 Forward Command Post (DEMO)",
        "status": "Ready",
        "is_demo_data": True,
    },
    {
        "id": "res_uav",
        "resource_type": "Reconnaissance UAV Sortie",
        "total_available": 4,
        "allocated": 2,
        "unit": "drones",
        "staging_base": "Sector 4 Forward Command Post (DEMO)",
        "status": "Airborne / Standby",
        "is_demo_data": True,
    },
    {
        "id": "res_trucks",
        "resource_type": "High-Clearance Utility Vehicle",
        "total_available": 12,
        "allocated": 6,
        "unit": "vehicles",
        "staging_base": "Guindy High-Ground Civic Shelter (DEMO)",
        "status": "Active",
        "is_demo_data": True,
    },
]


def _make_demo_nearby(lat: float, lon: float) -> tuple[List[NearbyFacility], List[NearbyRoad]]:
    facilities = [
        NearbyFacility(
            id=f["id"],
            name=f["name"],
            facility_type=f["facility_type"],
            latitude=f["latitude"],
            longitude=f["longitude"],
            distance_km=haversine_km(lat, lon, f["latitude"], f["longitude"]),
            status=f["status"],
            capacity_note=f["capacity_note"],
            is_demo_data=True,
        )
        for f in DEMO_FACILITIES
    ]
    facilities.sort(key=lambda x: x.distance_km)

    roads = [
        NearbyRoad(
            id=r["id"],
            name=r["name"],
            road_type=r["road_type"],
            status=r["status"],
            distance_km=haversine_km(lat, lon, r["latitude"], r["longitude"]),
            note=r["note"],
            is_demo_data=True,
        )
        for r in DEMO_ROADS
    ]
    roads.sort(key=lambda x: x.distance_km)
    return facilities, roads


def ensure_sample_test_images() -> List[Dict[str, str]]:
    """Create deterministic synthetic aerial/UAV test images locally so solo evaluators can test upload/analysis immediately."""
    demo_dir = UPLOAD_DIR / "demo_samples"
    demo_dir.mkdir(parents=True, exist_ok=True)

    sample1 = demo_dir / "demo_uav_flood_corridor.png"
    if not sample1.exists():
        img = np.zeros((540, 960, 3), dtype=np.uint8)
        # Turbid floodwater background
        img[:, :] = (92, 108, 95)
        # Submerged road strip
        cv2.rectangle(img, (0, 200), (960, 340), (74, 82, 86), -1)
        # Elevated embankment strip
        cv2.rectangle(img, (0, 0), (960, 145), (56, 86, 62), -1)
        # Rectangular rooftop structures
        cv2.rectangle(img, (90, 45), (250, 130), (165, 175, 185), -1)
        cv2.rectangle(img, (320, 40), (490, 128), (150, 162, 175), -1)
        cv2.rectangle(img, (630, 380), (830, 495), (160, 170, 180), -1)
        # Stranded vehicle shapes
        cv2.rectangle(img, (280, 245), (365, 290), (42, 72, 210), -1)
        cv2.rectangle(img, (510, 235), (605, 285), (200, 210, 218), -1)
        # Subtle water ripple lines
        for y in range(160, 530, 24):
            cv2.line(img, (20, y), (940, y + 4), (112, 128, 114), 1)
        cv2.putText(
            img,
            "SYNTHETIC UAV TEST FRAME (FLOOD CORRIDOR)",
            (20, 28),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.6,
            (225, 240, 245),
            2,
        )
        cv2.imwrite(str(sample1), img)

    return [
        {
            "id": "sample_uav_corridor",
            "label": "Synthetic UAV Flood Corridor (Test Image)",
            "filename": "demo_uav_flood_corridor.png",
            "url": "/uploads/demo_samples/demo_uav_flood_corridor.png",
            "suggested_lat": 12.9768,
            "suggested_lon": 80.2232,
        }
    ]


def build_demo_reports() -> List[AnalysisReport]:
    """Generate clearly labeled DEMO DATA reports covering Critical, High, and Moderate flood zones."""
    now = datetime.now(timezone.utc)

    # Demo Report 1: Velachery Low-Lying Residential Basin (Critical)
    lat1, lon1 = 12.9768, 80.2232
    fac1, roads1 = _make_demo_nearby(lat1, lon1)
    dets1 = [
        DetectedObject(
            id="demo_det_101",
            class_name="person",
            confidence=0.89,
            bbox=BoundingBox(x1=142, y1=210, x2=174, y2=278),
            category="person",
            source="demo_simulated",
        ),
        DetectedObject(
            id="demo_det_102",
            class_name="person",
            confidence=0.84,
            bbox=BoundingBox(x1=186, y1=214, x2=216, y2=280),
            category="person",
            source="demo_simulated",
        ),
        DetectedObject(
            id="demo_det_103",
            class_name="car",
            confidence=0.91,
            bbox=BoundingBox(x1=310, y1=240, x2=415, y2=296),
            category="vehicle",
            source="demo_simulated",
        ),
        DetectedObject(
            id="demo_det_104",
            class_name="truck",
            confidence=0.86,
            bbox=BoundingBox(x1=470, y1=220, x2=610, y2=295),
            category="vehicle",
            source="demo_simulated",
        ),
        DetectedObject(
            id="demo_det_105",
            class_name="boat",
            confidence=0.79,
            bbox=BoundingBox(x1=650, y1=310, x2=765, y2=368),
            category="watercraft",
            source="demo_simulated",
        ),
    ]
    r1 = AnalysisReport(
        analysis_id="DEMO-FG-101",
        timestamp=(now - timedelta(minutes=28)).isoformat(),
        scenario_name=DEMO_SCENARIO["name"],
        is_demo_data=True,
        image_filename="demo_velachery_basin_uav.png",
        original_image_url="/uploads/demo_samples/demo_uav_flood_corridor.png",
        annotated_image_url="/uploads/demo_samples/demo_uav_flood_corridor.png",
        context_notes="DEMO DATA: Simulated UAV pass over Velachery Main Causeway residential basin.",
        visual_metrics=VisualMetrics(
            width=960,
            height=540,
            mean_brightness=114.2,
            contrast_std=41.8,
            water_hue_ratio=0.18,
            turbid_water_ratio=0.31,
            edge_density=0.072,
            vegetation_ratio=0.12,
            has_exif_gps=False,
        ),
        detection_summary=DetectionSummary(
            total_objects=5,
            class_counts={"person": 2, "car": 1, "truck": 1, "boat": 1},
            detector_backend="demo_simulated",
            model_name="Simulated Benchmark Dataset (DEMO)",
            model_available=True,
            confidence_threshold=0.25,
            inference_ms=42.0,
            note="DEMO DATA: Pre-seeded demonstration detections for Sector 4 walkthrough.",
        ),
        detections=dets1,
        coordinates=Coordinates(
            latitude=lat1,
            longitude=lon1,
            source="demo_simulated",
            location_label="Velachery South Basin (DEMO)",
        ),
        pipeline=MultiAgentPipelineResult(
            pipeline_id="demo_pipe_101",
            timestamp=(now - timedelta(minutes=28)).isoformat(),
            overall_mode="deterministic_fallback",
            image_analysis_agent=ImageAnalysisAgentOutput(
                execution_mode="deterministic_fallback",
                visual_observations=[
                    "DEMO DATA: 5 objects observed (2 persons, 1 car, 1 truck, 1 boat).",
                    "Turbid + surface water signature covers 49.0% of frame area.",
                ],
                key_object_groups={"person": 2, "vehicle": 2, "watercraft": 1},
                water_presence_indicator="High Water Signature",
                visibility_quality="Good",
                evidence_limitations=["Simulated demonstration frame; field verification required."],
                summary="High surface water signature with stranded vehicles and exposed pedestrians along causeway.",
            ),
            damage_assessment_agent=DamageAssessmentOutput(
                execution_mode="deterministic_fallback",
                damage_level="Critical",
                confidence=0.81,
                infrastructure_indicators=[
                    "Extensive turbid floodwater signature (49% frame area).",
                    "Two vehicles partially encircled along main arterial corridor.",
                    "Watercraft activity indicates road impassability.",
                ],
                affected_structures_estimate=14,
                reasoning="Simulated inundation exceeds arterial road capacity with direct civilian exposure.",
                insufficient_evidence=False,
                caveat="DEMO DATA: Estimated severity for prototype demonstration.",
            ),
            geospatial_agent=GeospatialOutput(
                execution_mode="deterministic_fallback",
                georeferenced=True,
                coordinates=Coordinates(
                    latitude=lat1,
                    longitude=lon1,
                    source="demo_simulated",
                    location_label="Velachery South Basin (DEMO)",
                ),
                affected_zone_name="Velachery South Basin (DEMO)",
                nearby_facilities=fac1[:3],
                nearby_roads=roads1,
                accessibility_summary="Primary Velachery Main Causeway marked blocked; Sardar Patel Elevated Link remains open.",
                spatial_caveat="DEMO DATA: Coordinates and facility statuses are simulated.",
            ),
            risk_prioritisation_agent=RiskPrioritisationOutput(
                execution_mode="deterministic_fallback",
                priority_level="P1 - Critical",
                priority_rank=1,
                risk_score=86.5,
                factor_breakdown=RiskFactorBreakdown(
                    damage_score=45.0,
                    exposure_score=20.5,
                    accessibility_penalty=15.0,
                    critical_facility_proximity_score=6.0,
                    total_score=86.5,
                ),
                prioritisation_reasons=[
                    "Critical inundation estimate (45.0/45 pts).",
                    "High civilian & stranded vehicle density (20.5/25 pts).",
                    "2 blocked road corridors restrict standard ambulance entry (15.0/20 pts).",
                ],
                summary="Assigned P1 - Critical due to severe floodwater coverage, stranded persons, and blocked arterial access.",
            ),
            response_planning_agent=ResponsePlanOutput(
                execution_mode="deterministic_fallback",
                recommended_first_actions=[
                    "Stage 3 swift-water rescue boat teams via Sardar Patel Elevated Link.",
                    "Alert Velachery Relief & Trauma Center (0.33 km) for incoming triage.",
                    "Deploy dewatering pumps once downstream drainage gate clearance is verified.",
                ],
                resource_allocations=[
                    ResourceAllocationItem(
                        resource_type="Swift-Water Rescue Boat Team",
                        recommended_units=3,
                        unit_label="teams",
                        rationale="Primary road submerged; boat evacuation required.",
                    ),
                    ResourceAllocationItem(
                        resource_type="Emergency Medical & Triage Unit",
                        recommended_units=2,
                        unit_label="units",
                        rationale="Immediate medical support for exposed residents.",
                    ),
                ],
                suggested_routes=[
                    "OPEN CORRIDOR: Use Sardar Patel Elevated Link (3.65 km away) — Elevated grade remains clear (DEMO DATA).",
                    "AVOID (BLOCKED): Velachery Main Causeway (0.07 km away) — Standing water > 0.9m (DEMO DATA).",
                ],
                target_sector="Velachery South Basin (DEMO)",
                reasoning="Prioritised for immediate boat-assisted evacuation using elevated northern access corridor.",
            ),
            trace=[
                AgentPipelineTrace(step=1, agent_name="Image Analysis Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=14.0, summary="5 objects + 49% water signature."),
                AgentPipelineTrace(step=2, agent_name="Damage Assessment Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=11.0, summary="Classified Critical (0.81 conf)."),
                AgentPipelineTrace(step=3, agent_name="Geospatial Intelligence Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=9.0, summary="Velachery Causeway blocked; Trauma Center 0.33 km."),
                AgentPipelineTrace(step=4, agent_name="Risk Prioritisation Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=8.0, summary="P1 - Critical (86.5/100)."),
                AgentPipelineTrace(step=5, agent_name="Emergency Response Planning Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=12.0, summary="Recommended 3 boat teams + 2 medical units."),
            ],
        ),
    )

    # Demo Report 2: Taramani Canal Access (High)
    lat2, lon2 = 12.9879, 80.2462
    fac2, roads2 = _make_demo_nearby(lat2, lon2)
    dets2 = [
        DetectedObject(
            id="demo_det_201",
            class_name="bus",
            confidence=0.88,
            bbox=BoundingBox(x1=220, y1=195, x2=410, y2=285),
            category="vehicle",
            source="demo_simulated",
        ),
        DetectedObject(
            id="demo_det_202",
            class_name="car",
            confidence=0.83,
            bbox=BoundingBox(x1=460, y1=225, x2=555, y2=278),
            category="vehicle",
            source="demo_simulated",
        ),
        DetectedObject(
            id="demo_det_203",
            class_name="person",
            confidence=0.77,
            bbox=BoundingBox(x1=170, y1=210, x2=198, y2=272),
            category="person",
            source="demo_simulated",
        ),
    ]
    r2 = AnalysisReport(
        analysis_id="DEMO-FG-102",
        timestamp=(now - timedelta(minutes=65)).isoformat(),
        scenario_name=DEMO_SCENARIO["name"],
        is_demo_data=True,
        image_filename="demo_taramani_canal_junction.png",
        original_image_url="/uploads/demo_samples/demo_uav_flood_corridor.png",
        annotated_image_url="/uploads/demo_samples/demo_uav_flood_corridor.png",
        context_notes="DEMO DATA: Simulated UAV sweep along OMR Taramani Canal junction.",
        visual_metrics=VisualMetrics(
            width=960,
            height=540,
            mean_brightness=108.5,
            contrast_std=37.4,
            water_hue_ratio=0.12,
            turbid_water_ratio=0.20,
            edge_density=0.068,
            vegetation_ratio=0.18,
            has_exif_gps=False,
        ),
        detection_summary=DetectionSummary(
            total_objects=3,
            class_counts={"bus": 1, "car": 1, "person": 1},
            detector_backend="demo_simulated",
            model_name="Simulated Benchmark Dataset (DEMO)",
            model_available=True,
            confidence_threshold=0.25,
            inference_ms=38.0,
            note="DEMO DATA: Pre-seeded demonstration detections for Taramani sector.",
        ),
        detections=dets2,
        coordinates=Coordinates(
            latitude=lat2,
            longitude=lon2,
            source="demo_simulated",
            location_label="Taramani Canal Junction (DEMO)",
        ),
        pipeline=MultiAgentPipelineResult(
            pipeline_id="demo_pipe_102",
            timestamp=(now - timedelta(minutes=65)).isoformat(),
            overall_mode="deterministic_fallback",
            image_analysis_agent=ImageAnalysisAgentOutput(
                execution_mode="deterministic_fallback",
                visual_observations=[
                    "DEMO DATA: 3 objects detected (1 bus, 1 car, 1 person).",
                    "Moderate water coverage (32.0% frame area) across junction.",
                ],
                key_object_groups={"vehicle": 2, "person": 1},
                water_presence_indicator="Moderate Water Signature",
                visibility_quality="Good",
                evidence_limitations=["Simulated demonstration frame."],
                summary="Stranded transit bus and passenger car near canal junction with moderate flooding.",
            ),
            damage_assessment_agent=DamageAssessmentOutput(
                execution_mode="deterministic_fallback",
                damage_level="High",
                confidence=0.74,
                infrastructure_indicators=[
                    "Transit bus stalled along partially flooded collector road.",
                    "32% surface water coverage near drainage canal.",
                ],
                affected_structures_estimate=6,
                reasoning="High disruption to transit corridor with potential stalled commuters.",
                insufficient_evidence=False,
                caveat="DEMO DATA: Estimated severity for prototype demonstration.",
            ),
            geospatial_agent=GeospatialOutput(
                execution_mode="deterministic_fallback",
                georeferenced=True,
                coordinates=Coordinates(
                    latitude=lat2,
                    longitude=lon2,
                    source="demo_simulated",
                    location_label="Taramani Canal Junction (DEMO)",
                ),
                affected_zone_name="Taramani Canal Junction (DEMO)",
                nearby_facilities=fac2[:3],
                nearby_roads=roads2,
                accessibility_summary="OMR Taramani Canal Access is partially flooded; high-clearance vehicles advised.",
                spatial_caveat="DEMO DATA: Coordinates and facility statuses are simulated.",
            ),
            risk_prioritisation_agent=RiskPrioritisationOutput(
                execution_mode="deterministic_fallback",
                priority_level="P2 - High",
                priority_rank=2,
                risk_score=64.0,
                factor_breakdown=RiskFactorBreakdown(
                    damage_score=34.0,
                    exposure_score=14.0,
                    accessibility_penalty=11.0,
                    critical_facility_proximity_score=5.0,
                    total_score=64.0,
                ),
                prioritisation_reasons=[
                    "High transit corridor disruption (34.0/45 pts).",
                    "Stalled bus indicates possible passenger transfer need (14.0/25 pts).",
                    "Partial corridor flooding requires high-clearance staging (11.0/20 pts).",
                ],
                summary="Assigned P2 - High due to stalled public transit and partial canal overflow.",
            ),
            response_planning_agent=ResponsePlanOutput(
                execution_mode="deterministic_fallback",
                recommended_first_actions=[
                    "Dispatch high-clearance transport from Taramani Rescue Station (0.35 km).",
                    "Reroute regional traffic onto Sardar Patel Elevated Link.",
                ],
                resource_allocations=[
                    ResourceAllocationItem(
                        resource_type="High-Clearance Utility Vehicle",
                        recommended_units=2,
                        unit_label="vehicles",
                        rationale="Transfer passengers from stalled bus along flooded collector.",
                    ),
                ],
                suggested_routes=[
                    "HIGH-CLEARANCE ONLY: OMR Taramani Canal Access (0.06 km away) — Passable by high-clearance trucks (DEMO DATA).",
                    "OPEN CORRIDOR: Sardar Patel Elevated Link (2.41 km away) — Clear transit (DEMO DATA).",
                ],
                target_sector="Taramani Canal Junction (DEMO)",
                reasoning="High-clearance vehicle extraction prioritized over heavy boat deployment.",
            ),
            trace=[
                AgentPipelineTrace(step=1, agent_name="Image Analysis Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=10.0, summary="3 objects + 32% water signature."),
                AgentPipelineTrace(step=2, agent_name="Damage Assessment Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=9.0, summary="Classified High (0.74 conf)."),
                AgentPipelineTrace(step=3, agent_name="Geospatial Intelligence Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=8.0, summary="Taramani Rescue Station 0.35 km."),
                AgentPipelineTrace(step=4, agent_name="Risk Prioritisation Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=7.0, summary="P2 - High (64.0/100)."),
                AgentPipelineTrace(step=5, agent_name="Emergency Response Planning Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=9.0, summary="Recommended 2 high-clearance vehicles."),
            ],
        ),
    )

    # Demo Report 3: Guindy Perimeter (Moderate)
    lat3, lon3 = 13.0078, 80.2195
    fac3, roads3 = _make_demo_nearby(lat3, lon3)
    dets3 = [
        DetectedObject(
            id="demo_det_301",
            class_name="car",
            confidence=0.81,
            bbox=BoundingBox(x1=350, y1=260, x2=440, y2=310),
            category="vehicle",
            source="demo_simulated",
        ),
        DetectedObject(
            id="demo_det_302",
            class_name="truck",
            confidence=0.76,
            bbox=BoundingBox(x1=540, y1=240, x2=660, y2=305),
            category="vehicle",
            source="demo_simulated",
        ),
    ]
    r3 = AnalysisReport(
        analysis_id="DEMO-FG-103",
        timestamp=(now - timedelta(minutes=112)).isoformat(),
        scenario_name=DEMO_SCENARIO["name"],
        is_demo_data=True,
        image_filename="demo_guindy_elevated_approach.png",
        original_image_url="/uploads/demo_samples/demo_uav_flood_corridor.png",
        annotated_image_url="/uploads/demo_samples/demo_uav_flood_corridor.png",
        context_notes="DEMO DATA: Elevated staging corridor check near Guindy Civic Shelter.",
        visual_metrics=VisualMetrics(
            width=960,
            height=540,
            mean_brightness=121.0,
            contrast_std=43.2,
            water_hue_ratio=0.08,
            turbid_water_ratio=0.10,
            edge_density=0.084,
            vegetation_ratio=0.22,
            has_exif_gps=False,
        ),
        detection_summary=DetectionSummary(
            total_objects=2,
            class_counts={"car": 1, "truck": 1},
            detector_backend="demo_simulated",
            model_name="Simulated Benchmark Dataset (DEMO)",
            model_available=True,
            confidence_threshold=0.25,
            inference_ms=34.0,
            note="DEMO DATA: Pre-seeded demonstration detections for Guindy staging zone.",
        ),
        detections=dets3,
        coordinates=Coordinates(
            latitude=lat3,
            longitude=lon3,
            source="demo_simulated",
            location_label="Guindy Staging Approach (DEMO)",
        ),
        pipeline=MultiAgentPipelineResult(
            pipeline_id="demo_pipe_103",
            timestamp=(now - timedelta(minutes=112)).isoformat(),
            overall_mode="deterministic_fallback",
            image_analysis_agent=ImageAnalysisAgentOutput(
                execution_mode="deterministic_fallback",
                visual_observations=[
                    "DEMO DATA: 2 vehicles detected on elevated approach.",
                    "Low surface water signature (18.0% frame area).",
                ],
                key_object_groups={"vehicle": 2},
                water_presence_indicator="Moderate Water Signature",
                visibility_quality="Good",
                evidence_limitations=["Simulated demonstration frame."],
                summary="Approach road shows localized shoulder pooling with active vehicle passage.",
            ),
            damage_assessment_agent=DamageAssessmentOutput(
                execution_mode="deterministic_fallback",
                damage_level="Moderate",
                confidence=0.68,
                infrastructure_indicators=["Localized shoulder pooling; elevated deck remains intact."],
                affected_structures_estimate=2,
                reasoning="Approach corridor remains serviceable with minor drainage backlog.",
                insufficient_evidence=False,
                caveat="DEMO DATA: Estimated severity for prototype demonstration.",
            ),
            geospatial_agent=GeospatialOutput(
                execution_mode="deterministic_fallback",
                georeferenced=True,
                coordinates=Coordinates(
                    latitude=lat3,
                    longitude=lon3,
                    source="demo_simulated",
                    location_label="Guindy Staging Approach (DEMO)",
                ),
                affected_zone_name="Guindy Staging Approach (DEMO)",
                nearby_facilities=fac3[:3],
                nearby_roads=roads3,
                accessibility_summary="Guindy Shelter (0.80 km) and Sardar Patel Elevated Link remain operational.",
                spatial_caveat="DEMO DATA: Coordinates and facility statuses are simulated.",
            ),
            risk_prioritisation_agent=RiskPrioritisationOutput(
                execution_mode="deterministic_fallback",
                priority_level="P3 - Moderate",
                priority_rank=3,
                risk_score=36.0,
                factor_breakdown=RiskFactorBreakdown(
                    damage_score=22.0,
                    exposure_score=6.0,
                    accessibility_penalty=4.0,
                    critical_facility_proximity_score=4.0,
                    total_score=36.0,
                ),
                prioritisation_reasons=[
                    "Moderate localized pooling (22.0/45 pts).",
                    "Low human exposure along staging corridor (6.0/25 pts).",
                ],
                summary="Assigned P3 - Moderate; maintain as primary staging route into Sector 4.",
            ),
            response_planning_agent=ResponsePlanOutput(
                execution_mode="deterministic_fallback",
                recommended_first_actions=[
                    "Keep Sardar Patel Elevated Link open for emergency convoy staging.",
                    "Schedule routine UAV drainage check within 2 hours.",
                ],
                resource_allocations=[
                    ResourceAllocationItem(
                        resource_type="Reconnaissance UAV Sortie",
                        recommended_units=1,
                        unit_label="drone",
                        rationale="Monitor runoff along Guindy shelter access.",
                    ),
                ],
                suggested_routes=[
                    "OPEN CORRIDOR: Sardar Patel Elevated Link (1.79 km away) — Clear emergency transit (DEMO DATA).",
                ],
                target_sector="Guindy Staging Approach (DEMO)",
                reasoning="Low-intervention monitoring to preserve vital shelter supply route.",
            ),
            trace=[
                AgentPipelineTrace(step=1, agent_name="Image Analysis Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=9.0, summary="2 vehicles + 18% water signature."),
                AgentPipelineTrace(step=2, agent_name="Damage Assessment Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=8.0, summary="Classified Moderate (0.68 conf)."),
                AgentPipelineTrace(step=3, agent_name="Geospatial Intelligence Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=7.0, summary="Guindy Shelter 0.80 km."),
                AgentPipelineTrace(step=4, agent_name="Risk Prioritisation Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=7.0, summary="P3 - Moderate (36.0/100)."),
                AgentPipelineTrace(step=5, agent_name="Emergency Response Planning Agent", status="completed", execution_mode="deterministic_fallback", duration_ms=8.0, summary="Preserve staging route."),
            ],
        ),
    )

    return [r1, r2, r3]

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


DamageLevel = Literal["Unknown", "Low", "Moderate", "High", "Critical"]
PriorityLevel = Literal["P1 - Critical", "P2 - High", "P3 - Moderate", "P4 - Low", "Unassigned"]
CoordSource = Literal["none", "exif_gps", "user_provided", "demo_simulated"]


class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class DetectedObject(BaseModel):
    id: str
    class_name: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox: BoundingBox
    category: str = "general"
    source: str = "yolo"


class Coordinates(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    source: CoordSource = "none"
    location_label: Optional[str] = None


class VisualMetrics(BaseModel):
    width: int
    height: int
    mean_brightness: float
    contrast_std: float
    water_hue_ratio: float
    turbid_water_ratio: float
    edge_density: float
    vegetation_ratio: float
    has_exif_gps: bool = False


class DetectionSummary(BaseModel):
    total_objects: int
    class_counts: Dict[str, int]
    detector_backend: str
    model_name: str
    model_available: bool
    confidence_threshold: float
    inference_ms: float
    note: str


class ImageAnalysisAgentOutput(BaseModel):
    agent_name: str = "Image Analysis Agent"
    execution_mode: str
    visual_observations: List[str]
    key_object_groups: Dict[str, int]
    water_presence_indicator: str
    visibility_quality: str
    evidence_limitations: List[str]
    summary: str


class DamageAssessmentOutput(BaseModel):
    agent_name: str = "Damage Assessment Agent"
    execution_mode: str
    damage_level: DamageLevel
    confidence: float = Field(..., ge=0.0, le=1.0)
    infrastructure_indicators: List[str]
    affected_structures_estimate: int
    reasoning: str
    insufficient_evidence: bool = False
    caveat: str


class NearbyFacility(BaseModel):
    id: str
    name: str
    facility_type: Literal["hospital", "shelter", "fire_station", "command_post", "staging_depot"]
    latitude: float
    longitude: float
    distance_km: float
    status: str
    capacity_note: Optional[str] = None
    is_demo_data: bool = True


class NearbyRoad(BaseModel):
    id: str
    name: str
    road_type: str
    status: Literal["open", "partially_flooded", "blocked", "unknown"]
    distance_km: float
    note: str
    is_demo_data: bool = True


class GeospatialOutput(BaseModel):
    agent_name: str = "Geospatial Intelligence Agent"
    execution_mode: str
    georeferenced: bool
    coordinates: Optional[Coordinates] = None
    affected_zone_name: str
    nearby_facilities: List[NearbyFacility] = []
    nearby_roads: List[NearbyRoad] = []
    accessibility_summary: str
    spatial_caveat: str


class RiskFactorBreakdown(BaseModel):
    damage_score: float
    exposure_score: float
    accessibility_penalty: float
    critical_facility_proximity_score: float
    total_score: float


class RiskPrioritisationOutput(BaseModel):
    agent_name: str = "Risk Prioritisation Agent"
    execution_mode: str
    priority_level: PriorityLevel
    priority_rank: int
    risk_score: float = Field(..., ge=0.0, le=100.0)
    factor_breakdown: RiskFactorBreakdown
    prioritisation_reasons: List[str]
    summary: str


class ResourceAllocationItem(BaseModel):
    resource_type: str
    recommended_units: int
    unit_label: str
    rationale: str


class ResponsePlanOutput(BaseModel):
    agent_name: str = "Emergency Response Planning Agent"
    execution_mode: str
    recommended_first_actions: List[str]
    resource_allocations: List[ResourceAllocationItem]
    suggested_routes: List[str]
    target_sector: str
    human_review_notice: str = (
        "DECISION SUPPORT ONLY: AI-generated recommendations require verification "
        "and authorisation by qualified emergency operations personnel before dispatch."
    )
    reasoning: str


class AgentPipelineTrace(BaseModel):
    step: int
    agent_name: str
    status: str
    execution_mode: str
    duration_ms: float
    summary: str


class MultiAgentPipelineResult(BaseModel):
    pipeline_id: str
    timestamp: str
    overall_mode: str
    image_analysis_agent: ImageAnalysisAgentOutput
    damage_assessment_agent: DamageAssessmentOutput
    geospatial_agent: GeospatialOutput
    risk_prioritisation_agent: RiskPrioritisationOutput
    response_planning_agent: ResponsePlanOutput
    trace: List[AgentPipelineTrace]


class AnalysisReport(BaseModel):
    analysis_id: str
    timestamp: str
    scenario_name: str
    is_demo_data: bool = False
    image_filename: str
    original_image_url: Optional[str] = None
    annotated_image_url: Optional[str] = None
    context_notes: Optional[str] = None
    visual_metrics: Optional[VisualMetrics] = None
    detection_summary: DetectionSummary
    detections: List[DetectedObject]
    coordinates: Optional[Coordinates] = None
    pipeline: MultiAgentPipelineResult


class AgentRunRequest(BaseModel):
    analysis_id: Optional[str] = None
    scenario_name: Optional[str] = "Sector 4 Coastal Monsoon Surge"
    detections: Optional[List[DetectedObject]] = None
    visual_metrics: Optional[VisualMetrics] = None
    coordinates: Optional[Coordinates] = None
    context_notes: Optional[str] = None
    ai_mode: Optional[Literal["auto", "gemini", "fallback"]] = "auto"
    affected_population_estimate: Optional[int] = Field(default=None, ge=0, le=10_000_000)


class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    app_env: str = "development"
    yolo_available: bool
    yolo_model: str
    detector_mode: str
    detector_note: Optional[str] = None
    gemini_configured: bool
    gemini_model: str
    ai_mode: str
    reports_count: int

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional

from models.schemas import Coordinates, GeospatialOutput, NearbyFacility, NearbyRoad
from services.gemini_client import call_gemini_json


# Curated local demonstration GIS catalog (Chennai Adyar-Velachery Coastal Basin - DEMO DATA)
DEMO_FACILITIES: List[Dict[str, Any]] = [
    {
        "id": "fac_hosp_01",
        "name": "Velachery Relief & Trauma Center (DEMO)",
        "facility_type": "hospital",
        "latitude": 12.9792,
        "longitude": 80.2214,
        "status": "Operational — Backup Generators Active",
        "capacity_note": "42 emergency beds available (DEMO DATA)",
    },
    {
        "id": "fac_hosp_02",
        "name": "Adyar Estuary Medical Hub (DEMO)",
        "facility_type": "hospital",
        "latitude": 13.0067,
        "longitude": 80.2565,
        "status": "Operational — Elevated Access Only",
        "capacity_note": "18 ICU beds available (DEMO DATA)",
    },
    {
        "id": "fac_shel_01",
        "name": "Guindy High-Ground Civic Shelter (DEMO)",
        "facility_type": "shelter",
        "latitude": 13.0098,
        "longitude": 80.2124,
        "status": "Open — Accepting Evacuees",
        "capacity_note": "340 / 600 shelter capacity occupied (DEMO DATA)",
    },
    {
        "id": "fac_fire_01",
        "name": "Taramani Swift-Water Rescue Station (DEMO)",
        "facility_type": "fire_station",
        "latitude": 12.9868,
        "longitude": 80.2432,
        "status": "Active — Boat Teams Deployed",
        "capacity_note": "4 inflatable boats, 2 pumps staged (DEMO DATA)",
    },
    {
        "id": "fac_cmd_01",
        "name": "Sector 4 Forward Command Post (DEMO)",
        "facility_type": "command_post",
        "latitude": 12.9942,
        "longitude": 80.2315,
        "status": "Online — EOC Coordination Active",
        "capacity_note": "UAV launch & comms relay active (DEMO DATA)",
    },
]

DEMO_ROADS: List[Dict[str, Any]] = [
    {
        "id": "road_01",
        "name": "Velachery Main Causeway (DEMO)",
        "road_type": "Arterial Corridor",
        "latitude": 12.9765,
        "longitude": 80.2238,
        "status": "blocked",
        "note": "Reported standing water > 0.9m; impassable for standard ambulances (DEMO DATA).",
        "coords": [[12.9710, 80.2180], [12.9765, 80.2238], [12.9830, 80.2295]],
    },
    {
        "id": "road_02",
        "name": "Sardar Patel Elevated Link (DEMO)",
        "road_type": "Primary Highway",
        "latitude": 13.0072,
        "longitude": 80.2360,
        "status": "open",
        "note": "Elevated grade remains clear for emergency convoy transit (DEMO DATA).",
        "coords": [[13.0050, 80.2160], [13.0072, 80.2360], [13.0085, 80.2570]],
    },
    {
        "id": "road_03",
        "name": "OMR Taramani Canal Access (DEMO)",
        "road_type": "Collector Road",
        "latitude": 12.9875,
        "longitude": 80.2465,
        "status": "partially_flooded",
        "note": "Passable only by high-clearance trucks and rescue boats (DEMO DATA).",
        "coords": [[12.9810, 80.2450], [12.9875, 80.2465], [12.9955, 80.2485]],
    },
    {
        "id": "road_04",
        "name": "Pallikaranai Marsh Perimeter Rd (DEMO)",
        "road_type": "Secondary Road",
        "latitude": 12.9595,
        "longitude": 80.2145,
        "status": "blocked",
        "note": "Submerged embankment; vehicle access suspended (DEMO DATA).",
        "coords": [[12.9540, 80.2090], [12.9595, 80.2145], [12.9655, 80.2210]],
    },
]

SYSTEM_PROMPT = """You are Agent 3 (Geospatial Intelligence Agent) in FloodGuard AI.
Summarize the spatial context strictly from the provided coordinates, coordinate source, and nearby facilities/roads.
If georeferenced=false, explicitly state that no coordinates were available and do not invent nearby locations.
Return valid JSON with exact keys:
- affected_zone_name: concise zone name string
- accessibility_summary: concise 1-2 sentence summary of road access and facility proximity
- spatial_caveat: short caveat noting coordinate source and GIS coverage
"""


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


async def run_geospatial_agent(
    coordinates: Optional[Coordinates],
    ai_mode: str = "auto",
) -> GeospatialOutput:
    """Agent 3: Match georeferenced coordinates to local GIS layers without fabricating location data."""
    if coordinates is None or coordinates.source == "none":
        return GeospatialOutput(
            execution_mode="deterministic_fallback",
            georeferenced=False,
            coordinates=None,
            affected_zone_name="Unlocated Imagery (No GPS Metadata)",
            nearby_facilities=[],
            nearby_roads=[],
            accessibility_summary=(
                "Image contains no EXIF GPS metadata and no user-supplied coordinates. "
                "Road accessibility and facility proximity cannot be determined without location input."
            ),
            spatial_caveat=(
                "FloodGuard AI does not assign arbitrary coordinates to uploaded images. "
                "Provide latitude/longitude or attach a geotagged image to enable spatial mapping."
            ),
        )

    facilities: List[NearbyFacility] = []
    for fac in DEMO_FACILITIES:
        dist = haversine_km(coordinates.latitude, coordinates.longitude, fac["latitude"], fac["longitude"])
        if dist <= 30.0:
            facilities.append(
                NearbyFacility(
                    id=fac["id"],
                    name=fac["name"],
                    facility_type=fac["facility_type"],
                    latitude=fac["latitude"],
                    longitude=fac["longitude"],
                    distance_km=dist,
                    status=fac["status"],
                    capacity_note=fac["capacity_note"],
                    is_demo_data=True,
                )
            )
    facilities.sort(key=lambda item: item.distance_km)

    roads: List[NearbyRoad] = []
    for rd in DEMO_ROADS:
        dist = haversine_km(coordinates.latitude, coordinates.longitude, rd["latitude"], rd["longitude"])
        if dist <= 30.0:
            roads.append(
                NearbyRoad(
                    id=rd["id"],
                    name=rd["name"],
                    road_type=rd["road_type"],
                    status=rd["status"],
                    distance_km=dist,
                    note=rd["note"],
                    is_demo_data=True,
                )
            )
    roads.sort(key=lambda item: item.distance_km)

    in_demo_basin = len(facilities) > 0 or len(roads) > 0
    zone_name = coordinates.location_label or (
        "Sector 4 Coastal Basin (Demo GIS Coverage)"
        if in_demo_basin
        else f"Georeferenced Point ({coordinates.latitude:.4f}, {coordinates.longitude:.4f})"
    )

    payload = {
        "coordinates": coordinates.model_dump(),
        "zone_name": zone_name,
        "in_demo_gis_coverage": in_demo_basin,
        "nearby_facilities": [f.model_dump() for f in facilities],
        "nearby_roads": [r.model_dump() for r in roads],
    }

    gemini_res = await call_gemini_json(SYSTEM_PROMPT, payload, ai_mode=ai_mode)
    exec_mode = "deterministic_fallback"
    if gemini_res and gemini_res.get("accessibility_summary"):
        exec_mode = "gemini"
        zone_name = str(gemini_res.get("affected_zone_name", zone_name))
        accessibility_summary = str(gemini_res["accessibility_summary"])
        spatial_caveat = str(
            gemini_res.get(
                "spatial_caveat",
                f"Coordinate source: {coordinates.source}. Local GIS layers are demonstration data.",
            )
        )
    else:
        if not in_demo_basin:
            accessibility_summary = (
                f"Coordinates ({coordinates.latitude:.4f}, {coordinates.longitude:.4f}) are outside the loaded "
                "local demonstration GIS road/hospital catalog. Connect an external OSM/Overpass GIS feed for remote regions."
            )
            spatial_caveat = (
                f"Coordinate source: {coordinates.source}. No local facility or road records exist for this region; "
                "none were fabricated."
            )
        else:
            blocked_cnt = sum(1 for r in roads if r.status == "blocked")
            open_cnt = sum(1 for r in roads if r.status == "open")
            nearest_hosp = next((f for f in facilities if f.facility_type == "hospital"), None)
            hosp_txt = (
                f"Nearest hospital: {nearest_hosp.name} ({nearest_hosp.distance_km} km)."
                if nearest_hosp
                else "No hospital within 30 km."
            )
            accessibility_summary = (
                f"Located within {zone_name}. {blocked_cnt} nearby road corridor(s) marked blocked and "
                f"{open_cnt} open in demo GIS layer. {hosp_txt}"
            )
            spatial_caveat = (
                f"Coordinate source: {coordinates.source}. Facility and road statuses reflect DEMO DATA GIS layers."
            )

    return GeospatialOutput(
        execution_mode=exec_mode,
        georeferenced=True,
        coordinates=coordinates,
        affected_zone_name=zone_name,
        nearby_facilities=facilities,
        nearby_roads=roads,
        accessibility_summary=accessibility_summary,
        spatial_caveat=spatial_caveat,
    )

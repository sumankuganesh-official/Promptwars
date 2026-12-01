# FloodGuard AI (Project: Protector Boss)

**Agentic AI-Powered Disaster Assessment and Emergency Response Command System**

FloodGuard AI is a modular hackathon MVP built to combine aerial/UAV/satellite imagery, object detection, geospatial context, and a 5-agent reasoning pipeline into a command dashboard for emergency decision support.

---

## Architecture Overview

### 1. Frontend (`frontend/`)
- **React.js + Vite + JavaScript + Tailwind CSS**
- **Lucide React** icons, **Leaflet / React Leaflet** interactive disaster map, **Recharts** operational analytics
- **7 Command Views**:
  1. `Overview` — KPIs, severity & detection charts, priority alerts, recent analyses, agent trace feed
  2. `Image Analysis` — Drag-and-drop JPG/JPEG/PNG upload, EXIF GPS extraction, optional manual/demo coordinates, YOLOv8/OpenCV object detection, bounding-box inspection, annotated image download
  3. `Disaster Map` — Interactive Leaflet + OpenStreetMap view with priority-coded affected zones, hospitals/shelters/stations (`DEMO DATA`), road corridor statuses, and explicit exclusion of unlocated images
  4. `AI Intelligence` — Live inspector and re-run runner for all 5 specialized agents with execution mode badges and guardrail testing
  5. `Response Planning` — Prioritised sector queue, `DEMO DATA` resource pool, suggested allocations, route guidance, and human-in-the-loop review toggles
  6. `Reports` — Structured assessment records with CSV, RFC 7946 GeoJSON, annotated image, and text brief exports
  7. `Settings` — Backend diagnostics, API URL, confidence threshold, AI mode, map tiles, and demo data reset

### 2. Backend (`backend/`)
- **FastAPI + Pydantic + OpenCV + Ultralytics YOLOv8 + Pillow**
- **Endpoints**:
  - `GET /health` — Backend readiness, YOLO availability, Gemini configuration status
  - `GET /demo/context` — Clearly labeled `DEMO DATA` scenario, facilities, roads, and resources
  - `POST /analyze` — Upload JPG/JPEG/PNG, extract EXIF GPS (if any), run detection + 5-agent pipeline
  - `POST /analyze/sample` — Run live detection + 5-agent pipeline on built-in synthetic UAV flood corridor test frame
  - `POST /agents/run` — Execute or re-run the 5-agent orchestration pipeline
  - `GET /reports` — Retrieve stored assessments (pre-seeded with `DEMO DATA`)
  - `GET /reports/export/csv` — Download structured CSV report
  - `GET /reports/export/geojson` — Download valid GeoJSON `FeatureCollection` (strictly includes only georeferenced records)

### 3. Five Specialized AI Agents (`backend/services/`)
1. **Image Analysis Agent (`image_agent.py`)** — Synthesizes object detections and OpenCV color/edge telemetry.
2. **Damage Assessment Agent (`damage_agent.py`)** — Evaluates visible impact indicators (`Low`, `Moderate`, `High`, `Critical`, or `Unknown` when evidence is insufficient).
3. **Geospatial Intelligence Agent (`geospatial_agent.py`)** — Matches verified coordinates against GIS facilities and road corridors without fabricating locations for unlocated images.
4. **Risk Prioritisation Agent (`risk_agent.py`)** — Computes transparent weighted priority scores (`P1 - Critical` through `P4 - Low` or `Unassigned`).
5. **Emergency Response Planning Agent (`response_agent.py`)** — Produces resource allocation and route suggestions strictly as decision support for human review.

---

## Setup & Running Locally

### Prerequisites
- Python 3.10+ (tested on Python 3.14)
- Node.js 18+ and npm

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Optional: Add your `GEMINI_API_KEY` inside `backend/.env` to enable Gemini API reasoning. Without a key, FloodGuard AI runs cleanly using its deterministic rule-based fallback.

Run the backend:
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend Setup
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.

---

## Important Design Safeguards & Limitations
- **Detections vs. Damage Estimates**: Pretrained COCO YOLO models detect discrete objects (`person`, `car`, `truck`, `bus`, `boat`, etc.), not structural damage categories directly. FloodGuard AI clearly separates raw detections from agent-estimated damage severity.
- **No Fabricated Geolocation**: Uploaded images without EXIF GPS or user-supplied coordinates remain unlocated and are excluded from GeoJSON `Point` exports and map plots.
- **Decision Support Only**: All priority rankings, resource allocations, and road suggestions require human verification before emergency dispatch.
- **Demonstration Data**: Pre-loaded flood scenario, hospitals, shelters, roads, and baseline reports are explicitly labeled `DEMO DATA`.

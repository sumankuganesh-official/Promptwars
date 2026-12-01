# FloodGuard AI (Project: Protector Boss)

**Agentic AI-Powered Disaster Assessment and Emergency Response Command System**

FloodGuard AI is a modular hackathon MVP that combines disaster imagery (ground, aerial, or UAV photos), pretrained YOLOv8 object detection (with an honest OpenCV fallback when PyTorch/YOLO is unavailable), EXIF/manual geolocation, and a 5-agent reasoning pipeline inside a dark command-center dashboard.

---

## Architecture Overview

### 1. Frontend (`frontend/`)
- **React 18 + Vite + JavaScript + Tailwind CSS**
- **Lucide React** icons, **Leaflet / React Leaflet** (keyless OpenStreetMap tiles), **Recharts**
- **7 Command Pages**:
  1. `Overview` — KPIs, severity & detection charts, priority alerts, analysis history, agent trace feed
  2. `Image Analysis` — Drag-and-drop JPG/JPEG/PNG upload, client/server file & byte validation, EXIF GPS extraction, manual/demo coordinates, YOLOv8 or OpenCV fallback object detection, interactive bounding-box viewer, annotated image download
  3. `Disaster Map` — Interactive Leaflet + OpenStreetMap view (`tile.openstreetmap.org`) with tile error fallback banner, priority-coded zones, `DEMO DATA` facilities & road corridors, legend, and exclusion notice for unlocated images
  4. `AI Intelligence` — Live inspector and re-run runner for all 5 specialized agents (`POST /agents/run`) and `Unknown`-evidence guardrail check
  5. `Response Planning` — Prioritised sector queue, `DEMO DATA` resource pool, suggested allocations, route notes, and persisted officer review statuses
  6. `Reports` — Assessment inspector with CSV, RFC 7946 GeoJSON, annotated image, and `.txt` summary downloads
  7. `Settings` — Backend diagnostics, API URL override, confidence threshold, AI mode, and demo store reset

### 2. Backend (`backend/`)
- **FastAPI + Pydantic + OpenCV + Ultralytics YOLOv8 + Pillow + httpx**
- **Endpoints**:
  - `GET /health` — Backend readiness, active detector engine, Gemini config status, stored report count
  - `GET /demo/context` — Clearly labeled `DEMO DATA` scenario, facilities, roads, resources, and sample test frame
  - `POST /analyze` — Upload JPG/JPEG/PNG (validated by extension + Pillow magic decode + size cap), extract EXIF GPS (if present), run detection + 5-agent pipeline
  - `POST /analyze/sample` — Run live detection + 5-agent pipeline on built-in synthetic UAV flood corridor test frame
  - `POST /agents/run` — Execute or re-run the 5-agent orchestration pipeline
  - `GET /reports` — Retrieve stored assessments (thread-safe atomic JSON persistence, pre-seeded with `DEMO DATA`)
  - `POST /reports/reset-demo` — Restore demo baseline reports
  - `GET /reports/export/csv` — Download structured CSV (sanitized against spreadsheet formula injection)
  - `GET /reports/export/geojson` — Download RFC 7946 GeoJSON `FeatureCollection` (strictly includes only georeferenced records)

### 3. Five Specialized AI Agents (`backend/services/`)
1. **Image Analysis Agent (`image_agent.py`)** — Synthesizes object detections and OpenCV color/edge telemetry.
2. **Damage Assessment Agent (`damage_agent.py`)** — Evaluates visible impact indicators (`Low`, `Moderate`, `High`, `Critical`, or `Unknown` when visual evidence is insufficient).
3. **Geospatial Intelligence Agent (`geospatial_agent.py`)** — Calculates Haversine distances from verified coordinates to regional GIS facilities and roads; handles out-of-coverage and unlocated inputs without fabricating locations.
4. **Risk Prioritisation Agent (`risk_agent.py`)** — Computes transparent weighted priority scores (`P1 - Critical` through `P4 - Low`, or `Unassigned` when evidence is insufficient).
5. **Emergency Response Planning Agent (`response_agent.py`)** — Produces resource allocation and corridor guidance strictly as decision support for human review.

---

## Local Setup & Commands

### Prerequisites
- Python 3.10+
- Node.js 18+ and npm

### 1. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Optional: Set `GEMINI_API_KEY` in `backend/.env` to enable Gemini API reasoning (`gemini-2.5-flash`). Leave it empty to use the deterministic rule-based fallback.

### 2. Frontend
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```
Open `http://127.0.0.1:5173`.

### 3. Automated Tests
```powershell
# Backend & 5-Agent Test Suite
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v

# Frontend Build & Verification
cd frontend
npm run build
node scripts/verify-frontend.mjs
```

---

## Production Hosting & Deployment

### Backend Deployment (Docker / Render / Railway / Fly.io)
A production [Dockerfile](backend/Dockerfile) and [Procfile](backend/Procfile) are included.
1. Set environment variables on your host:
   - `APP_ENV=production` (disables Swagger `/docs` and `/redoc`)
   - `CORS_ORIGINS=https://your-frontend-domain.vercel.app` (exact frontend origin, no wildcard)
   - `GEMINI_API_KEY=` (optional)
   - `AI_MODE=auto`
   - `MAX_UPLOAD_MB=15`
   - `MAX_STORED_UPLOADS=100`
2. Mount persistent volumes at `/app/data` and `/app/uploads` if you need reports and annotated images to survive container restarts.
3. Start command:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1
   ```
   *(Use `--workers 1` when relying on the local JSON `ReportStore` file; swap to PostgreSQL/Supabase if scaling horizontally.)*

### Frontend Deployment (Vercel / Netlify)
SPA rewrite rules are included in [frontend/vercel.json](frontend/vercel.json) and [frontend/public/_redirects](frontend/public/_redirects).
1. Build command: `npm run build`
2. Output directory: `dist`
3. Set environment variable:
   - `VITE_API_BASE_URL=https://your-backend-api-domain.com`

---

## Honest Capabilities & Limitations
- **Imagery Modalities**: Currently ingests single-frame `.jpg`, `.jpeg`, and `.png` images. Video streams, SAR, hyperspectral imagery, and live UAV telemetry feeds are not implemented in this MVP.
- **Object Detection vs. Damage Grading**: Pretrained COCO `yolov8n.pt` detects discrete object classes (`person`, `car`, `truck`, `bus`, `boat`, etc.), not structural cracks or floodwater depth directly. Damage levels are inferred estimates and return `Unknown` when evidence is insufficient.
- **Georeferencing**: Reads embedded EXIF GPS metadata when present or accepts explicit manual/demo coordinates; it does not perform image-to-satellite orthorectification or guarantee sub-10m positional accuracy. Unlocated uploads are excluded from GeoJSON `Point` exports.
- **Regional GIS Scope**: Included hospital, shelter, and road layers represent a simulated `DEMO DATA` regional dataset (`~30 km` radius). Coordinates outside this zone are reported as outside local GIS coverage.
- **Decision Support Only**: All priority rankings, allocations, and corridor notes require human verification before emergency dispatch.

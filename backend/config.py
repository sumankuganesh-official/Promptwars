from __future__ import annotations

import os
from pathlib import Path
from typing import List

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
ANNOTATED_DIR = UPLOAD_DIR / "annotated"
DATA_DIR = Path(os.getenv("DATA_DIR", str(BASE_DIR / "data")))

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ANNOTATED_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)


class Settings:
    app_name: str = "FloodGuard AI Command API"
    app_version: str = "1.0.0"
    app_env: str = os.getenv("APP_ENV", "development").strip().lower()
    host: str = os.getenv("HOST", "0.0.0.0")
    port: int = int(os.getenv("PORT", "8000"))
    log_level: str = os.getenv("LOG_LEVEL", "INFO").strip().upper()

    cors_origins_raw: str = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    )

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def cors_origins(self) -> List[str]:
        origins = [o.strip().rstrip("/") for o in self.cors_origins_raw.split(",") if o.strip()]
        return origins

    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
    ai_mode: str = os.getenv("AI_MODE", "auto").strip().lower()

    yolo_model_path: str = os.getenv("YOLO_MODEL_PATH", "yolov8n.pt").strip()
    detection_confidence: float = float(os.getenv("DETECTION_CONFIDENCE", "0.25"))
    max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "15"))
    max_stored_uploads: int = int(os.getenv("MAX_STORED_UPLOADS", "100"))
    rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key)


settings = Settings()

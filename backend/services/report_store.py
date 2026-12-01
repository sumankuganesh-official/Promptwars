from __future__ import annotations

import json
import logging
import os
from pathlib import Path
import threading
from typing import List, Optional

from config import DATA_DIR
from models.schemas import AnalysisReport
from services.demo_data import build_demo_reports, ensure_sample_test_images


logger = logging.getLogger("floodguard.store")
STORE_PATH = DATA_DIR / "reports_store.json"


class ReportStore:
    """Thread-safe, atomically persisted report store pre-seeded with DEMO DATA."""

    def __init__(self, path: Path = STORE_PATH) -> None:
        self.path = path
        self._lock = threading.RLock()
        self._reports: List[AnalysisReport] = []
        ensure_sample_test_images()
        self._load()

    def _load(self) -> None:
        with self._lock:
            if self.path.exists():
                try:
                    raw = json.loads(self.path.read_text(encoding="utf-8"))
                    self._reports = [AnalysisReport.model_validate(item) for item in raw]
                    if self._reports:
                        return
                except Exception as exc:
                    logger.warning("Failed to load existing report store (%s); seeding demo baseline.", exc)

            self._reports = build_demo_reports()
            self._save()

    def _save(self) -> None:
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            payload = [r.model_dump() for r in self._reports]
            tmp_path = self.path.with_suffix(".json.tmp")
            tmp_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            os.replace(tmp_path, self.path)

    def list_reports(self) -> List[AnalysisReport]:
        with self._lock:
            return list(self._reports)

    def get_report(self, analysis_id: str) -> Optional[AnalysisReport]:
        with self._lock:
            return next((r for r in self._reports if r.analysis_id == analysis_id), None)

    def add_report(self, report: AnalysisReport) -> AnalysisReport:
        with self._lock:
            self._reports.insert(0, report)
            self._save()
            return report

    def reset_to_demo(self) -> List[AnalysisReport]:
        with self._lock:
            self._reports = build_demo_reports()
            self._save()
            return list(self._reports)


report_store = ReportStore()

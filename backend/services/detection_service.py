from __future__ import annotations

import logging
from pathlib import Path
import threading
import time
from typing import Dict, List, Optional, Tuple
import uuid

import cv2
import numpy as np

from config import settings
from models.schemas import BoundingBox, DetectedObject, DetectionSummary


logger = logging.getLogger("floodguard.detection")

COCO_CATEGORY_MAP = {
    "person": "person",
    "car": "vehicle",
    "truck": "vehicle",
    "bus": "vehicle",
    "motorcycle": "vehicle",
    "bicycle": "vehicle",
    "boat": "watercraft",
    "train": "vehicle",
    "airplane": "vehicle",
    "traffic light": "structure",
    "fire hydrant": "emergency",
    "stop sign": "structure",
    "bench": "structure",
}

TARGET_DISASTER_CLASSES = {
    "person",
    "car",
    "truck",
    "bus",
    "motorcycle",
    "bicycle",
    "boat",
    "train",
    "airplane",
    "traffic light",
    "fire hydrant",
    "stop sign",
    "bench",
}


class DetectionService:
    """
    Runs pretrained YOLO object detection once loaded when ultralytics + torch are available.
    Falls back transparently to an OpenCV computer-vision detector when YOLO cannot be loaded.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._yolo_model = None
        self._yolo_checked = False
        self._yolo_available = False
        self._yolo_reason: Optional[str] = None
        self._hog = None
        hog_cls = getattr(cv2, "HOGDescriptor", None)
        if hog_cls is not None:
            try:
                hog = hog_cls()
                hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
                self._hog = hog
            except Exception:
                self._hog = None

    def _ensure_yolo_loaded(self) -> bool:
        if self._yolo_checked:
            return self._yolo_available

        with self._lock:
            if self._yolo_checked:
                return self._yolo_available

            self._yolo_checked = True
            try:
                from ultralytics import YOLO  # type: ignore

                model_path = settings.yolo_model_path
                self._yolo_model = YOLO(model_path)
                self._yolo_available = True
                self._yolo_reason = None
                logger.info("Loaded YOLO model: %s", model_path)
            except Exception as exc:
                self._yolo_model = None
                self._yolo_available = False
                err_txt = str(exc)
                if "4551" in err_txt or "Application Control" in err_txt:
                    self._yolo_reason = "PyTorch DLL blocked by local Windows Application Control policy."
                else:
                    self._yolo_reason = "YOLO runtime unavailable in current environment."
                logger.warning("YOLO unavailable; activating OpenCV fallback (%s).", self._yolo_reason)
            return self._yolo_available

    @property
    def yolo_available(self) -> bool:
        return self._ensure_yolo_loaded()

    @property
    def detector_mode(self) -> str:
        if self.yolo_available:
            return f"YOLO ({settings.yolo_model_path})"
        if self._hog is not None:
            return "OpenCV Fallback (HOG + Contour Heuristic)"
        return "OpenCV Fallback (Contour + Color Heuristic)"

    @property
    def detector_note(self) -> str:
        if self.yolo_available:
            return f"Pretrained {settings.yolo_model_path} loaded and active."
        base = self._yolo_reason or "YOLO weights or PyTorch unavailable."
        return f"{base} Using honest OpenCV fallback."

    def detect(
        self,
        image_path: Path,
        conf_threshold: Optional[float] = None,
    ) -> Tuple[List[DetectedObject], DetectionSummary]:
        conf = conf_threshold if conf_threshold is not None else settings.detection_confidence
        start = time.perf_counter()

        if self._ensure_yolo_loaded() and self._yolo_model is not None:
            detections = self._run_yolo(image_path, conf)
            elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
            class_counts = self._count_classes(detections)
            summary = DetectionSummary(
                total_objects=len(detections),
                class_counts=class_counts,
                detector_backend="ultralytics_yolo",
                model_name=settings.yolo_model_path,
                model_available=True,
                confidence_threshold=conf,
                inference_ms=elapsed_ms,
                note=(
                    "Actual pretrained YOLO object detections (disaster-relevant COCO classes). "
                    "Disaster damage severity is inferred separately by the Damage Assessment Agent."
                ),
            )
            return detections, summary

        detections = self._run_opencv_fallback(image_path, conf)
        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
        class_counts = self._count_classes(detections)
        summary = DetectionSummary(
            total_objects=len(detections),
            class_counts=class_counts,
            detector_backend="opencv_fallback",
            model_name="HOG-People + Contour-Candidate" if self._hog is not None else "OpenCV-Contour-Candidate",
            model_available=False,
            confidence_threshold=conf,
            inference_ms=elapsed_ms,
            note=(
                f"YOLO unavailable ({self._yolo_reason or 'runtime restriction'}); executed OpenCV "
                "fallback heuristic for candidate vehicle/structure regions. Not equivalent to YOLO."
            ),
        )
        return detections, summary

    def _run_yolo(self, image_path: Path, conf: float) -> List[DetectedObject]:
        results = self._yolo_model.predict(source=str(image_path), conf=conf, verbose=False)
        detections: List[DetectedObject] = []
        if not results:
            return detections

        res = results[0]
        names = res.names or {}
        if res.boxes is None:
            return detections

        for box in res.boxes:
            cls_idx = int(box.cls[0].item())
            cls_name = str(names.get(cls_idx, f"class_{cls_idx}")).lower()
            score = float(box.conf[0].item())
            x1, y1, x2, y2 = [round(float(v), 2) for v in box.xyxy[0].tolist()]

            if cls_name not in TARGET_DISASTER_CLASSES:
                continue

            detections.append(
                DetectedObject(
                    id=f"det_{uuid.uuid4().hex[:8]}",
                    class_name=cls_name,
                    confidence=round(score, 4),
                    bbox=BoundingBox(x1=x1, y1=y1, x2=x2, y2=y2),
                    category=COCO_CATEGORY_MAP.get(cls_name, "general"),
                    source="yolo",
                )
            )
        return detections

    def _run_opencv_fallback(self, image_path: Path, conf: float) -> List[DetectedObject]:
        img = cv2.imread(str(image_path))
        if img is None:
            return []

        h, w = img.shape[:2]
        detections: List[DetectedObject] = []

        scale_factor = 1.0
        proc = img
        if w > 960:
            scale_factor = 960.0 / float(w)
            proc = cv2.resize(img, (960, max(1, int(round(h * scale_factor)))), interpolation=cv2.INTER_AREA)

        if self._hog is not None:
            try:
                rects, weights = self._hog.detectMultiScale(
                    proc,
                    winStride=(8, 8),
                    padding=(8, 8),
                    scale=1.08,
                )
                for (rx, ry, rw, rh), weight in zip(rects, weights):
                    score = float(min(0.95, max(0.25, 0.45 + float(weight) * 0.25)))
                    if score < conf:
                        continue
                    detections.append(
                        DetectedObject(
                            id=f"det_{uuid.uuid4().hex[:8]}",
                            class_name="person",
                            confidence=round(score, 4),
                            bbox=BoundingBox(
                                x1=round(rx / scale_factor, 2),
                                y1=round(ry / scale_factor, 2),
                                x2=round((rx + rw) / scale_factor, 2),
                                y2=round((ry + rh) / scale_factor, 2),
                            ),
                            category="person",
                            source="opencv_hog",
                        )
                    )
            except Exception:
                pass

        gray = cv2.cvtColor(proc, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        edges = cv2.Canny(blurred, 70, 170)
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7))
        closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
        contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        proc_area = float(proc.shape[0] * proc.shape[1])
        candidates = []
        for cnt in contours:
            x, y, cw, ch = cv2.boundingRect(cnt)
            area = float(cw * ch)
            if area < proc_area * 0.008 or area > proc_area * 0.35:
                continue
            aspect = float(cw) / max(1.0, float(ch))
            if aspect < 0.35 or aspect > 4.2:
                continue

            roi = proc[y : y + ch, x : x + cw]
            sat = float(np.mean(cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)[:, :, 1]))
            if area < proc_area * 0.035 and 1.1 <= aspect <= 2.8:
                cls_name = "car"
                category = "vehicle"
                score = round(min(0.72, 0.36 + (sat / 255.0) * 0.25), 4)
            elif area >= proc_area * 0.04:
                cls_name = "structure_candidate"
                category = "structure"
                score = round(min(0.68, 0.34 + (area / proc_area) * 1.4), 4)
            else:
                continue

            if score >= conf:
                candidates.append((score, cls_name, category, x, y, cw, ch))

        candidates.sort(key=lambda item: item[0], reverse=True)
        for score, cls_name, category, x, y, cw, ch in candidates[:8]:
            detections.append(
                DetectedObject(
                    id=f"det_{uuid.uuid4().hex[:8]}",
                    class_name=cls_name,
                    confidence=score,
                    bbox=BoundingBox(
                        x1=round(x / scale_factor, 2),
                        y1=round(y / scale_factor, 2),
                        x2=round((x + cw) / scale_factor, 2),
                        y2=round((y + ch) / scale_factor, 2),
                    ),
                    category=category,
                    source="opencv_contour_candidate",
                )
            )

        return detections

    @staticmethod
    def _count_classes(detections: List[DetectedObject]) -> Dict[str, int]:
        counts: Dict[str, int] = {}
        for det in detections:
            counts[det.class_name] = counts.get(det.class_name, 0) + 1
        return counts


detection_service = DetectionService()

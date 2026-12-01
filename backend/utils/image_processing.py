from __future__ import annotations

import io
from pathlib import Path
from typing import List, Optional, Tuple
import uuid

import cv2
import numpy as np
from PIL import ExifTags, Image, UnidentifiedImageError

from models.schemas import Coordinates, DetectedObject, VisualMetrics


ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG"}

# BGR tuples for OpenCV rendering
COLOR_MAP_BGR = {
    "person": (238, 211, 34),      # Cyan #22D3EE
    "vehicle": (11, 158, 245),     # Amber #F59E0B
    "emergency": (68, 68, 239),    # Red #EF4444
    "watercraft": (94, 197, 34),   # Green #22C55E
    "structure": (246, 130, 59),   # Blue #3B82F6
    "general": (203, 213, 225),    # Slate
}


def validate_image_bytes(content: bytes, original_filename: str) -> str:
    """Validate extension, non-empty payload, and genuine JPEG/PNG image encoding."""
    ext = Path(original_filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError("Unsupported file format. Only JPG, JPEG, and PNG images are accepted.")
    if not content:
        raise ValueError("Uploaded file is empty.")

    try:
        with Image.open(io.BytesIO(content)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_PIL_FORMATS:
                raise ValueError(f"Unsupported image content format '{fmt or 'unknown'}'. Expected JPEG or PNG.")
            img.verify()
    except ValueError:
        raise
    except (UnidentifiedImageError, OSError, Exception) as exc:
        raise ValueError("Corrupted or invalid image file; unable to decode image bytes.") from exc

    return ext


def _rational_to_float(value) -> float:
    try:
        return float(value)
    except Exception:
        if isinstance(value, tuple) and len(value) == 2 and value[1]:
            return float(value[0]) / float(value[1])
        raise


def _dms_to_decimal(dms, ref: str) -> float:
    deg = _rational_to_float(dms[0])
    minutes = _rational_to_float(dms[1])
    seconds = _rational_to_float(dms[2])
    decimal = deg + minutes / 60.0 + seconds / 3600.0
    if ref in ("S", "W"):
        decimal = -decimal
    return round(decimal, 6)


def extract_exif_gps(image_path: Path) -> Optional[Coordinates]:
    """Extract GPS latitude/longitude from EXIF metadata when present."""
    try:
        with Image.open(image_path) as img:
            exif_data = img.getexif()
            if not exif_data:
                return None

            gps_ifd = None
            for tag_id, _value in exif_data.items():
                tag = ExifTags.TAGS.get(tag_id, tag_id)
                if tag == "GPSInfo":
                    gps_ifd = exif_data.get_ifd(tag_id)
                    break

            if not gps_ifd:
                return None

            gps_parsed = {}
            for key, val in gps_ifd.items():
                sub_tag = ExifTags.GPSTAGS.get(key, key)
                gps_parsed[sub_tag] = val

            lat_dms = gps_parsed.get("GPSLatitude")
            lat_ref = gps_parsed.get("GPSLatitudeRef", "N")
            lon_dms = gps_parsed.get("GPSLongitude")
            lon_ref = gps_parsed.get("GPSLongitudeRef", "E")

            if lat_dms and lon_dms:
                lat = _dms_to_decimal(lat_dms, str(lat_ref))
                lon = _dms_to_decimal(lon_dms, str(lon_ref))
                if -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0:
                    return Coordinates(
                        latitude=lat,
                        longitude=lon,
                        source="exif_gps",
                        location_label="EXIF GPS Metadata",
                    )
    except Exception:
        return None
    return None


def compute_visual_metrics(image_path: Path, has_exif_gps: bool = False) -> VisualMetrics:
    """Compute objective OpenCV visual telemetry from an uploaded image (downsampled for large frames)."""
    bgr = cv2.imread(str(image_path))
    if bgr is None:
        raise ValueError("Unable to decode uploaded image via OpenCV.")

    orig_height, orig_width = bgr.shape[:2]

    # Downsample working buffer for fast telemetry on high-res aerial/drone frames
    work = bgr
    if orig_width > 800:
        scale = 800.0 / float(orig_width)
        work = cv2.resize(bgr, (800, max(1, int(round(orig_height * scale)))), interpolation=cv2.INTER_AREA)

    height, width = work.shape[:2]
    gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(work, cv2.COLOR_BGR2HSV)

    mean_brightness = float(np.mean(gray))
    contrast_std = float(np.std(gray))

    edges = cv2.Canny(gray, 80, 180)
    edge_density = float(np.count_nonzero(edges)) / float(edges.size)

    h, s, v = cv2.split(hsv)
    clear_water_mask = (h >= 85) & (h <= 135) & (s >= 35) & (v >= 35) & (v <= 215)
    turbid_water_mask = (h >= 12) & (h <= 34) & (s >= 25) & (s <= 140) & (v >= 55) & (v <= 195)
    vegetation_mask = (h >= 35) & (h <= 84) & (s >= 40) & (v >= 35)

    total_px = float(width * height)
    water_hue_ratio = float(np.count_nonzero(clear_water_mask)) / total_px
    turbid_water_ratio = float(np.count_nonzero(turbid_water_mask)) / total_px
    vegetation_ratio = float(np.count_nonzero(vegetation_mask)) / total_px

    return VisualMetrics(
        width=int(orig_width),
        height=int(orig_height),
        mean_brightness=round(mean_brightness, 2),
        contrast_std=round(contrast_std, 2),
        water_hue_ratio=round(water_hue_ratio, 4),
        turbid_water_ratio=round(turbid_water_ratio, 4),
        edge_density=round(edge_density, 4),
        vegetation_ratio=round(vegetation_ratio, 4),
        has_exif_gps=has_exif_gps,
    )


def draw_detections(
    image_path: Path,
    detections: List[DetectedObject],
    output_path: Path,
) -> Path:
    """Render bounding boxes, class names, and confidence labels onto an annotated image."""
    img = cv2.imread(str(image_path))
    if img is None:
        raise ValueError("Unable to load image for annotation.")

    h, w = img.shape[:2]
    scale = max(0.45, min(1.0, w / 1100.0))
    thickness = max(2, int(round(2.5 * scale)))
    font = cv2.FONT_HERSHEY_SIMPLEX

    for det in detections:
        x1 = max(0, int(round(det.bbox.x1)))
        y1 = max(0, int(round(det.bbox.y1)))
        x2 = min(w - 1, int(round(det.bbox.x2)))
        y2 = min(h - 1, int(round(det.bbox.y2)))

        color = COLOR_MAP_BGR.get(det.category, COLOR_MAP_BGR["general"])
        cv2.rectangle(img, (x1, y1), (x2, y2), color, thickness)

        label = f"{det.class_name} {det.confidence * 100:.0f}%"
        (tw, th), baseline = cv2.getTextSize(label, font, 0.52 * scale + 0.1, max(1, thickness - 1))
        label_y1 = max(0, y1 - th - baseline - 8)
        label_y2 = label_y1 + th + baseline + 8
        cv2.rectangle(img, (x1, label_y1), (min(w - 1, x1 + tw + 10), label_y2), color, -1)
        cv2.putText(
            img,
            label,
            (x1 + 5, label_y2 - baseline - 4),
            font,
            0.52 * scale + 0.1,
            (11, 18, 32),
            max(1, thickness - 1),
            cv2.LINE_AA,
        )

    footer = f"FloodGuard AI | Detections: {len(detections)}"
    cv2.rectangle(img, (0, max(0, h - 28)), (min(w, 310), h), (11, 18, 32), -1)
    cv2.putText(img, footer, (10, max(18, h - 9)), font, 0.48, (238, 211, 34), 1, cv2.LINE_AA)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    if not cv2.imwrite(str(output_path), img):
        raise ValueError("Failed to write annotated image output.")
    return output_path


def save_upload_bytes(content: bytes, original_filename: str, upload_dir: Path) -> Tuple[str, Path]:
    ext = validate_image_bytes(content, original_filename)
    unique_name = f"{uuid.uuid4().hex[:12]}{ext}"
    dest = upload_dir / unique_name
    dest.write_bytes(content)
    return unique_name, dest


def cleanup_old_uploads(upload_dir: Path, annotated_dir: Path, max_files: int = 100) -> None:
    """Prune oldest uploaded/annotated files beyond max_files to bound disk usage."""
    if max_files <= 0:
        return
    for folder in (upload_dir, annotated_dir):
        if not folder.exists():
            continue
        files = [p for p in folder.iterdir() if p.is_file()]
        if len(files) <= max_files:
            continue
        files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
        for old_file in files[max_files:]:
            try:
                old_file.unlink(missing_ok=True)
            except OSError:
                pass

"""YOLO model loading and inference.

The model is loaded ONCE (in `YoloDetector.__init__`) and kept in memory.
All detections come from the real model file (models/best.pt). Nothing is invented.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from app.config import BASE_DIR, Settings, load_model_settings
from app.schemas import BoundingBoxPixels, InferenceResult, ModelInfo, RawDetection

# Keep Ultralytics' own settings file inside our project (not in the user's AppData).
os.environ.setdefault("YOLO_CONFIG_DIR", str(BASE_DIR / ".ultralytics"))

from ultralytics import YOLO  # noqa: E402  (must come after setting the env var)

logger = logging.getLogger("shelfai.inference")

UNKNOWN_BRAND = "Unknown"


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------
class ModelNotLoadedError(Exception):
    """The model is not available (missing file or failed to load)."""


class InferenceError(Exception):
    """The model was loaded but running it on the image failed."""


# ---------------------------------------------------------------------------
# Class check: compare the model's classes with sku_catalog.json
# ---------------------------------------------------------------------------
@dataclass
class ClassCheckResult:
    class_check_ok: bool
    model_class_count: int
    catalog_class_count: int
    warnings: list[str] = field(default_factory=list)


def check_classes(model_names: dict[int, str], catalog_names: dict[int, str]) -> ClassCheckResult:
    """Compare {class_id: name} from the model and from the catalog.

    Never raises. Differences are listed as warnings:
    - ids missing in the model, ids missing in the catalog, and ids whose names differ.
    """
    warnings: list[str] = []
    for class_id in sorted(set(catalog_names) - set(model_names)):
        warnings.append(
            f"Class id {class_id} ('{catalog_names[class_id]}') is in the catalog but NOT in the model; "
            "the model can never output it."
        )
    for class_id in sorted(set(model_names) - set(catalog_names)):
        warnings.append(
            f"Class id {class_id} ('{model_names[class_id]}') is in the model but NOT in the catalog; "
            f"its detections will get brand '{UNKNOWN_BRAND}'."
        )
    for class_id in sorted(set(model_names) & set(catalog_names)):
        if model_names[class_id] != catalog_names[class_id]:
            warnings.append(
                f"Class id {class_id} name mismatch: model='{model_names[class_id]}', "
                f"catalog='{catalog_names[class_id]}'."
            )
    return ClassCheckResult(
        class_check_ok=not warnings,
        model_class_count=len(model_names),
        catalog_class_count=len(catalog_names),
        warnings=warnings,
    )


def load_catalog(path: Path) -> dict[int, dict[str, Any]]:
    """Read sku_catalog.json and return {class_id: {sku_key, brand, product_name, flavour}}."""
    data = json.loads(path.read_text(encoding="utf-8"))
    catalog: dict[int, dict[str, Any]] = {}
    for sku_key, info in data["skus"].items():
        catalog[int(info["class_id"])] = {
            "sku_key": sku_key,
            "brand": info.get("brand", UNKNOWN_BRAND),
            "product_name": info.get("product_name", sku_key),
            "flavour": info.get("flavour", ""),
        }
    return catalog


# ---------------------------------------------------------------------------
# The detector
# ---------------------------------------------------------------------------
class YoloDetector:
    """Loads best.pt once and runs detection on Pillow images."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.model_settings = load_model_settings(settings)  # model_settings.json + .env overrides

        weights = settings.weights_path
        if not weights.exists() or weights.stat().st_size == 0:
            raise ModelNotLoadedError(f"Weights file missing or empty: {weights}")
        if not settings.sku_catalog_path.exists():
            raise ModelNotLoadedError(f"SKU catalog missing: {settings.sku_catalog_path}")

        try:
            self.model = YOLO(str(weights))
        except Exception as exc:
            raise ModelNotLoadedError(f"Could not load the model: {exc}") from exc

        self.names: dict[int, str] = {int(k): str(v) for k, v in self.model.names.items()}
        self.catalog = load_catalog(settings.sku_catalog_path)

        # Compare model classes with the catalog. Warn clearly but never crash.
        catalog_names = {cid: info["sku_key"] for cid, info in self.catalog.items()}
        self.class_check = check_classes(self.names, catalog_names)
        for message in self.class_check.warnings:
            logger.warning("CLASS CHECK: %s", message)
        if self.class_check.class_check_ok:
            logger.info("Class check OK: %d classes match the catalog.", len(self.names))

        # YOLO models are not safe to call from several threads at once.
        self._lock = threading.Lock()

    # --- defaults and info -------------------------------------------------
    @property
    def default_conf(self) -> float:
        return float(self.model_settings["conf"])

    @property
    def default_iou(self) -> float:
        return float(self.model_settings["iou"])

    @property
    def model_info(self) -> ModelInfo:
        ms = self.model_settings
        return ModelInfo(
            model_variant=str(ms["model_variant"]),
            weights_file=str(ms["weights_file"]),
            ultralytics_version=str(ms["ultralytics_version"]),
            imgsz=int(ms["imgsz"]),
            conf=float(ms["conf"]),
            iou=float(ms["iou"]),
            agnostic_nms=bool(ms["agnostic_nms"]),
            num_classes=len(self.names),
        )

    def lookup_sku(self, class_id: int, class_name: str) -> dict[str, str]:
        """Brand and product for a class id. Unknown ids get a safe fallback (no crash)."""
        info = self.catalog.get(class_id)
        if info is None:
            return {"sku_key": class_name, "brand": UNKNOWN_BRAND, "product_name": class_name}
        return {"sku_key": info["sku_key"], "brand": info["brand"], "product_name": info["product_name"]}

    def list_classes(self) -> list[dict[str, Any]]:
        """Every class id known to the catalog OR the model, with flags for where it exists."""
        classes: list[dict[str, Any]] = []
        for class_id in sorted(set(self.catalog) | set(self.names)):
            info = self.catalog.get(class_id)
            model_name = self.names.get(class_id)
            if info is not None:
                entry = {
                    "class_id": class_id,
                    "sku_key": info["sku_key"],
                    "brand": info["brand"],
                    "product_name": info["product_name"],
                    "flavour": info.get("flavour", ""),
                }
            else:  # in the model but not in the catalog
                entry = {
                    "class_id": class_id,
                    "sku_key": model_name or str(class_id),
                    "brand": UNKNOWN_BRAND,
                    "product_name": model_name or str(class_id),
                    "flavour": "",
                }
            entry["in_model"] = model_name is not None
            entry["in_catalog"] = info is not None
            classes.append(entry)
        return classes

    def warmup(self) -> float:
        """Run one prediction on a blank image so the first real request is fast
        (the first call is slow because the model sets itself up). Returns seconds."""
        started = time.perf_counter()
        size = int(self.model_settings["imgsz"])
        self.detect(Image.new("RGB", (size, size), (255, 255, 255)))
        return time.perf_counter() - started

    # --- detection ---------------------------------------------------------
    def detect(self, image: Image.Image, conf: float | None = None, iou: float | None = None) -> InferenceResult:
        """Run the model on an RGB Pillow image and return Contract B data."""
        conf = self.default_conf if conf is None else conf
        iou = self.default_iou if iou is None else iou
        width, height = image.size

        # Pillow gives RGB. Ultralytics treats a numpy array as BGR (OpenCV style).
        # If we passed RGB directly, red and blue would be swapped and the model would
        # see wrong colours (bad for brand packaging). So we flip the channel order
        # with [:, :, ::-1] and make the array contiguous in memory.
        bgr = np.ascontiguousarray(np.asarray(image.convert("RGB"))[:, :, ::-1])

        try:
            with self._lock:
                results = self.model.predict(
                    source=bgr,
                    conf=conf,
                    iou=iou,
                    imgsz=int(self.model_settings["imgsz"]),
                    agnostic_nms=bool(self.model_settings["agnostic_nms"]),
                    device=self.settings.device,
                    verbose=False,
                )
            result = results[0]
        except Exception as exc:
            logger.exception("Inference failed")
            raise InferenceError(f"Inference failed: {exc}") from exc

        detections: list[RawDetection] = []
        for box in result.boxes:  # zero detections -> loop does nothing -> empty list
            class_id = int(box.cls[0])
            x1, y1, x2, y2 = (float(v) for v in box.xyxy[0].tolist())
            # Keep boxes inside the image
            x1, x2 = min(max(x1, 0.0), width), min(max(x2, 0.0), width)
            y1, y2 = min(max(y1, 0.0), height), min(max(y2, 0.0), height)
            if x2 <= x1 or y2 <= y1:
                continue  # empty box after clipping
            detections.append(
                RawDetection(
                    class_id=class_id,
                    class_name=self.names.get(class_id, str(result.names.get(class_id, class_id))),
                    confidence=round(min(max(float(box.conf[0]), 0.0), 1.0), 4),
                    bbox=BoundingBoxPixels(x1=round(x1, 2), y1=round(y1, 2), x2=round(x2, 2), y2=round(y2, 2)),
                )
            )

        # Stable order so results are repeatable: top to bottom, then left to right.
        detections.sort(key=lambda d: (d.bbox.y1, d.bbox.x1))
        return InferenceResult(width=width, height=height, detections=detections)

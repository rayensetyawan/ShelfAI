"""Backend settings: defaults, .env overrides, and merging with models/model_settings.json."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic_settings import BaseSettings, SettingsConfigDict

# Project root = the folder that contains `app/` (built from this file's location,
# so it works on any computer and never uses an absolute path).
BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"


class Settings(BaseSettings):
    """All backend settings. Override any of them with an environment variable
    named SHELFAI_<NAME> or by putting it in a `.env` file (see .env.example)."""

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_prefix="SHELFAI_",
        extra="ignore",
    )

    # --- Paths (all inside this project) ---
    weights_path: Path = MODELS_DIR / "best.pt"
    sku_catalog_path: Path = MODELS_DIR / "sku_catalog.json"
    model_settings_path: Path = MODELS_DIR / "model_settings.json"

    # --- Inference settings (defaults match model_settings.json) ---
    conf: float = 0.35  # minimum confidence to keep a detection
    iou: float = 0.45  # NMS overlap threshold
    imgsz: int = 640  # image size the model sees
    agnostic_nms: bool = True  # one box per object even if classes overlap
    device: str = "cpu"  # inference runs on CPU

    # --- Upload rules ---
    max_upload_mb: int = 10
    upload_overhead_margin_kb: int = 64  # extra room for multipart headers when checking Content-Length
    allowed_content_types: list[str] = ["image/jpeg", "image/png"]
    min_image_width: int = 32
    min_image_height: int = 32

    # --- Behaviour switches ---
    include_other_cereal: bool = True  # count `other_cereal` in facings/SOS (it is always listed in detections)
    warmup_on_startup: bool = True  # run one blank prediction at startup so the first request is fast
    analytics_engine: str = "bryan"  # temporary_standin remains available as an explicit fallback

    # --- CORS (who may call the API from a browser/app). "*" = everyone (dev only) ---
    cors_allow_origins: list[str] = ["*"]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def max_request_bytes(self) -> int:
        """Biggest request body we accept by Content-Length (file limit + multipart overhead)."""
        return self.max_upload_bytes + self.upload_overhead_margin_kb * 1024


@lru_cache
def get_settings() -> Settings:
    """Return the settings (created once, then reused)."""
    return Settings()


def load_model_settings(settings: Settings | None = None) -> dict[str, Any]:
    """Load models/model_settings.json and merge it with the Settings.

    Rule: the JSON file gives the model's recommended values. If you set a value
    yourself (env var or .env), your value wins. This lets a new best.pt come with
    its own JSON and need no code change.
    """
    settings = settings or get_settings()
    path = settings.model_settings_path
    if not path.exists():
        raise FileNotFoundError(f"Model settings file not found: {path}")
    data = json.loads(path.read_text(encoding="utf-8"))

    merged: dict[str, Any] = {
        "model_variant": data.get("model_variant", "unknown"),
        "weights_file": data.get("weights_file", settings.weights_path.name),
        "ultralytics_version": data.get("ultralytics_version", "unknown"),
        "imgsz": data.get("imgsz", settings.imgsz),
        "conf": data.get("recommended_conf", settings.conf),
        "iou": data.get("recommended_iou", settings.iou),
        "agnostic_nms": data.get("agnostic_nms", settings.agnostic_nms),
    }
    # Values the user set explicitly (env/.env) override the JSON.
    for field in ("imgsz", "conf", "iou", "agnostic_nms"):
        if field in settings.model_fields_set:
            merged[field] = getattr(settings, field)
    return merged

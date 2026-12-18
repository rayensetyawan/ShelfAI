from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "02_Ryan_Backend"
if BACKEND_DIR.exists() and str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

try:
    from app.services.analytics_interface import AnalyticsError  # type: ignore[import-not-found]
except ImportError:
    class AnalyticsError(Exception):
        """Error if input is invalid or analytics process is failed."""


try:
    from app.schemas import (  # type: ignore[import-not-found]
        AuditReport,
        BoundingBoxNormalized,
        BoundingBoxPixels,
        BrandDistribution,
        Detection,
        InferenceResult,
        RawDetection,
        SkuCount,
        Summary,
    )
except ImportError:
    from pydantic import BaseModel, Field

    class BoundingBoxPixels(BaseModel):
        x1: float = Field(..., ge=0)
        y1: float = Field(..., ge=0)
        x2: float = Field(..., ge=0)
        y2: float = Field(..., ge=0)

    class BoundingBoxNormalized(BaseModel):
        x1: float = Field(..., ge=0, le=1)
        y1: float = Field(..., ge=0, le=1)
        x2: float = Field(..., ge=0, le=1)
        y2: float = Field(..., ge=0, le=1)

    class RawDetection(BaseModel):
        class_id: int = Field(..., ge=0)
        class_name: str
        confidence: float = Field(..., ge=0, le=1)
        bbox: BoundingBoxPixels

    class InferenceResult(BaseModel):
        width: int = Field(..., gt=0)
        height: int = Field(..., gt=0)
        detections: list[RawDetection] = Field(default_factory=list)

    class Summary(BaseModel):
        total_facings: int = Field(..., ge=0)
        unique_skus_detected: int = Field(..., ge=0)
        confidence_threshold_used: float = Field(..., ge=0, le=1)

    class SkuCount(BaseModel):
        sku_key: str
        product_name: str
        brand: str
        count: int = Field(..., ge=0)
        avg_confidence: float = Field(..., ge=0, le=1)

    class BrandDistribution(BaseModel):
        brand: str
        facing_count: int = Field(..., ge=0)
        sos_percentage: float = Field(..., ge=0, le=100)

    class Detection(BaseModel):
        bbox: BoundingBoxPixels
        bbox_norm: BoundingBoxNormalized
        class_id: int = Field(..., ge=0)
        class_name: str
        sku_key: str
        brand: str
        product_name: str
        confidence: float = Field(..., ge=0, le=1)
        counted: bool = True

    class AuditReport(BaseModel):
        summary: Summary
        sku_counts: list[SkuCount] = Field(default_factory=list)
        brand_distribution: list[BrandDistribution] = Field(default_factory=list)
        detections: list[Detection] = Field(default_factory=list)
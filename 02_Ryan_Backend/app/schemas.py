"""Pydantic models (data shapes) for the ShelfAI API.

Part 1: Contract B (inference -> analytics), made by Ryan's inference code.
Part 2: Contract C (final API response). Fields marked [BRYAN] will be filled by
        Bryan's analytics engine; the rest is filled by Ryan's backend.
Part 3: Error and health responses.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------------------
# Part 1 - Contract B: raw detections (Ryan -> Bryan)
# ---------------------------------------------------------------------------
class BoundingBoxPixels(BaseModel):
    """A box in pixel coordinates of the ORIGINAL uploaded image."""

    x1: float = Field(..., ge=0, description="Left edge (pixels).")
    y1: float = Field(..., ge=0, description="Top edge (pixels).")
    x2: float = Field(..., ge=0, description="Right edge (pixels).")
    y2: float = Field(..., ge=0, description="Bottom edge (pixels).")

    model_config = ConfigDict(
        json_schema_extra={"example": {"x1": 120.5, "y1": 80.0, "x2": 260.25, "y2": 310.75}}
    )


class BoundingBoxNormalized(BaseModel):
    """A box with every value between 0 and 1 (fraction of image width/height)."""

    x1: float = Field(..., ge=0, le=1, description="Left edge (0-1).")
    y1: float = Field(..., ge=0, le=1, description="Top edge (0-1).")
    x2: float = Field(..., ge=0, le=1, description="Right edge (0-1).")
    y2: float = Field(..., ge=0, le=1, description="Bottom edge (0-1).")

    model_config = ConfigDict(
        json_schema_extra={"example": {"x1": 0.1, "y1": 0.08, "x2": 0.22, "y2": 0.31}}
    )


class RawDetection(BaseModel):
    """One detection straight from the YOLO model (Contract B)."""

    class_id: int = Field(..., ge=0, description="Class number from the model (0-17).")
    class_name: str = Field(..., description="Canonical SKU key from the model, e.g. 'nestle_milo'.")
    confidence: float = Field(..., ge=0, le=1, description="Model confidence, 0.0 to 1.0.")
    bbox: BoundingBoxPixels = Field(..., description="Box in pixel coordinates.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "class_id": 2,
                "class_name": "nestle_milo",
                "confidence": 0.8123,
                "bbox": {"x1": 120.5, "y1": 80.0, "x2": 260.25, "y2": 310.75},
            }
        }
    )


class InferenceResult(BaseModel):
    """Everything inference passes to analytics (Contract B)."""

    width: int = Field(..., gt=0, description="Original image width in pixels.")
    height: int = Field(..., gt=0, description="Original image height in pixels.")
    detections: list[RawDetection] = Field(default_factory=list, description="Real model detections.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "width": 4000,
                "height": 3000,
                "detections": [
                    {
                        "class_id": 2,
                        "class_name": "nestle_milo",
                        "confidence": 0.8123,
                        "bbox": {"x1": 120.5, "y1": 80.0, "x2": 260.25, "y2": 310.75},
                    }
                ],
            }
        }
    )


# ---------------------------------------------------------------------------
# Part 2 - Contract C: final API response
# ---------------------------------------------------------------------------
class Summary(BaseModel):
    """Overall numbers for the shelf. [BRYAN] total_facings and unique_skus_detected."""

    total_facings: int = Field(..., ge=0, description="[BRYAN] Total product facings counted.")
    unique_skus_detected: int = Field(..., ge=0, description="[BRYAN] Number of different SKUs found.")
    confidence_threshold_used: float = Field(
        ..., ge=0, le=1, description="Confidence threshold used for this analysis (Ryan's config)."
    )

    model_config = ConfigDict(
        json_schema_extra={
            "example": {"total_facings": 12, "unique_skus_detected": 4, "confidence_threshold_used": 0.35}
        }
    )


class SkuCount(BaseModel):
    """Count for one SKU. [BRYAN] All fields come from Bryan's engine."""

    sku_key: str = Field(..., description="[BRYAN] SKU key, e.g. 'nestle_milo'.")
    product_name: str = Field(..., description="[BRYAN] Human-readable product name.")
    brand: str = Field(..., description="[BRYAN] Brand name.")
    count: int = Field(..., ge=0, description="[BRYAN] Number of facings of this SKU.")
    avg_confidence: float = Field(..., ge=0, le=1, description="[BRYAN] Average confidence for this SKU.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "sku_key": "nestle_milo",
                "product_name": "Milo Cereal",
                "brand": "Nestle",
                "count": 5,
                "avg_confidence": 0.8123,
            }
        }
    )


class BrandDistribution(BaseModel):
    """Share of shelf for one brand. [BRYAN] All fields come from Bryan's engine."""

    brand: str = Field(..., description="[BRYAN] Brand name.")
    facing_count: int = Field(..., ge=0, description="[BRYAN] Facings for this brand.")
    sos_percentage: float = Field(
        ..., ge=0, le=100, description="[BRYAN] Share of Shelf = brand facings / total facings * 100."
    )

    model_config = ConfigDict(
        json_schema_extra={"example": {"brand": "Nestle", "facing_count": 7, "sos_percentage": 58.33}}
    )


class Detection(BaseModel):
    """One enriched detection for the app to draw (used by /analyze)."""

    bbox: BoundingBoxPixels = Field(..., description="Box in pixels of the original image (same as /detect).")
    bbox_norm: BoundingBoxNormalized = Field(
        ..., description="Same box as 0-1 values (x/width, y/height), clipped to 0-1."
    )
    class_id: int = Field(..., ge=0, description="Class number from the model.")
    class_name: str = Field(..., description="Class name from the model.")
    sku_key: str = Field(..., description="[BRYAN] SKU key (normally the same as class_name).")
    brand: str = Field(..., description="[BRYAN] Brand from the SKU catalog ('Unknown' if the id is not in it).")
    product_name: str = Field(..., description="[BRYAN] Product name from the SKU catalog.")
    confidence: float = Field(..., ge=0, le=1, description="Model confidence, 0.0 to 1.0.")
    counted: bool = Field(
        True,
        description="[BRYAN] False only if this detection was left out of facings/SOS "
        "(other_cereal while include_other_cereal=false).",
    )

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bbox": {"x1": 120.5, "y1": 80.0, "x2": 260.25, "y2": 310.75},
                "bbox_norm": {"x1": 0.0301, "y1": 0.0267, "x2": 0.0651, "y2": 0.1036},
                "class_id": 2,
                "class_name": "nestle_milo",
                "sku_key": "nestle_milo",
                "brand": "Nestle",
                "product_name": "Milo Cereal",
                "confidence": 0.8123,
                "counted": True,
            }
        }
    )


class AuditReport(BaseModel):
    """What an analytics engine returns (the analytics part of Contract C).

    Bryan's real engine must return exactly this shape.
    """

    summary: Summary = Field(..., description="Overall numbers.")
    sku_counts: list[SkuCount] = Field(default_factory=list, description="Count per SKU.")
    brand_distribution: list[BrandDistribution] = Field(default_factory=list, description="SOS per brand.")
    detections: list[Detection] = Field(default_factory=list, description="Enriched detections (input order).")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "summary": {"total_facings": 1, "unique_skus_detected": 1, "confidence_threshold_used": 0.35},
                "sku_counts": [
                    {"sku_key": "nestle_milo", "product_name": "Milo Cereal", "brand": "Nestle",
                     "count": 1, "avg_confidence": 0.8123}
                ],
                "brand_distribution": [{"brand": "Nestle", "facing_count": 1, "sos_percentage": 100.0}],
                "detections": [
                    {
                        "bbox": {"x1": 120.5, "y1": 80.0, "x2": 260.25, "y2": 310.75},
                        "bbox_norm": {"x1": 0.0301, "y1": 0.0267, "x2": 0.0651, "y2": 0.1036},
                        "class_id": 2, "class_name": "nestle_milo", "sku_key": "nestle_milo",
                        "brand": "Nestle", "product_name": "Milo Cereal", "confidence": 0.8123, "counted": True,
                    }
                ],
            }
        }
    )


class ModelInfo(BaseModel):
    """Which model produced the result."""

    model_variant: str = Field(..., description="YOLO variant, e.g. 'yolo11s'.")
    weights_file: str = Field(..., description="Weights file name, e.g. 'best.pt'.")
    ultralytics_version: str = Field(..., description="Ultralytics version the model was trained with.")
    imgsz: int = Field(..., description="Image size used for inference.")
    conf: float = Field(..., description="Confidence threshold used.")
    iou: float = Field(..., description="NMS IoU threshold used.")
    agnostic_nms: bool = Field(True, description="True = one box per object even if classes overlap.")
    num_classes: int = Field(..., ge=0, description="Number of classes the model knows.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "model_variant": "yolo11s",
                "weights_file": "best.pt",
                "ultralytics_version": "8.4.230",
                "imgsz": 640,
                "conf": 0.35,
                "iou": 0.45,
                "num_classes": 18,
            }
        }
    )


class AnalyzeResponse(BaseModel):
    """Final response of POST /analyze (Contract C)."""

    image_width: int = Field(..., gt=0, description="Image width in pixels (after the EXIF rotation fix).")
    image_height: int = Field(..., gt=0, description="Image height in pixels (after the EXIF rotation fix).")
    # Summary, SKU counts, and brand distribution come from the configured analytics engine.
    summary: Summary = Field(..., description="Overall shelf numbers.")
    sku_counts: list[SkuCount] = Field(default_factory=list, description="[BRYAN] Count per SKU.")
    brand_distribution: list[BrandDistribution] = Field(
        default_factory=list, description="[BRYAN] Share of shelf per brand."
    )
    detections: list[Detection] = Field(default_factory=list, description="Enriched real detections to draw.")
    annotated_image: str = Field(..., description="Annotated JPEG as base64 text (no 'data:' prefix).")
    annotated_image_media_type: str = Field(..., description="Media type of annotated_image.")
    model: ModelInfo = Field(..., description="Model that produced the detections.")
    analytics_source: str = Field(
        ..., description="Which engine produced the numbers, usually 'bryan'."
    )
    processing_time_ms: int = Field(..., ge=0, description="Time to process the request, in milliseconds.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "image_width": 4000,
                "image_height": 3000,
                "summary": {"total_facings": 1, "unique_skus_detected": 1, "confidence_threshold_used": 0.5},
                "sku_counts": [
                    {"sku_key": "nestle_milo", "product_name": "Milo Cereal", "brand": "Nestle",
                     "count": 1, "avg_confidence": 0.8123}
                ],
                "brand_distribution": [{"brand": "Nestle", "facing_count": 1, "sos_percentage": 100.0}],
                "detections": [
                    {
                        "bbox": {"x1": 120.5, "y1": 80.0, "x2": 260.25, "y2": 310.75},
                        "bbox_norm": {"x1": 0.0301, "y1": 0.0267, "x2": 0.0651, "y2": 0.1036},
                        "class_id": 2, "class_name": "nestle_milo", "sku_key": "nestle_milo",
                        "brand": "Nestle", "product_name": "Milo Cereal", "confidence": 0.8123, "counted": True,
                    }
                ],
                "annotated_image": "<base64 text of the annotated JPEG>",
                "annotated_image_media_type": "image/jpeg",
                "model": {
                    "model_variant": "yolo11s", "weights_file": "best.pt", "ultralytics_version": "8.4.230",
                    "imgsz": 800, "conf": 0.5, "iou": 0.45, "agnostic_nms": True, "num_classes": 43,
                },
                "analytics_source": "bryan",
                "processing_time_ms": 850,
            }
        }
    )


# ---------------------------------------------------------------------------
# Part 3 - Errors and health
# ---------------------------------------------------------------------------
class ErrorResponse(BaseModel):
    """Shape of every error the API returns."""

    error: str = Field(..., description="Short error code, e.g. 'invalid_image_type'.")
    message: str = Field(..., description="Human-readable explanation.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {"error": "invalid_image_type", "message": "Only JPEG and PNG images are allowed."}
        }
    )


class HealthResponse(BaseModel):
    """Response of the health-check endpoint."""

    status: str = Field(..., description="'ok' if the model and the analytics engine both work, otherwise 'degraded'.")
    model_loaded: bool = Field(..., description="True if best.pt is loaded.")
    class_check_ok: bool = Field(
        ..., description="True if the model's classes exactly match sku_catalog.json."
    )
    model_class_count: int = Field(..., ge=0, description="Number of classes inside best.pt.")
    catalog_class_count: int = Field(..., ge=0, description="Number of classes in sku_catalog.json.")
    warnings: list[str] = Field(default_factory=list, description="Problems found at startup.")
    model_info: ModelInfo | None = Field(None, description="Model details (null if not loaded).")
    load_error: str | None = Field(None, description="Why the model failed to load, if it did.")
    analytics_engine: str = Field("bryan", description="Which analytics engine is configured.")
    analytics_loaded: bool = Field(..., description="True if the analytics engine loaded and can run.")
    analytics_error: str | None = Field(None, description="Why the analytics engine does not work, if it does not.")
    warmup_done: bool = Field(False, description="True if the startup warm-up prediction succeeded.")
    warmup_ms: int | None = Field(None, description="How long the warm-up took (null if it did not run).")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "status": "ok",
                "model_loaded": True,
                "class_check_ok": True,
                "model_class_count": 43,
                "catalog_class_count": 43,
                "warnings": [],
                "model_info": {
                    "model_variant": "yolo11s",
                    "weights_file": "best.pt",
                    "ultralytics_version": "8.4.230",
                    "imgsz": 800,
                    "conf": 0.5,
                    "iou": 0.45,
                    "agnostic_nms": True,
                    "num_classes": 43,
                },
                "load_error": None,
                "analytics_engine": "bryan",
                "analytics_loaded": True,
                "analytics_error": None,
                "warmup_done": True,
                "warmup_ms": 1200,
            }
        }
    )


class ClassInfo(BaseModel):
    """One product class (SKU) known to the catalog and/or the model."""

    class_id: int = Field(..., ge=0, description="Class number.")
    sku_key: str = Field(..., description="Canonical SKU key, e.g. 'nestle_milo'.")
    brand: str = Field(..., description="Brand from the catalog ('Unknown' if not in the catalog).")
    product_name: str = Field(..., description="Product name from the catalog.")
    flavour: str = Field("", description="Flavour from the catalog (empty if not in the catalog).")
    in_model: bool = Field(..., description="True if the loaded model can output this class id.")
    in_catalog: bool = Field(..., description="True if the class is in sku_catalog.json.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "class_id": 2,
                "sku_key": "nestle_milo",
                "brand": "Nestle",
                "product_name": "Milo Cereal",
                "flavour": "Chocolate Malt",
                "in_model": True,
                "in_catalog": True,
            }
        }
    )


class ClassesResponse(BaseModel):
    """Response of GET /classes: the SKU list for the mobile app."""

    model_class_count: int = Field(..., ge=0, description="Number of classes inside best.pt.")
    catalog_class_count: int = Field(..., ge=0, description="Number of classes in sku_catalog.json.")
    class_check_ok: bool = Field(..., description="True if the model and the catalog match exactly.")
    warnings: list[str] = Field(default_factory=list, description="Class-check warnings.")
    classes: list[ClassInfo] = Field(default_factory=list, description="All classes, sorted by class_id.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "model_class_count": 17,
                "catalog_class_count": 18,
                "class_check_ok": False,
                "warnings": ["Class id 17 ('other_cereal') is in the catalog but NOT in the model; the model can never output it."],
                "classes": [
                    {"class_id": 2, "sku_key": "nestle_milo", "brand": "Nestle", "product_name": "Milo Cereal",
                     "flavour": "Chocolate Malt", "in_model": True, "in_catalog": True},
                    {"class_id": 17, "sku_key": "other_cereal", "brand": "Other", "product_name": "Other Cereal",
                     "flavour": "Unlisted", "in_model": False, "in_catalog": True},
                ],
            }
        }
    )


class DetectResponse(BaseModel):
    """Response of POST /detect: raw detections (Contract B style) plus the annotated image."""

    image_width: int = Field(..., gt=0, description="Image width in pixels (after the EXIF rotation fix).")
    image_height: int = Field(..., gt=0, description="Image height in pixels (after the EXIF rotation fix).")
    detection_count: int = Field(..., ge=0, description="Number of detections.")
    detections: list[RawDetection] = Field(default_factory=list, description="Real model detections.")
    confidence_threshold_used: float = Field(..., ge=0, le=1, description="conf used for this request.")
    iou_threshold_used: float = Field(..., ge=0, le=1, description="iou used for this request.")
    annotated_image: str = Field(..., description="Annotated JPEG as base64 text (no 'data:' prefix).")
    annotated_image_media_type: str = Field(..., description="Media type of annotated_image.")
    processing_time_ms: int = Field(..., ge=0, description="Time to process the request, in milliseconds.")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "image_width": 4000,
                "image_height": 3000,
                "detection_count": 1,
                "detections": [
                    {
                        "class_id": 2,
                        "class_name": "nestle_milo",
                        "confidence": 0.8123,
                        "bbox": {"x1": 120.5, "y1": 80.0, "x2": 260.25, "y2": 310.75},
                    }
                ],
                "confidence_threshold_used": 0.35,
                "iou_threshold_used": 0.45,
                "annotated_image": "<base64 text of the annotated JPEG>",
                "annotated_image_media_type": "image/jpeg",
                "processing_time_ms": 850,
            }
        }
    )

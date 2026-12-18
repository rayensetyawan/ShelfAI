from __future__ import annotations

from schema import (
    AnalyticsError,
    BoundingBoxNormalized,
    BoundingBoxPixels,
    Detection,
    InferenceResult,
)
from sku_mapping import SKUMapper

OTHER_CEREAL_KEY = "other_cereal"


def _clip(val: float, low: float, high: float) -> float:
    return min(max(val, low), high)


class DetectionPostProcessor:
    """Input validation, optional confidence filtering, and normalization of coordinates detection"""

    def __init__(
        self,
        mapper: SKUMapper,
        apply_confidence_filter: bool = False,
        min_confidence: float = 0.35,
        per_sku_min_confidence: dict[str, float] | None = None,
    ) -> None:
        self.mapper = mapper
        self.apply_confidence_filter = apply_confidence_filter
        self.min_confidence = min_confidence
        self.per_sku_min_confidence = per_sku_min_confidence or {}

    def normalize_and_enrich(
        self,
        inference: InferenceResult,
        confidence_threshold: float,
        include_other_cereal: bool = True,
    ) -> list[Detection]:
        if inference is None:
            raise AnalyticsError("Inference input cannot be None.")
        if inference.width <= 0 or inference.height <= 0:
            raise AnalyticsError(f"Picture size is not valid: {inference.width}x{inference.height}")
        if not (0.0 <= confidence_threshold <= 1.0):
            raise AnalyticsError(f"confidence_threshold must 0.0-1.0, get: {confidence_threshold}")
        if inference.detections is None:
            raise AnalyticsError("List detections cannot be None.")

        width, height = float(inference.width), float(inference.height)
        enriched: list[Detection] = []

        for raw in inference.detections:
            if not (0.0 <= raw.confidence <= 1.0):
                raise AnalyticsError(f"Confidence value not valid: {raw.confidence}")

            box = raw.bbox
            if box.x2 < box.x1 or box.y2 < box.y1:
                raise AnalyticsError(
                    f"Coordinates of bbox not valid: ({box.x1}, {box.y1}, {box.x2}, {box.y2})"
                )

            sku = self.mapper.lookup(raw.class_id, raw.class_name)

            if self.apply_confidence_filter:
                threshold = self.per_sku_min_confidence.get(sku.sku_key, self.min_confidence)
                if raw.confidence < threshold:
                    continue

            x1 = _clip(box.x1, 0.0, width)
            y1 = _clip(box.y1, 0.0, height)
            x2 = _clip(box.x2, 0.0, width)
            y2 = _clip(box.y2, 0.0, height)
            if x2 <= x1 or y2 <= y1:
                continue

            bbox_norm = BoundingBoxNormalized(
                x1=round(_clip(x1 / width, 0.0, 1.0), 6),
                y1=round(_clip(y1 / height, 0.0, 1.0), 6),
                x2=round(_clip(x2 / width, 0.0, 1.0), 6),
                y2=round(_clip(y2 / height, 0.0, 1.0), 6),
            )

            is_other = OTHER_CEREAL_KEY in (sku.sku_key, raw.class_name)
            counted = include_other_cereal or (not is_other)

            enriched.append(
                Detection(
                    bbox=BoundingBoxPixels(x1=x1, y1=y1, x2=x2, y2=y2),
                    bbox_norm=bbox_norm,
                    class_id=raw.class_id,
                    class_name=raw.class_name,
                    sku_key=sku.sku_key,
                    brand=sku.brand,
                    product_name=sku.product_name,
                    confidence=raw.confidence,
                    counted=counted,
                )
            )

        return enriched
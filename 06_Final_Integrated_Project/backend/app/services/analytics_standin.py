# ==============================================================================
# TEMPORARY STAND-IN for Bryan's analytics engine (03_Bryan_Analytics_Engine).
# Replace when his module is ready (see docs/BRYAN_INTEGRATION.md).
# It only does simple counting on the REAL detections. It invents nothing.
# ==============================================================================
"""Simple placeholder analytics: facing counts, SKU counts and facing-based SOS."""

from __future__ import annotations

from collections import defaultdict
from functools import lru_cache
from typing import Any

from app.config import Settings
from app.schemas import (
    AuditReport,
    BoundingBoxNormalized,
    BrandDistribution,
    Detection,
    InferenceResult,
    SkuCount,
    Summary,
)
from app.services.inference import UNKNOWN_BRAND, load_catalog

OTHER_CEREAL_KEY = "other_cereal"


def _clip01(value: float) -> float:
    return min(max(value, 0.0), 1.0)


class TemporaryStandInEngine:
    """Counts facings (one facing per counted detection) and computes brand SOS."""

    name = "temporary_standin"

    def __init__(self, catalog: dict[int, dict[str, Any]] | None = None) -> None:
        # `catalog` = {class_id: {sku_key, brand, product_name, ...}}. Loaded lazily from
        # sku_catalog.json if not given (tests can pass their own).
        self._catalog = catalog

    def _get_catalog(self, settings: Settings) -> dict[int, dict[str, Any]]:
        if self._catalog is None:
            self._catalog = load_catalog(settings.sku_catalog_path)
        return self._catalog

    def analyze(
        self, inference: InferenceResult, settings: Settings, confidence_threshold: float
    ) -> AuditReport:
        catalog = self._get_catalog(settings)
        width, height = inference.width, inference.height

        detections: list[Detection] = []
        # sku_key -> [count, sum_confidence, brand, product_name]
        sku_stats: dict[str, list[Any]] = {}
        brand_facings: dict[str, int] = defaultdict(int)
        total_facings = 0

        for raw in inference.detections:
            info = catalog.get(raw.class_id)
            if info is None:  # id not in the catalog: safe fallback, never crash
                sku_key, brand, product = raw.class_name, UNKNOWN_BRAND, raw.class_name
            else:
                sku_key, brand, product = info["sku_key"], info["brand"], info["product_name"]

            is_other = OTHER_CEREAL_KEY in (sku_key, raw.class_name)
            counted = settings.include_other_cereal or not is_other

            if counted:
                total_facings += 1
                brand_facings[brand] += 1
                stat = sku_stats.setdefault(sku_key, [0, 0.0, brand, product])
                stat[0] += 1
                stat[1] += raw.confidence

            box = raw.bbox
            detections.append(
                Detection(
                    bbox=box,
                    bbox_norm=BoundingBoxNormalized(
                        x1=round(_clip01(box.x1 / width), 6),
                        y1=round(_clip01(box.y1 / height), 6),
                        x2=round(_clip01(box.x2 / width), 6),
                        y2=round(_clip01(box.y2 / height), 6),
                    ),
                    class_id=raw.class_id,
                    class_name=raw.class_name,
                    sku_key=sku_key,
                    brand=brand,
                    product_name=product,
                    confidence=raw.confidence,
                    counted=counted,
                )
            )

        # Biggest count first; ties sorted by name so the order is always the same.
        sku_counts = [
            SkuCount(
                sku_key=key,
                product_name=stat[3],
                brand=stat[2],
                count=stat[0],
                avg_confidence=round(stat[1] / stat[0], 4),
            )
            for key, stat in sorted(sku_stats.items(), key=lambda kv: (-kv[1][0], kv[0]))
        ]

        # SOS = brand facings / total facings * 100.
        # NOTE: each value is rounded to 2 decimals on its own, so the sum can be 99.99 or
        # 100.01. We do NOT force it to 100.00. Empty shelf: total_facings is 0, so no division.
        brand_distribution = [
            BrandDistribution(
                brand=brand,
                facing_count=count,
                sos_percentage=round(count / total_facings * 100, 2),
            )
            for brand, count in sorted(brand_facings.items(), key=lambda kv: (-kv[1], kv[0]))
        ]

        return AuditReport(
            summary=Summary(
                total_facings=total_facings,
                unique_skus_detected=len(sku_stats),
                confidence_threshold_used=confidence_threshold,
            ),
            sku_counts=sku_counts,
            brand_distribution=brand_distribution,
            detections=detections,
        )


@lru_cache
def get_standin_engine() -> TemporaryStandInEngine:
    """One shared stand-in instance (the catalog is loaded once)."""
    return TemporaryStandInEngine()

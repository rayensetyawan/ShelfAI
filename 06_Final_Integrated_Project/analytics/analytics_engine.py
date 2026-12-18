from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

ENGINE_ROOT = Path(__file__).resolve().parent
if str(ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(ENGINE_ROOT))

from facing_count import DetectionPostProcessor, FacingCounter  # noqa: E402
from schema import AnalyticsError, AuditReport, InferenceResult, Summary  # noqa: E402
from sku_mapping import SKUMapper  # noqa: E402
from sos_calculation import SOSCalculator  # noqa: E402


class BryanEngine:
    """The primary Analytics Engine (Member 3) for processes AI detections into an AuditReport."""

    name = "bryan"

    def __init__(
        self,
        catalog: dict[int, dict[str, Any]] | None = None,
        catalog_path: Path | None = None,
        apply_confidence_filter: bool = False,
        min_confidence: float = 0.35,
        per_sku_min_confidence: dict[str, float] | None = None,
        include_other_cereal: bool = True,
    ) -> None:
        self._explicit_catalog = catalog
        self._explicit_catalog_path = catalog_path
        self._mapper: SKUMapper | None = None

        self.apply_confidence_filter = apply_confidence_filter
        self.min_confidence = min_confidence
        self.per_sku_min_confidence = per_sku_min_confidence or {}
        self.default_include_other = include_other_cereal

        self.counter = FacingCounter()
        self.sos_calculator = SOSCalculator()

    def _get_mapper(self, settings: Any) -> SKUMapper:
        if self._mapper is not None:
            return self._mapper

        if self._explicit_catalog is not None:
            self._mapper = SKUMapper(catalog_data=self._explicit_catalog)
        elif self._explicit_catalog_path is not None:
            self._mapper = SKUMapper(catalog_path=self._explicit_catalog_path)
        elif settings is not None and getattr(settings, "sku_catalog_path", None) is not None:
            self._mapper = SKUMapper(catalog_path=Path(settings.sku_catalog_path))
        else:
            self._mapper = SKUMapper()

        return self._mapper

    def analyze(
        self,
        inference: InferenceResult,
        settings: Any = None,
        confidence_threshold: float = 0.35,
    ) -> AuditReport:
        try:
            mapper = self._get_mapper(settings)
            include_other = (
                getattr(settings, "include_other_cereal", self.default_include_other)
                if settings is not None
                else self.default_include_other
            )

            postprocessor = DetectionPostProcessor(
                mapper=mapper,
                apply_confidence_filter=self.apply_confidence_filter,
                min_confidence=self.min_confidence,
                per_sku_min_confidence=self.per_sku_min_confidence,
            )
            detections = postprocessor.normalize_and_enrich(
                inference=inference,
                confidence_threshold=confidence_threshold,
                include_other_cereal=include_other,
            )

            total_facings, sku_counts = self.counter.count_facings(detections)
            brand_distribution = self.sos_calculator.calculate(detections, total_facings)

            return AuditReport(
                summary=Summary(
                    total_facings=total_facings,
                    unique_skus_detected=len(sku_counts),
                    confidence_threshold_used=confidence_threshold,
                ),
                sku_counts=sku_counts,
                brand_distribution=brand_distribution,
                detections=detections,
            )
        except AnalyticsError:
            raise
        except Exception as exc:
            raise AnalyticsError(f"Error in BryanEngine: {exc}") from exc
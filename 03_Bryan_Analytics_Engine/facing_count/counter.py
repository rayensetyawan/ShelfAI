from __future__ import annotations

from typing import Any

from schema import Detection, SkuCount


class FacingCounter:
    """Calculating the total number of facings and total facings, and also the average confidence per SKU."""

    def count_facings(self, detections: list[Detection]) -> tuple[int, list[SkuCount]]:
        # sku_key -> [count, sum_confidence, brand, product_name]
        sku_stats: dict[str, list[Any]] = {}
        total_facings = 0

        for det in detections:
            if not det.counted:
                continue
            total_facings += 1
            stat = sku_stats.setdefault(det.sku_key, [0, 0.0, det.brand, det.product_name])
            stat[0] += 1
            stat[1] += det.confidence

        sku_counts = [
            SkuCount(
                sku_key=sku_key,
                product_name=stat[3],
                brand=stat[2],
                count=stat[0],
                avg_confidence=round(stat[1] / stat[0], 4),
            )
            for sku_key, stat in sorted(sku_stats.items(), key=lambda kv: (-kv[1][0], kv[0]))
        ]
        return total_facings, sku_counts
from __future__ import annotations

from collections import defaultdict

from schema import BrandDistribution, Detection


class SOSCalculator:
    """Categorizing the detections by brand and calculating the Share of Self (SOS %)"""

    def calculate(self, detections: list[Detection], total_facings: int) -> list[BrandDistribution]:
        if total_facings <= 0:
            return []

        brand_facings: dict[str, int] = defaultdict(int)
        for det in detections:
            if det.counted:
                brand_facings[det.brand] += 1

        # SOS formula = (facing brand / total facing) * 100, rounded to 2 decimal places
        return [
            BrandDistribution(
                brand=brand,
                facing_count=count,
                sos_percentage=round((count / total_facings) * 100.0, 2),
            )
            for brand, count in sorted(brand_facings.items(), key=lambda kv: (-kv[1], kv[0]))
        ]
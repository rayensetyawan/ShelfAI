from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from schema import AnalyticsError

UNKNOWN_BRAND = "Unknown"


@dataclass(frozen=True)
class SKUInfo:
    class_id: int
    sku_key: str
    brand: str
    product_name: str
    flavour: str = ""
    is_known: bool = True


class SKUMapper:
    """Mapping the 'class_id' AI-generated result into SKU metadata, product names, and brands."""

    def __init__(
        self,
        catalog_data: dict[int, dict[str, Any]] | None = None,
        catalog_path: Path | None = None,
    ) -> None:
        self._by_id: dict[int, SKUInfo] = {}

        if catalog_data is not None:
            self._load_from_dict(catalog_data)
        elif catalog_path is not None:
            self._load_from_file(catalog_path)
        else:
            default_file = Path(__file__).resolve().parent / "sku_catalog.json"
            if default_file.exists():
                self._load_from_file(default_file)

    def _load_from_dict(self, catalog_data: dict[int, dict[str, Any]]) -> None:
        for cid, info in catalog_data.items():
            class_id = int(cid)
            sku_key = str(info.get("sku_key", f"class_{class_id}"))
            self._by_id[class_id] = SKUInfo(
                class_id=class_id,
                sku_key=sku_key,
                brand=str(info.get("brand", UNKNOWN_BRAND)),
                product_name=str(info.get("product_name", sku_key)),
                flavour=str(info.get("flavour", "")),
                is_known=True,
            )

    def _load_from_file(self, path: Path) -> None:
        if not path.exists():
            raise AnalyticsError(f"SKU catalog files cannot be found: {path}")
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            skus = raw["skus"]
        except Exception as exc:
            raise AnalyticsError(f"The SKU catalaog JSON format is not valid: {exc}") from exc

        for sku_key, info in skus.items():
            class_id = int(info["class_id"])
            self._by_id[class_id] = SKUInfo(
                class_id=class_id,
                sku_key=sku_key,
                brand=str(info.get("brand", UNKNOWN_BRAND)),
                product_name=str(info.get("product_name", sku_key)),
                flavour=str(info.get("flavour", "")),
                is_known=True,
            )

    def lookup(self, class_id: int, raw_class_name: str) -> SKUInfo:
        """Find the SKU details. If the 'class_id' not registered yet, return a safe fallback."""
        if class_id in self._by_id:
            return self._by_id[class_id]
        return SKUInfo(
            class_id=class_id,
            sku_key=raw_class_name or f"unknown_{class_id}",
            brand=UNKNOWN_BRAND,
            product_name=raw_class_name or f"Unknown ({class_id})",
            flavour="",
            is_known=False,
        )
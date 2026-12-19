# 03_Bryan_Analytics_Engine

Analytical processing engine for **ShelfAI** (Member 3). Converts raw AI bounding-box detections into structured retail shelf audit metrics including SKU mapping, facing counts, brand aggregation, and Share of Shelf (SOS) percentages.

The active backend selects Bryan's engine by default and passes its matching 43-class catalog through `Settings.sku_catalog_path`. The catalog under this module's `sku_mapping/` folder is a copy of the backend's 43-class `models/sku_catalog.json` for standalone use; copy it again whenever the backend's catalog changes. Check `/health` for `analytics_engine: "bryan"` and `/classes` for the active class mapping.

## Module Structure
- `analytics_engine.py` — Main entry point (`BryanEngine`) implementing the backend `AnalyticsEngine` interface.
- `schema.py` — Data contracts (`InferenceResult`, `AuditReport`, `Summary`, `SkuCount`, `BrandDistribution`, `Detection`) and `AnalyticsError`.
- `sku_mapping/` — Maps model `class_id` values to product names and brands using `sku_catalog.json` (with safe fallback to `"Unknown"` for unmapped IDs).
- `facing_count/` — Input validation, optional confidence filtering, bounding-box normalization (`0.0–1.0`), `other_cereal` toggle handling (`post_process.py`), and per-SKU facing count & average confidence calculation (`counter.py`).
- `sos_calculation/` — Brand-level facing aggregation and Share of Shelf percentage computation (`calcu.py`).
- `tests/` — Unit tests covering normal shelves, empty shelves, confidence thresholds, `other_cereal` exclusion, unknown IDs, and invalid inputs.

## Running Unit Tests
```bash
cd 03_Bryan_Analytics_Engine
python -m pytest -v

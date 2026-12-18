# How to plug Bryan's analytics engine into the backend

> **Current implementation, 2026-12-17:** Integration is complete. `app/config.py` defaults to `bryan`; `app/services/analytics_interface.py` loads Bryan's module from the source or assembled layout. The active model and backend catalog both have 43 classes, and recommended confidence is 0.50. `/analyze` returns `analytics_source: "bryan"`. The instructions below are archived from the old 17/18-class handoff and are not steps still required for the active system.

## Archived integration plan

Right now `/analyze` uses a **TEMPORARY stand-in** (`app/services/analytics_standin.py`).
It only counts the real detections. Bryan's real engine (`03_Bryan_Analytics_Engine`) will replace it.
You only need to change **ONE place**.

## The one place to change
File: `02_Ryan_Backend/app/services/analytics_interface.py`
Function: `get_analytics_engine(settings)` (at the bottom of the file).

1. Make Bryan's engine a class with a `name` and an `analyze` method (see below).
2. In `get_analytics_engine`, add a branch that returns it, for example:
   ```python
   if name == "bryan":
       from analytics_engine import BryanEngine   # Bryan's module
       return BryanEngine()
   ```
3. Choose it with the setting `SHELFAI_ANALYTICS_ENGINE=bryan` (in `.env`), or change the default of
   `analytics_engine` in `app/config.py`.

Nothing else changes: `/analyze` shows `"analytics_source": "bryan"` so everybody can see which engine made the numbers.

## What Bryan's engine receives (INPUT)
```python
engine.analyze(inference, settings, confidence_threshold) -> AuditReport
```
| Argument | What it is |
|---|---|
| `inference` | `InferenceResult` (Contract B): `width`, `height`, and `detections` |
| `settings` | the backend `Settings` (for example `settings.include_other_cereal`) |
| `confidence_threshold` | the `conf` value used for this request (float, 0-1) |

Each item in `inference.detections` (`RawDetection`) has:
- `class_id` (int)
- `class_name` (str, the SKU key from `best.pt`, for example `"nestle_milo"`)
- `confidence` (float 0-1)
- `bbox` with `x1, y1, x2, y2` in **pixels** of the image

The detections are REAL model output. The model has 17 classes (ids 0-16). The catalog (`models/sku_catalog.json`) has 18 (id 17 `other_cereal`), so `other_cereal` is never detected right now.

## What Bryan's engine returns (OUTPUT)
An `AuditReport` (defined in `app/schemas.py`):
- `summary`: `total_facings`, `unique_skus_detected`, `confidence_threshold_used`
- `sku_counts`: list of `{sku_key, product_name, brand, count, avg_confidence}`
- `brand_distribution`: list of `{brand, facing_count, sos_percentage}`
- `detections`: one item per input detection, in the SAME order, each with
  `bbox` (pixels), `bbox_norm` (0-1), `class_id`, `class_name`, `sku_key`, `brand`, `product_name`,
  `confidence`, `counted` (true/false)

Rules the backend and its tests expect:
- **Empty detections must work:** `total_facings` 0 and empty lists, no crash.
- `counted == true` detections = `total_facings` = sum of `sku_counts[].count` = sum of `brand_distribution[].facing_count`.
- `sos_percentage` = brand facings / total facings * 100 (facing-based), between 0 and 100.
- Unknown class ids must not crash (stand-in uses brand `"Unknown"`).
- Keep brand text exactly as in the catalog (for example `Kellogg's`).
- If `settings.include_other_cereal` is false, `other_cereal` detections stay in `detections` with `counted: false` and are left out of the numbers.
- Raise `AnalyticsError` (from `analytics_interface.py`) for problems; the API then answers HTTP 500 `analytics_failure`.

## Tiny example
Input (image 1000 x 500):
```python
InferenceResult(width=1000, height=500, detections=[
  RawDetection(class_id=2, class_name="nestle_milo", confidence=0.8,
               bbox=BoundingBoxPixels(x1=100, y1=50, x2=200, y2=250)),
  RawDetection(class_id=9, class_name="kelloggs_frosties", confidence=0.6,
               bbox=BoundingBoxPixels(x1=300, y1=50, x2=400, y2=250)),
])
```
Output (shortened):
```json
{
  "summary": {"total_facings": 2, "unique_skus_detected": 2, "confidence_threshold_used": 0.35},
  "sku_counts": [
    {"sku_key": "kelloggs_frosties", "product_name": "Frosties", "brand": "Kellogg's", "count": 1, "avg_confidence": 0.6},
    {"sku_key": "nestle_milo", "product_name": "Milo Cereal", "brand": "Nestle", "count": 1, "avg_confidence": 0.8}
  ],
  "brand_distribution": [
    {"brand": "Kellogg's", "facing_count": 1, "sos_percentage": 50.0},
    {"brand": "Nestle", "facing_count": 1, "sos_percentage": 50.0}
  ],
  "detections": [
    {"bbox": {"x1": 100, "y1": 50, "x2": 200, "y2": 250}, "bbox_norm": {"x1": 0.1, "y1": 0.1, "x2": 0.2, "y2": 0.5},
     "class_id": 2, "class_name": "nestle_milo", "sku_key": "nestle_milo", "brand": "Nestle",
     "product_name": "Milo Cereal", "confidence": 0.8, "counted": true},
    {"bbox": {"x1": 300, "y1": 50, "x2": 400, "y2": 250}, "bbox_norm": {"x1": 0.3, "y1": 0.1, "x2": 0.4, "y2": 0.5},
     "class_id": 9, "class_name": "kelloggs_frosties", "sku_key": "kelloggs_frosties", "brand": "Kellogg's",
     "product_name": "Frosties", "confidence": 0.6, "counted": true}
  ]
}
```
(Ties are sorted by name, so "Kellogg's" comes before "Nestle" here.)

## Test it
Run `python -m pytest tests/test_analytics.py tests/test_analyze_api.py`.
`test_engine_can_be_swapped` shows how a different engine is injected, and `tests/test_analytics.py` shows the expected maths.
A full example response is in `docs/example_analyze_response.json`; the exact API format is in `docs/openapi.json`.

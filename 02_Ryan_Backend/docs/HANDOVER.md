# ShelfAI Backend — Team Handover Guide (Member 2: Ryan)

> **Current implementation, 2026-12-17:** The backend loads the experimental 43-class model and its matching catalog. Bryan's analytics engine is the default; `/health` reports `analytics_engine: "bryan"` and a successful 43/43 class check. The recommended confidence is 0.50. The responsive client is a browser app served at `/`, not a React Native/Expo build. See the [backend README](../README.md), [current validation](../../04_Oliver_Testing_Validation/validation_report/CURRENT_VALIDATION_2026-12-17.md), and live `/openapi.json` for the active contract. The guidance below records the earlier 17/18-class handoff and should not be used to configure the active system.

## Archived handoff guidance

Short notes for each teammate on how to work with `02_Ryan_Backend/`.

---

## For Bryan (Member 3 — Analytics Engine)

Right now `/analyze` uses a **TEMPORARY stand-in** (`app/services/analytics_standin.py`). You only need to change **one place** to plug in your real engine:

- **Where to plug in:** `app/services/analytics_interface.py` → `get_analytics_engine(settings)`. Add a branch (e.g. `if name == "bryan":`) that returns your engine class, then set `SHELFAI_ANALYTICS_ENGINE=bryan` (or change the default in `app/config.py`).
- **Input:** `analyze(inference: InferenceResult, settings: Settings, confidence_threshold: float)`
  - `inference` has `width`, `height`, and `detections` (list of `RawDetection`: `class_id`, `class_name`, `confidence`, `bbox {x1, y1, x2, y2}` in pixels).
- **Output:** `AuditReport` (from `app/schemas.py`) containing `summary`, `sku_counts`, `brand_distribution`, and enriched `detections` (pixel `bbox` + normalized `bbox_norm` + `sku_key`, `brand`, `product_name`, `counted`).
- **Rules:** Handle empty detections cleanly (0 facings, empty lists), never crash on an unknown `class_id` (fallback brand `"Unknown"`), keep `"Kellogg's"` apostrophe, and raise `AnalyticsError` on failure.
- **Testing together:** Run `python -m pytest tests/test_analytics.py tests/test_analyze_api.py` inside `02_Ryan_Backend/.venv`. Full details & example: [BRYAN_INTEGRATION.md](BRYAN_INTEGRATION.md).

---

## For Oliver (Member 4 — Testing & QA)

- **Start the backend:** Run `powershell -ExecutionPolicy Bypass -File .\run_server.ps1` inside `02_Ryan_Backend/`.
- **Run my automated tests:** Activate `.venv` and run `python -m pytest` (79 tests covering validation, size limits, `/health`, `/classes`, `/detect`, `/analyze`, `/analyze/image`, and analytics maths).
- **Endpoints to test:**
  - `GET /health` — verify `model_loaded: true`, `warmup_done: true`, and check `warnings`.
  - `GET /classes` — inspect the SKU list and `in_model` flags.
  - `POST /detect` — raw YOLO detections (for comparing against ground truth).
  - `POST /analyze` — full audit report (currently using `analytics_source: "temporary_standin"`).
  - `POST /analyze/image` — returns the annotated JPEG directly.
- **Known issues (not backend bugs):**
  1. The current `best.pt` is weak (7 training images; test mAP50 = 0.0) and makes wrong predictions on unseen photos.
  2. `best.pt` has 17 classes (0–16), missing `other_cereal` (id 17 in `sku_catalog.json`). `/health` and `/classes` warn about this on purpose.
- **Reporting a bug to Ryan:** Please include the endpoint, HTTP status code, the JSON error response (`error` + `message`), the image used (or its size/format), and the matching one-line request log from the uvicorn terminal.

---

## For Joshua (Member 5 — Mobile App)

- **Base URL:** `http://<laptop-ip>:8000` (when Ryan runs `run_server.ps1`, the script prints the exact Wi-Fi IPv4 URL). Phone and laptop must be on the **same Wi-Fi**. Test `http://<laptop-ip>:8000/docs` in the phone browser first.
- **Main endpoint:** `POST /analyze` with `multipart/form-data` and a file field named `file` (JPEG or PNG, max 10 MB). Optional query params: `?conf=0.35&iou=0.45`.
- **Optional endpoints:** `GET /health` (connection check), `GET /classes` (SKU list), `POST /analyze/image` (raw annotated JPEG).
- **Response fields you need from `/analyze`:**
  - `summary`: `{ total_facings, unique_skus_detected, confidence_threshold_used }`
  - `sku_counts`: `[{ sku_key, product_name, brand, count, avg_confidence }]`
  - `brand_distribution`: `[{ brand, facing_count, sos_percentage }]`
  - `detections`: `[{ bbox, bbox_norm, class_id, class_name, sku_key, brand, product_name, confidence, counted }]`
  - `annotated_image` + `annotated_image_media_type` (`"image/jpeg"`), plus `image_width`, `image_height`, `analytics_source`.
- **Box format:**
  - `bbox` is an **object** `{ x1, y1, x2, y2 }` in pixels of the EXIF-corrected image.
  - `bbox_norm` is `{ x1, y1, x2, y2 }` normalized `0..1` (easiest for drawing responsive overlays on screen).
- **Showing the annotated image in React Native:** `annotated_image` has **no** `data:` prefix. Build the URI as:
  ```ts
  const uri = `data:${data.annotated_image_media_type};base64,${data.annotated_image}`;
  // <Image source={{ uri }} />
  ```
- **Error shape:** Every non-200 error returns `{"error": "<code>", "message": "<human text>"}` — show `data.message` to the user.
- **Full schema & sample JSON:** [openapi.json](openapi.json) and [example_analyze_response.json](example_analyze_response.json) (also copied to `07_Documentation/api_documentation/`).

---

## For Keanu (Member 1 — AI Model)

When you have a retrained model ready, please deliver these files so Ryan can drop them into `02_Ryan_Backend/models/` with **zero code changes**:

1. `best.pt` — trained with `ultralytics==8.4.230` (or tell Ryan if the Ultralytics version changed).
2. `sku_catalog.json` — only if classes changed. Make sure **every** `class_id` in `best.pt` matches `sku_catalog.json` (both id and `sku_key`), including id 17 (`other_cereal`) if trained.
3. Recommended values for `imgsz`, `recommended_conf`, `recommended_iou`, and `agnostic_nms` (Ryan will update `models/model_settings.json`).
4. **Do not** rely on absolute paths like `C:\Users\keanu\...` — the backend ignores `model_config.json` and only loads `best.pt`, `sku_catalog.json`, and `model_settings.json`.

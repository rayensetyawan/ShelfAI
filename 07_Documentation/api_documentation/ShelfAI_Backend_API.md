# ShelfAI Backend API Reference (Member 2 — Ryan)

Base URL (local development): `http://<server-ip>:8000`  
Interactive Swagger UI: `http://<server-ip>:8000/docs`  
Machine-readable OpenAPI schema: `openapi.json` (in this folder)  
Current sample response: `example_analyze_response.json` (base64 image omitted); archived v1 response: `example_analyze_response_17class_old.json`

> **Current default (2026-12-17):** `/analyze` uses Bryan's analytics engine and the experimental 43-class model. The examples below use current health and class metadata. The saved v1 file is explicitly archived; use live `/health`, `/classes`, and `/openapi.json` for runtime values.

---

## 1. Endpoints Overview

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health check, model status, class-check warnings, analytics engine name and status, warm-up status |
| `GET` | `/classes` | Full SKU catalog + whether each `class_id` is present in the loaded model (`in_model`) |
| `POST` | `/detect` | Raw YOLO detections (Contract B style) + base64 annotated JPEG |
| `POST` | `/analyze` | Full shelf audit (Contract C): summary, SKU counts, brand SOS, enriched detections + base64 annotated JPEG |
| `POST` | `/analyze/image` | *(Optional)* Returns only the annotated JPEG (`image/jpeg`) with header `X-Detection-Count` |

---

## 2. Upload Rules (`POST /detect`, `/analyze`, `/analyze/image`)

- **Content-Type:** `multipart/form-data` with file field named `file`.
- **Allowed formats:** JPEG (`image/jpeg`) and PNG (`image/png`). HEIC is not supported.
- **Size limit:** 10 MB (`SHELFAI_MAX_UPLOAD_MB`). Checked early via `Content-Length` AND safely while streaming chunks.
- **Minimum dimensions:** 32 × 32 pixels.
- **EXIF orientation:** Automatically applied before detection; `image_width`, `image_height`, and all bounding boxes match the upright image.
- **Optional query parameters:**
  - `conf` (float, `0.0`–`1.0`, default `0.50` for the active 43-class model): minimum confidence threshold.
  - `iou` (float, `0.0`–`1.0`, default `0.45`): NMS overlap threshold.

---

## 3. Endpoint Details

### `GET /health`
Returns `200 OK`:
```json
{
  "status": "ok",
  "model_loaded": true,
  "class_check_ok": true,
  "model_class_count": 43,
  "catalog_class_count": 43,
  "warnings": [],
  "model_info": {
    "model_variant": "yolo11s (full_rebuild_experimental)",
    "weights_file": "best.pt",
    "ultralytics_version": "8.4.230",
    "imgsz": 800,
    "conf": 0.5,
    "iou": 0.45,
    "agnostic_nms": true,
    "num_classes": 43
  },
  "load_error": null,
  "analytics_engine": "bryan",
  "analytics_loaded": true,
  "analytics_error": null,
  "warmup_done": true,
  "warmup_ms": 4177
}
```

- `status` is `"ok"` when the model and the analytics engine both work, otherwise `"degraded"`. The HTTP status is `200` in both cases, so check this field.
- `analytics_loaded` is `true` when the analytics engine loaded and can run. If it is `false`, `analytics_error` says why and `/analyze` returns `500` with `analytics_failure`.
- `load_error` says why the model did not load, if it did not.

### `GET /classes`
Returns `200 OK` (or `503` if model is not loaded):
```json
{
  "model_class_count": 43,
  "catalog_class_count": 43,
  "class_check_ok": true,
  "warnings": [],
  "classes": [
    {
      "class_id": 0,
      "sku_key": "milo",
      "brand": "Nestle",
      "product_name": "Milo",
      "flavour": "",
      "in_model": true,
      "in_catalog": true
    }
  ]
}
```

### `POST /detect`
Returns `200 OK` with raw detections (`class_id`, `class_name`, `confidence`, pixel `bbox: {x1, y1, x2, y2}`), `detection_count`, `image_width`, `image_height`, `confidence_threshold_used`, `iou_threshold_used`, `annotated_image` (base64 JPEG, no `data:` prefix), `annotated_image_media_type` (`"image/jpeg"`), and `processing_time_ms`.

### `POST /analyze`
Returns `200 OK` (Contract C). See `example_analyze_response.json` for a full real response:
- `summary`: `total_facings`, `unique_skus_detected`, `confidence_threshold_used`
- `sku_counts`: `[{ sku_key, product_name, brand, count, avg_confidence }]` (sorted by count desc, then `sku_key`)
- `brand_distribution`: `[{ brand, facing_count, sos_percentage }]` (facing-based SOS = `brand_facings / total_facings * 100`, 2 decimals)
- `detections`: `[{ bbox, bbox_norm, class_id, class_name, sku_key, brand, product_name, confidence, counted }]`
  - `bbox`: `{ x1, y1, x2, y2 }` in pixels of the EXIF-corrected image
  - `bbox_norm`: `{ x1, y1, x2, y2 }` normalized `0..1`
- `annotated_image`: base64 JPEG (no `data:` prefix; longest side capped at 1600 px)
- `annotated_image_media_type`: `"image/jpeg"`
- `model`: model metadata
- `analytics_source`: `"bryan"` by default, or `"temporary_standin"` when explicitly configured
- `processing_time_ms`: server processing time in ms

### `POST /analyze/image` *(Optional)*
Returns `200 OK` with raw JPEG bytes (`Content-Type: image/jpeg`) and header `X-Detection-Count`.

---

## 4. Client Examples

### PowerShell (`curl.exe`)
```powershell
curl.exe -X POST "http://127.0.0.1:8000/analyze?conf=0.50" -F "file=@shelf.jpg;type=image/jpeg"
```

### React Native / TypeScript (`fetch` + `FormData`)
```ts
const form = new FormData();
form.append("file", { uri: photoUri, name: "shelf.jpg", type: "image/jpeg" } as any);

const res = await fetch(`http://${SERVER_IP}:8000/analyze`, { method: "POST", body: form });
const data = await res.json();
if (!res.ok) throw new Error(`${data.error}: ${data.message}`);

const annotatedUri = `data:${data.annotated_image_media_type};base64,${data.annotated_image}`;
```

---

## 5. Error Format & Status Codes

All errors return `{"error": "<code>", "message": "<human-readable text>"}`:

| HTTP | `error` code | Cause |
|---|---|---|
| 400 | `empty_file` | File is 0 bytes |
| 400 | `invalid_image` | Not a valid image or corrupt file |
| 400 | `image_too_small` | Width or height below 32 px |
| 413 | `file_too_large` | Exceeds 10 MB limit (early `Content-Length` check or chunked check) |
| 415 | `unsupported_media_type` | Not JPEG or PNG |
| 422 | `invalid_request` | Missing `file` or invalid `conf`/`iou` |
| 404 / 405 | `http_404` / `http_405` | Unknown route or wrong HTTP method |
| 500 | `inference_failed` | Model inference failed |
| 500 | `analytics_failure` | Analytics engine failed |
| 500 | `internal_error` | Unexpected server error |
| 503 | `model_not_loaded` | Model weights unavailable |

---

## 6. CORS & Known Limitations

- **CORS:** Default `["*"]` is for local development only. Restrict `SHELFAI_CORS_ALLOW_ORIGINS` before any production deployment.
- **Model quality:** The current 43-class rebuild is experimental. On the historical three-photo test, 10/18 fronts had correct identities and count error was 38.9%; see the [evaluation](../../01_Keanu_AI_Dataset_Training/evaluation/full_review/RESULTS.md).
- **Analytics:** Bryan's engine is the default. The temporary stand-in is available as an explicit fallback via `SHELFAI_ANALYTICS_ENGINE`.

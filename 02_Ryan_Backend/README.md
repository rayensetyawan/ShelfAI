# 02_Ryan_Backend — ShelfAI FastAPI Backend

FastAPI backend for **ShelfAI** (Member 2 — Ryan). Upload a supermarket cereal shelf photo and get real YOLO detections (`models/best.pt`), an annotated image, and facing / Share of Shelf (SOS) numbers.

`/analyze` uses Bryan's analytics engine by default. The response field `analytics_source` shows which engine produced the numbers. The temporary stand-in remains an explicit fallback via `SHELFAI_ANALYTICS_ENGINE=temporary_standin`.

## Model and handoff status (2026-12-17)

The backend now serves the experimental 43-class rebuild with its matching catalog and model settings. The recommended confidence is 0.50 and the image size is 800. The historical three-photo test had 10 correct identities out of 18 annotated fronts and 38.9% count error. These diagnostics do not establish deployment reliability; see [current model results](../01_Keanu_AI_Dataset_Training/evaluation/full_review/RESULTS.md). The [2026-12-11 handoff report](docs/training_handoff_result.json) concerns the previous v1 model and remains for history. The current backend suite has 80 passing tests; the repository-wide check also exercises the integrated snapshot.

---

## 1. Requirements & Setup (Windows PowerShell)

- **Python 3.12** (tested on Python 3.12.10; do not use Python 3.13).

```powershell
cd 02_Ryan_Backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

- If PowerShell blocks scripts, run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **Reproducible install:** Use `requirements.txt` normally. If a package update breaks something on another computer, install the exact versions that passed all tests instead:
  ```powershell
  pip install -r requirements.lock.txt
  ```

---

## 2. Run the Server

### Easiest way (works from ANY folder, prints the phone URL)
```powershell
powershell -ExecutionPolicy Bypass -File .\run_server.ps1
```
Optional flags:
- `-Port 8080` (default `8000`)
- `-HostName 127.0.0.1` (default `0.0.0.0` so a phone on the same Wi-Fi can connect)

### Or run uvicorn directly
```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`

---

## 3. Phone Cannot Connect?

If Joshua's phone app cannot reach the server on your laptop:

1. **Same Wi-Fi:** Your laptop and the phone must be connected to the exact same Wi-Fi network. (Campus/guest Wi-Fi sometimes blocks device-to-device traffic — if that happens, use a phone hotspot.)
2. **Private network profile:** In Windows **Settings → Network & internet → Wi-Fi**, set the network profile to **Private** (Windows blocks incoming connections on Public networks).
3. **Windows Firewall (run PowerShell as Administrator):**
   - Allow inbound TCP on port 8000 for this demo:
     ```powershell
     New-NetFirewallRule -DisplayName "ShelfAI Backend (TCP 8000)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8000 -Profile Private
     ```
   - Remove that rule when you are done:
     ```powershell
     Remove-NetFirewallRule -DisplayName "ShelfAI Backend (TCP 8000)"
     ```
4. **Quick browser test from the phone:** Open `http://<your-laptop-ip>:8000/docs` in Safari/Chrome on the phone (use the IP printed by `run_server.ps1`). If the Swagger page loads, the network and firewall are working.

---

## 4. Endpoints

| Method | Path | What it does |
|---|---|---|
| `GET` | `/health` | Server status, `model_loaded`, class-check result & warnings, `analytics_engine`, `analytics_loaded`, `analytics_error`, `warmup_done`, `model_info`. `status` is `degraded` if the model or the analytics engine does not work |
| `GET` | `/classes` | Full SKU list (`class_id`, `sku_key`, `brand`, `product_name`, `flavour`, `in_model`, `in_catalog`) plus counts & warnings |
| `POST` | `/detect` | Upload `file` (JPEG/PNG). Optional query params `conf`, `iou` (0–1). Returns raw detections (Contract B style) + base64 annotated image |
| `POST` | `/analyze` | Same upload & params. Returns Contract C JSON: `summary`, `sku_counts`, `brand_distribution`, enriched `detections` (pixel + 0–1 boxes), base64 annotated image, `model`, `analytics_source` |
| `POST` | `/analyze/image` | *(Optional)* Same upload & params. Returns only the annotated JPEG (`image/jpeg`), with header `X-Detection-Count` |

---

## 5. Example Requests & Responses

### PowerShell (`curl.exe`)
```powershell
curl.exe -X POST "http://127.0.0.1:8000/analyze?conf=0.50" -F "file=@shelf.jpg;type=image/jpeg"
```

### PowerShell (`Invoke-RestMethod`)
```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8000/health"
```

### React Native / JavaScript (`fetch` + `FormData`, for Joshua)
```ts
const form = new FormData();
form.append("file", {
  uri: photoUri,       // e.g. from expo-image-picker or expo-camera
  name: "shelf.jpg",
  type: "image/jpeg",
} as any);

const res = await fetch(`http://${SERVER_IP}:8000/analyze`, {
  method: "POST",
  body: form,          // Do NOT set Content-Type manually; fetch adds the boundary
});
const data = await res.json();
if (!res.ok) {
  throw new Error(`${data.error}: ${data.message}`);
}
// Display annotated image in <Image source={{ uri: imageUri }} />:
const imageUri = `data:${data.annotated_image_media_type};base64,${data.annotated_image}`;
```

### Archived v1 `/analyze` response (base64 shortened)
The JSON snippet below was produced by the former 17-class model and illustrates field shapes only. The linked [current saved response](docs/example_analyze_response.json) was regenerated from the active 43-class model; its base64 image is omitted. The [old response](docs/example_analyze_response_17class_old.json) is archived.
Full real example: [docs/example_analyze_response.json](docs/example_analyze_response.json). OpenAPI schema: [docs/openapi.json](docs/openapi.json).
```json
{
  "image_width": 3794,
  "image_height": 994,
  "summary": {
    "total_facings": 7,
    "unique_skus_detected": 2,
    "confidence_threshold_used": 0.35
  },
  "sku_counts": [
    {"sku_key": "nestle_honey_stars", "product_name": "Honey Stars", "brand": "Nestle", "count": 5, "avg_confidence": 0.7445},
    {"sku_key": "nestle_trix", "product_name": "Trix", "brand": "Nestle", "count": 2, "avg_confidence": 0.6996}
  ],
  "brand_distribution": [
    {"brand": "Nestle", "facing_count": 7, "sos_percentage": 100.0}
  ],
  "detections": [
    {
      "bbox": {"x1": 536.7, "y1": 116.65, "x2": 1077.21, "y2": 838.34},
      "bbox_norm": {"x1": 0.14146, "y1": 0.117354, "x2": 0.283925, "y2": 0.8434},
      "class_id": 3, "class_name": "nestle_trix", "sku_key": "nestle_trix",
      "brand": "Nestle", "product_name": "Trix", "confidence": 0.6427, "counted": true
    }
  ],
  "annotated_image": "/9j/4AAQSkZJRg...(base64, no 'data:' prefix)...",
  "annotated_image_media_type": "image/jpeg",
  "model": {
    "model_variant": "yolo11s", "weights_file": "best.pt", "ultralytics_version": "8.4.230",
    "imgsz": 640, "conf": 0.35, "iou": 0.45, "agnostic_nms": true, "num_classes": 17
  },
  "analytics_source": "bryan",
  "processing_time_ms": 258
}
```

### Analytics stand-in rules
- **Facing count:** 1 facing = 1 counted detection.
- **SOS formula (facing-based):** `sos_percentage = brand_facings / total_facings * 100`, rounded to 2 decimals. Values are not forced to sum to 100.00 (rounding may give 99.99 or 100.01).
- **`include_other_cereal`** (default `true`): when `false`, `other_cereal` detections are excluded from facings and SOS, but still appear in `detections` with `"counted": false`.
- **Empty shelf:** `total_facings: 0`, empty lists, no crash.
- **Box coordinates:** `bbox` is an object `{x1, y1, x2, y2}` in pixels of the EXIF-corrected image; `bbox_norm` is the same box normalized to `0..1`. The annotated JPEG is shrunk to at most 1600 px on its longest side (coordinates are never scaled).

---

## 6. Error Codes

Every error returns the same JSON shape: `{"error": "<code>", "message": "<simple text>"}`.

| HTTP | `error` code | When |
|---|---|---|
| 400 | `empty_file` | Uploaded file has 0 bytes |
| 400 | `invalid_image` | Not a real image, or corrupt (even if named `.jpg`) |
| 400 | `image_too_small` | Smaller than `min_image_width` × `min_image_height` |
| 413 | `file_too_large` | Larger than `max_upload_mb` (checked early via `Content-Length` AND while reading chunks) |
| 415 | `unsupported_media_type` | Not JPEG/PNG (declared content type or real file format) |
| 422 | `invalid_request` | Missing `file`, or `conf`/`iou` outside 0–1 |
| 404 / 405 | `http_404` / `http_405` | Unknown path / wrong HTTP method |
| 500 | `inference_failed` | YOLO inference failed |
| 500 | `analytics_failure` | Analytics engine raised an error (`/analyze`) |
| 500 | `internal_error` | Unexpected server error (traceback goes to server logs only) |
| 503 | `model_not_loaded` | `models/best.pt` missing or failed to load |

---

## 7. Settings (`SHELFAI_` Environment Variables or `.env`)

Copy `.env.example` to `.env` to override any setting. Values you set explicitly for `conf`, `iou`, `imgsz`, or `agnostic_nms` override `models/model_settings.json`.

| Variable | Default | Meaning |
|---|---|---|
| `SHELFAI_CONF` | model setting `0.50` | Default confidence threshold unless overridden |
| `SHELFAI_IOU` | `0.45` | Default NMS IoU threshold |
| `SHELFAI_IMGSZ` | model setting `800` | YOLO input image size unless overridden |
| `SHELFAI_AGNOSTIC_NMS` | `true` | One box per object even if classes overlap |
| `SHELFAI_DEVICE` | `cpu` | Inference device |
| `SHELFAI_MAX_UPLOAD_MB` | `10` | Max upload size (MB) |
| `SHELFAI_UPLOAD_OVERHEAD_MARGIN_KB` | `64` | Multipart header margin for the early `Content-Length` check |
| `SHELFAI_ALLOWED_CONTENT_TYPES` | `["image/jpeg","image/png"]` | Allowed upload MIME types |
| `SHELFAI_MIN_IMAGE_WIDTH` / `_HEIGHT` | `32` / `32` | Minimum accepted image size (px) |
| `SHELFAI_INCLUDE_OTHER_CEREAL` | `true` | Include `other_cereal` in facings & SOS (`/analyze`) |
| `SHELFAI_WARMUP_ON_STARTUP` | `true` | Run one blank prediction at startup so the first real request is fast |
| `SHELFAI_ANALYTICS_ENGINE` | `bryan` | Which analytics engine `/analyze` uses |
| `SHELFAI_CORS_ALLOW_ORIGINS` | `["*"]` | Allowed CORS origins (**`*` is for local development only — restrict for production**) |
| `SHELFAI_WEIGHTS_PATH` / `_SKU_CATALOG_PATH` / `_MODEL_SETTINGS_PATH` | files in `models/` | Paths to model files (relative to project root) |

---

## 8. Running Tests

```powershell
.\.venv\Scripts\Activate.ps1
python -m pytest
```
Tests load the real `models/best.pt` and use two sample photos in `tests/assets/` (never reading from Keanu's folder).

---

## 9. Swapping the Model or Analytics Engine

- **New model from Keanu:** Replace `models/best.pt` (and `models/sku_catalog.json` / `models/model_settings.json` if classes or thresholds changed), then restart the server and check `GET /health` and `GET /classes`. No code change is needed.
- **Analytics engine:** Bryan's engine is the default. Set `SHELFAI_ANALYTICS_ENGINE=temporary_standin` only when a fallback is needed. The integration code is in `app/services/analytics_interface.py`.
- **Team handover notes:** See [docs/HANDOVER.md](docs/HANDOVER.md).

---

## 10. Known Limitations

- **Experimental model:** The 43-class rebuild has limited independent evidence, unresolved identities, and 8 catalog identities without training support. Review its output before using SKU or SOS numbers for decisions.
- **Historical documentation:** The older v1 handoff diagnostics and API examples show a different model and stand-in analytics; check `/health` and the live `/openapi.json` for the active configuration.
- **Image formats:** JPEG and PNG only (no HEIC).

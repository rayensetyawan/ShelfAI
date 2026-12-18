# ShelfAI — Team Task Distribution & System Architecture Analysis

> **Scope and current status, 2026-12-17:** This document records the original team assignments and target architecture. The runnable implementation uses an experimental 43-class YOLO model, FastAPI backend, Bryan analytics, and a responsive browser UI served by the backend. Its model keys use short canonical names such as `milo` rather than the brand-prefixed naming recommended below. A React Native/Expo app, an untouched independent accuracy test, and release-level model reliability are not yet demonstrated. See the [root README](../README.md), [model evaluation](../01_Keanu_AI_Dataset_Training/evaluation/full_review/RESULTS.md), and [current QA status](../04_Oliver_Testing_Validation/validation_report/CURRENT_VALIDATION_2026-12-17.md). Treat recommendations below as original requirements, not assertions that every deliverable is complete.

**Project:** AI-Based Supermarket Cereal Shelf Auditing System  
**Development Approach:** Sequential Development, Module Ownership, and Integration

---

## 1. Whole-Project Overview & Architecture

ShelfAI is an end-to-end computer vision and retail analytics pipeline. A user captures or selects a supermarket cereal shelf image on a mobile app, sends it to a FastAPI backend running a trained YOLO object detector, transforms the raw detections into SKU facing counts and brand Share of Shelf (SOS) metrics, and visualizes both the annotated shelf image and the audit report back on the mobile screen.

### End-to-End Data Flow

```text
[Member 5: Mobile App (React Native / Expo)]
   │  Captures/uploads shelf image (JPEG/PNG)
   ▼
[Member 2: Backend API (FastAPI)]
   │  Validates image ──► Runs YOLO inference (Member 1: best.pt)
   │  Generates annotated image + raw detections (bbox, class_id, confidence)
   ▼
[Member 3: Analytics Engine]
   │  Confidence filtering ──► SKU mapping ──► Facing counts ──► Brand SOS %
   │  Produces structured Audit Report JSON
   ▼
[Member 2: Backend API] ──► Returns JSON + annotated image to Mobile App
   ▲
[Member 4: QA & Validation] tests every stage against ground truth
```

### Sequential Dependency & Parallelization Strategy

Although the project follows **sequential module ownership** (`1 → 2 → 3 → 4 → 5`), waiting strictly for Member 1 to finish all training before Member 2, 3, or 5 starts creates a bottleneck. To prevent delays:

1. **Day 1 Contract Lock (All Members):** Agree on the **SKU class list** (`class_id` & canonical names) and the **JSON API schema** before coding.
2. **Early Baseline Handoff (Member 1 → Member 2):** Member 1 can provide a baseline pretrained or early-epoch `.pt` model early so Member 2 can wire the real Ultralytics inference pipeline, and later swap in the final `best.pt` without code changes.
3. **Module Staging vs. Integration:**
   - `01_Keanu_AI_Dataset_Training/` → `05_Joshua_Mobile_Application/` are individual module workspaces.
   - `06_Final_Integrated_Project/` (`ai-engine/`, `backend/`, `analytics/`, `mobile/`) holds the verified, integrated system.

---

## 2. Critical Cross-Team Design Decisions (Resolve Early)

| Decision Area | Question to Align On | Recommended Standard |
|---|---|---|
| **SKU Class Naming** | How should YOLO class names map to Bryan's SKU database? | Use lowercase `snake_case` keys (`<brand>_<product>_<variant>`, e.g., `kelloggs_corn_flakes`, `nestle_koko_krunch`). |
| **Share of Shelf (SOS) Formula** | Is SOS based on **facing count** or **bounding-box area/width**? | **Facing-based SOS** (`brand_facings / total_detected_facings * 100`) aligns directly with Task 3 & Task 5 ("total facings, SKU counts, brand distribution, and SOS percentages"). Document if linear width is also tracked. |
| **Non-Catalog / Unknown Cereals** | What happens if a shelf has cereal brands outside the trained SKU list? | Either include an `other_cereal` class during annotation or scope test shelves strictly to target SKUs—otherwise precision/SOS will drift. |
| **Annotation Depth Rule** | Do back-row boxes behind gaps count as facings? | Annotate **front-facing visible products** consistently across Keanu's dataset and Oliver's ground truth. |
| **Annotated Image Delivery** | Does the backend return a URL/file path, base64 image, or raw bboxes for the app to draw? | Best practice: return **structured bounding boxes** (so Joshua can render crisp interactive overlays) **and** an annotated image URL/base64 from Ryan's backend. |
| **Confidence & IoU Thresholds** | Who sets the default `conf` and `iou` thresholds? | Keanu recommends optimal thresholds from the validation F1-confidence curve; Ryan/Bryan make them configurable via config/query params. |

---

## 3. Shared Data Contracts (Module Boundaries)

### Contract A: Member 1 → Member 2 (`ai-engine` Handoff)
- `best.pt`: Trained Ultralytics YOLO weights.
- `classes.yaml` / `data.yaml`: Exact mapping of `class_id` → canonical SKU class key.
- `model_config.json`: Model architecture (e.g., `yolo11s` / `yolov8s`), `imgsz`, recommended `conf` & `iou`, and `ultralytics` package version.

### Contract B: Member 2 → Member 3 (Raw Detections)
Each detection passed from inference to analytics should include:
- `class_id` (int)
- `class_name` (str — canonical SKU key from `best.pt`)
- `confidence` (float, `0.0–1.0`)
- `bbox` (`[x1, y1, x2, y2]` in pixel coordinates, plus image `width` and `height`)

### Contract C: Member 3 → Member 2 → Member 5 (Audit Response)
Structured JSON response should include:
- `summary`: `total_facings`, `unique_skus_detected`, `confidence_threshold_used`
- `sku_counts`: list of `{ sku_key, product_name, brand, count, avg_confidence }`
- `brand_distribution`: list of `{ brand, facing_count, sos_percentage }`
- `detections`: normalized bounding boxes with SKU/brand labels for visualization
- `annotated_image`: URL or base64-encoded image generated by the backend

---

## 4. Team Task Distribution

### Member 1 — Keanu
#### AI Dataset Development & YOLO Model Training

**Main Responsibility:** Develop the actual AI detection engine that recognizes cereal products from supermarket shelf images.

**Tasks:**
1. Research and select a suitable YOLO model for cereal product detection.
2. Collect and organize cereal shelf images for the dataset.
3. Define the SKU classes, including product brands, flavours, and packaging variations.
4. Annotate the dataset with bounding boxes and corresponding SKU labels.
5. Split the dataset into training, validation, and testing sets.
6. Configure and train the YOLO model using the prepared dataset.
7. Evaluate model performance using Precision, Recall, mAP50, and mAP50-95.
8. Export the trained model weights (`best.pt`) and provide the required class mapping and training configuration.

**Expected Deliverables:**
- Organized and annotated dataset.
- Dataset configuration file.
- YOLO training source code.
- Trained model weights (`best.pt`).
- Model evaluation results.
- Documentation explaining the training process.

**Completion Criteria:** The trained model must be capable of detecting cereal products in actual shelf images and returning bounding boxes, predicted classes, and confidence scores.

---

### Member 2 — Ryan
#### Backend Development & AI Model Integration

**Main Responsibility:** Build the backend infrastructure and integrate the trained YOLO model into the application.

**Tasks:**
1. Develop the backend using Python and FastAPI.
2. Design and implement REST API endpoints for image analysis.
3. Implement image upload handling and validation.
4. Integrate the trained YOLO model provided by Member 1.
5. Implement the inference pipeline to process uploaded images.
6. Generate annotated images containing actual detection bounding boxes.
7. Return structured detection results through the API.
8. Implement error handling, configuration management, and backend documentation.

**Expected Deliverables:**
- Complete FastAPI backend source code.
- Functional image analysis endpoints.
- Integrated YOLO inference module.
- Annotated image generation.
- API response schema and documentation.

**Completion Criteria:** The backend must accept an actual shelf image, run YOLO inference, and return real detection results instead of simulated data.

---

### Member 3 — Bryan
#### SKU Processing, Facing Count & Share of Shelf Engine

**Main Responsibility:** Develop the analytical processing engine that converts AI detection results into meaningful shelf audit information.

**Tasks:**
1. Develop the SKU mapping system to associate model predictions with product names and brands.
2. Process and normalize detection results received from the AI inference module.
3. Implement facing-count calculations based on detected cereal products.
4. Group detected products according to their respective brands.
5. Calculate each brand's Share of Shelf (SOS).
6. Implement confidence filtering and configurable detection thresholds.
7. Design the structured audit report response.
8. Ensure the calculations handle empty detections and invalid inputs correctly.

**Expected Deliverables:**
- SKU mapping module.
- Detection post-processing source code.
- Brand aggregation and facing-count logic.
- SOS calculation module.
- Structured audit report schema.
- Unit tests for analytical calculations.

**Completion Criteria:** Given actual AI detections, the system must correctly calculate total facings, SKU counts, brand distribution, and SOS percentages.

---

### Member 4 — Oliver
#### System Testing, Validation & Quality Assurance

**Main Responsibility:** Ensure that the AI, backend, and analytical components work correctly and produce reliable results.

**Tasks:**
1. Develop automated tests for backend endpoints and analytical modules.
2. Test the complete image-to-detection-to-SOS processing pipeline.
3. Compare AI detection results against manually annotated ground-truth images.
4. Evaluate detection accuracy and identify false positives and false negatives.
5. Validate facing counts and SOS calculations against manual calculations.
6. Test different image conditions, including lighting variations, product occlusion, and image quality.
7. Identify and document bugs, edge cases, and performance issues.
8. Coordinate fixes with the relevant module owners and perform regression testing.

**Expected Deliverables:**
- Automated test suite.
- Integration test results.
- Detection validation results.
- Manual-versus-AI comparison report.
- Bug and issue documentation.
- Final system testing report.

**Completion Criteria:** The complete backend and AI processing pipeline must pass the defined tests, produce logically correct results, and have documented validation evidence.

---

### Member 5 — Joshua
#### Mobile Application Development & Final System Integration

**Main Responsibility:** Develop the user-facing mobile application and connect it to the completed backend system.

**Tasks:**
1. Develop the mobile application using React Native, Expo, and TypeScript.
2. Design a clean and simple user interface for ShelfAI.
3. Implement camera functionality to capture supermarket shelf images.
4. Implement gallery functionality to select existing images.
5. Connect the mobile application to the FastAPI backend.
6. Display the uploaded shelf image and actual AI-generated bounding boxes.
7. Display total facings, detected SKUs, brand distribution, and SOS percentages.
8. Implement loading states, error messages, and analysis result handling.
9. Integrate and test the complete mobile-to-backend workflow.
10. Prepare the final application for demonstration.

**Expected Deliverables:**
- Complete React Native mobile application source code.
- Camera and gallery functionality.
- Backend API integration.
- Detection visualization and analysis dashboard.
- Functional end-to-end mobile application.

**Completion Criteria:** Users must be able to capture or upload a real cereal shelf image, submit it for analysis, and view the actual AI detection and SOS results in the mobile application.

---

## 5. Shared Team Responsibilities

1. Writing clean, maintainable, and documented source code.
2. Using Git and GitHub for version control.
3. Documenting setup instructions and dependencies.
4. Communicating API contracts and module requirements before integration.
5. Fixing issues related to their respective modules.
6. Supporting final integration and project demonstration.

**Final Deliverable:** A fully functional ShelfAI mobile application with a trained YOLO model, real-time image processing through the backend, SKU identification, facing-count analysis, and brand Share of Shelf reporting.

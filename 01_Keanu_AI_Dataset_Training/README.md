# 01_Keanu_AI_Dataset_Training

AI dataset development, YOLO training, evaluation, and model export for **ShelfAI**.

## Folder Structure

```text
01_Keanu_AI_Dataset_Training/
├── dataset/
│   ├── images/          # Source shelf photos
│   ├── raw_heic/        # Original HEIC captures
│   └── annotations/     # Reviewed box annotations, catalog.json, images.csv, provenance.json
├── training/
│   ├── yolo11s.pt       # Generic COCO YOLO11s initialization weights
│   ├── rebuild.py       # Prepare grouped split, train trials, select checkpoint, evaluate
│   ├── validate_annotations.py
│   ├── check_rebuild.py
│   ├── report_rebuild.py
│   ├── summarize_support.py
│   ├── predict_rebuild.py
│   └── full_rebuild/    # Prepared dataset, run results, selection.json, evaluation.json
├── evaluation/
│   ├── annotation_previews/  # Box annotation previews
│   └── full_review/          # RESULTS.md, review.html, class_support.csv, training_curves.png, predictions/
├── models/
│   ├── best.pt          # Selected YOLO11s weights (seed2026_800 / best, 43 classes)
│   ├── classes.yaml     # Ordered YOLO class mapping (0..42)
│   ├── sku_catalog.json # Matching 43-class SKU & brand catalog
│   └── model_config.json# Inference config (imgsz=800, conf=0.5, iou=0.45, agnostic_nms=true)
├── requirements.txt
└── README.md
```

## Current Model Summary

- **Selected checkpoint:** `seed2026_800 / best` (`imgsz=800`, `conf=0.5`, `iou=0.45`, `agnostic_nms=true`)
- **Dataset:** 61 reviewed source photos (`33` train / `25` val / `3` test), `906` training crops, `43` supported SKU classes (`8` catalog SKUs without training support remain excluded from the model).
- **Status:** Experimental (`experimental_not_approved`, `reliability_certified: false`). The user confirmed the `heagan_*` and `richie_*` series are original store photos; the `Rak` image has not had its provenance verified. Related shelf views do not establish independent generalization.
- **New-photo intake:** Eight original photos from 2026-12-17 sit outside the frozen 61-photo manifest. The user accepted 86 selected crop labels from six photos. Full-scene annotations and an untouched test family are still pending; the isolated crop fine-tune was rejected because validation identity and SOS metrics worsened. See [intake](evaluation/full_review/NEW_PHOTO_INTAKE.md) and [trial comparison](evaluation/full_review/IMPROVEMENT_TRIALS_2026-12-17.md).

## Commands (repository root)

```powershell
# Verify dataset split, class mapping, and matching semantics
& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/check_rebuild.py

# Regenerate evaluation report, review.html, class support, and training curves
& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/report_rebuild.py
& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/summarize_support.py

# Run inference on a single image
& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/predict_rebuild.py path\to\shelf.jpg
```

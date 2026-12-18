"""Compare inference settings on the frozen validation family only.

No new labels, classes, or training images are introduced. Historical test
photos are deliberately excluded from this search.
"""

import csv
import hashlib
import json
from pathlib import Path

from ultralytics import YOLO

from rebuild import OUT, ROOT, dump, read, score, signature, upright


EXPERIMENT = OUT / "inference_sweep"
CONFIGS = (
    (960, False),
    (960, True),
    (1280, False),
)
THRESHOLDS = tuple(i / 100 for i in range(10, 71, 5))


def main() -> None:
    manifest = read(OUT / "manifest.json")
    assert manifest["annotation_signature"] == signature(), "Frozen annotations changed"
    rows = [r for r in csv.DictReader((OUT / "images.csv").open(encoding="utf-8")) if r["split"] == "val"]
    for row in rows:
        name = row["image"]
        annotation = read(OUT / "annotations" / f"{Path(name).stem}.json")
        actual_hash = hashlib.sha256((ROOT / "dataset" / "images" / name).read_bytes()).hexdigest()
        assert annotation["source_sha256"] == actual_hash, f"Validation photo changed: {name}"

    selected = read(OUT / "selection.json")["selected"]
    model = YOLO(selected["path"])
    model_catalog = read(OUT / "catalog.json")["classes"]
    source_catalog = read(OUT / "source_catalog.json")["classes"]
    supported = {c["source_catalog_id"] for c in model_catalog}
    results = []

    for image_size, augment in CONFIGS:
        predictions = {}
        for row in rows:
            name = row["image"]
            result = model.predict(
                upright(name), imgsz=image_size, conf=0.05, iou=0.45,
                agnostic_nms=True, augment=augment, device=0, verbose=False,
                max_det=150,
            )[0]
            predictions[name] = [
                {"class_id": model_catalog[int(class_id)]["source_catalog_id"],
                 "confidence": float(confidence), "xyxy": box}
                for box, class_id, confidence in zip(
                    result.boxes.xyxy.cpu().tolist(),
                    result.boxes.cls.cpu().tolist(),
                    result.boxes.conf.cpu().tolist(),
                )
            ]
        key = f"{image_size}_{'tta' if augment else 'plain'}"
        dump(EXPERIMENT / f"validation_predictions_{key}.json", predictions)
        for threshold in THRESHOLDS:
            summary = score(predictions, rows, threshold, source_catalog, supported)["summary"]
            results.append({"image_size": image_size, "augment": augment,
                            "confidence": threshold, "summary": summary})
        print("Completed", key, flush=True)

    baseline = read(OUT / "evaluation.json")["reports"]["val"]["summary"]
    eligible = [r for r in results if r["summary"]["count_absolute_error_fraction"] <= 0.10]
    best = max(eligible or results, key=lambda r: (
        r["summary"]["supported_identity_f1"],
        -r["summary"]["count_absolute_error_fraction"],
    ))
    dump(EXPERIMENT / "results.json", {
        "scope": "frozen_validation_only",
        "selection_rule": "highest supported identity F1 subject to count error <= 10% on validation",
        "baseline": baseline,
        "selected": best,
        "candidates": results,
    })
    print(json.dumps({"baseline": baseline, "selected": best}, indent=2), flush=True)


if __name__ == "__main__":
    main()

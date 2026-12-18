"""Compare an isolated trial with the active model on the frozen validation family."""

import argparse
import csv
import hashlib
import json
from pathlib import Path

from ultralytics import YOLO

from rebuild import OUT, ROOT, dump, read, score, signature, upright


THRESHOLDS = tuple(i / 100 for i in range(10, 71, 5))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--run-dir", type=Path, default=OUT / "runs" / "finetune_low_lr_800")
    args = parser.parse_args()
    experiment = args.run_dir.resolve()
    assert read(OUT / "manifest.json")["annotation_signature"] == signature()
    rows = [r for r in csv.DictReader((OUT / "images.csv").open(encoding="utf-8")) if r["split"] == "val"]
    for row in rows:
        name = row["image"]
        expected = read(OUT / "annotations" / f"{Path(name).stem}.json")["source_sha256"]
        assert hashlib.sha256((ROOT / "dataset" / "images" / name).read_bytes()).hexdigest() == expected
    catalog = read(OUT / "source_catalog.json")["classes"]
    model_catalog = read(OUT / "catalog.json")["classes"]
    supported = {c["source_catalog_id"] for c in model_catalog}
    model = YOLO(str(experiment / "weights" / "best.pt"))
    assert model.names == {c["id"]: c["sku_key"] for c in model_catalog}
    predictions = {}
    for row in rows:
        name = row["image"]
        result = model.predict(upright(name), imgsz=800, conf=0.05, iou=0.45,
                               agnostic_nms=True, device=0, verbose=False,
                               max_det=150)[0]
        predictions[name] = [
            {"class_id": model_catalog[int(class_id)]["source_catalog_id"],
             "confidence": float(confidence), "xyxy": box}
            for box, class_id, confidence in zip(
                result.boxes.xyxy.cpu().tolist(),
                result.boxes.cls.cpu().tolist(),
                result.boxes.conf.cpu().tolist(),
            )
        ]
    dump(experiment / "validation_predictions.json", predictions)
    baseline_predictions = read(OUT / "validation_predictions_seed2026_800_best.json")
    candidates = []
    for name, pred in (("active", baseline_predictions), ("candidate", predictions)):
        for threshold in THRESHOLDS:
            candidates.append({"model": name, "confidence": threshold,
                               "summary": score(pred, rows, threshold, catalog, supported)["summary"]})
    eligible = [c for c in candidates if c["summary"]["count_absolute_error_fraction"] <= 0.10]
    best_by_model = {
        name: max((c for c in eligible if c["model"] == name),
                  key=lambda c: c["summary"]["supported_identity_f1"])
        for name in ("active", "candidate")
    }
    dump(experiment / "validation_comparison.json", {
        "scope": "frozen_validation_only",
        "selection_rule": "highest supported identity F1 subject to count error <= 10%",
        "best_by_model": best_by_model,
        "candidates": candidates,
    })
    print(json.dumps(best_by_model, indent=2))


if __name__ == "__main__":
    main()

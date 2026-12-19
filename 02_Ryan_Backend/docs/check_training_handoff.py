"""HISTORICAL / ARCHIVED: kept as a record of the first training handoff. Not part of the current checks.

It compared the backend with reviewed labels in 01_Keanu_AI_Dataset_Training/training/label_rebuild.
That folder is no longer in the repository, so the script now prints a note and stops.
For current checks, run the tests in 02_Ryan_Backend/tests.
"""

import base64
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
TRAINING = BACKEND.parent / "01_Keanu_AI_Dataset_Training"
REVIEWED = TRAINING / "training" / "label_rebuild" / "reviewed_labels"
IMAGES = ["heagan_002.png", "richie_020.png"]

# Checked before the imports below, so the note appears without loading the model.
if __name__ == "__main__" and not REVIEWED.is_dir():
    print("Skipped: this archived check needs reviewed labels that are no longer in the repository.")
    print(f"Missing folder: {REVIEWED}")
    print("For current checks, run the tests in 02_Ryan_Backend/tests.")
    sys.exit(0)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    intersection = max(0, x2 - x1) * max(0, y2 - y1)
    area_a = (a[2] - a[0]) * (a[3] - a[1])
    area_b = (b[2] - b[0]) * (b[3] - b[1])
    return intersection / (area_a + area_b - intersection) if intersection else 0.0


def ground_truth(name: str, width: int, height: int) -> list[tuple[int, tuple[float, ...]]]:
    lines = (REVIEWED / (Path(name).stem + ".txt")).read_text(encoding="utf-8").splitlines()
    boxes = []
    for line in lines:
        cid, xc, yc, bw, bh = map(float, line.split())
        boxes.append((int(cid), ((xc - bw / 2) * width, (yc - bh / 2) * height,
                                 (xc + bw / 2) * width, (yc + bh / 2) * height)))
    return boxes


def main() -> None:
    with TestClient(app, raise_server_exceptions=False) as client:
        health = client.get("/health")
        assert health.status_code == 200, health.text
        h = health.json()
        assert h["model_loaded"], h
        classes = client.get("/classes")
        assert classes.status_code == 200, classes.text
        result = {"health": {"model_loaded": h["model_loaded"],
                              "model_class_count": h["model_class_count"],
                              "catalog_class_count": h["catalog_class_count"],
                              "class_check_ok": h["class_check_ok"],
                              "warnings": h["warnings"]}, "images": []}
        for name in IMAGES:
            photo = TRAINING / "dataset" / "images" / name
            response = client.post("/analyze", files={"file": (name, photo.read_bytes(), "image/png")})
            assert response.status_code == 200, response.text[:1000]
            body = response.json()
            annotated_dir = BACKEND / "docs" / "training_handoff_images"
            annotated_dir.mkdir(exist_ok=True)
            annotated_path = annotated_dir / f"{Path(name).stem}_backend_detection.jpg"
            annotated_path.write_bytes(base64.b64decode(body["annotated_image"]))
            width, height = body["image_width"], body["image_height"]
            truth = ground_truth(name, width, height)
            predicted = [(d["class_id"], (d["bbox"]["x1"], d["bbox"]["y1"],
                                         d["bbox"]["x2"], d["bbox"]["y2"]))
                         for d in body["detections"]]
            def match(require_class: bool) -> tuple[set[int], set[int]]:
                pairs = sorted(((iou(gt_box, pred_box), gi, pi)
                                for gi, (gt_cls, gt_box) in enumerate(truth)
                                for pi, (pred_cls, pred_box) in enumerate(predicted)
                                if not require_class or gt_cls == pred_cls), reverse=True)
                used_gt, used_pred = set(), set()
                for overlap, gi, pi in pairs:
                    if overlap < 0.5:
                        break
                    if gi not in used_gt and pi not in used_pred:
                        used_gt.add(gi)
                        used_pred.add(pi)
                return used_gt, used_pred

            used_gt, used_pred = match(require_class=True)
            box_gt, _ = match(require_class=False)
            result["images"].append({"image": name, "ground_truth_boxes": len(truth),
                                      "annotated_image": str(annotated_path.relative_to(BACKEND)),
                                      "api_detections": len(predicted),
                                      "box_matches_iou_0_5_any_class": len(box_gt),
                                      "correct_class_and_box_iou_0_5": len(used_gt),
                                      "missed_or_wrong_sku": len(truth) - len(used_gt),
                                      "unmatched_detections": len(predicted) - len(used_pred),
                                      "analytics_source": body["analytics_source"],
                                      "facings": body["summary"]["total_facings"]})
    output = BACKEND / "docs" / "training_handoff_result.json"
    output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()

"""Score a checkpoint on a provisional photo; related session crops may be in training."""

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps
from ultralytics import YOLO

from rebuild import OUT, ROOT, dump, match, read


DIAGNOSTIC = ROOT / "evaluation" / "new_photo_diagnostic"
LABELS = DIAGNOSTIC / "12_30_24_2.json"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--weights", type=Path, default=ROOT / "models" / "best.pt")
    parser.add_argument("--name", default="active_baseline")
    parser.add_argument("--confidence", type=float, default=0.5)
    args = parser.parse_args()

    annotation = read(LABELS)
    photo = ROOT / "dataset" / "images" / annotation["image"]
    assert hashlib.sha256(photo.read_bytes()).hexdigest() == annotation["source_sha256"]
    source_catalog = read(OUT / "source_catalog.json")["classes"]
    model_catalog = read(OUT / "catalog.json")["classes"]
    for box in annotation["boxes"]:
        assert source_catalog[box["class_id"]]["sku_key"] == box["sku_key"]

    with Image.open(photo) as raw:
        image = ImageOps.exif_transpose(raw).convert("RGB")
    model = YOLO(str(args.weights))
    assert model.names == {c["id"]: c["sku_key"] for c in model_catalog}
    result = model.predict(image, imgsz=800, conf=args.confidence, iou=0.45,
                           agnostic_nms=True, device="cpu", verbose=False,
                           max_det=150)[0]
    predictions = [
        {"class_id": model_catalog[int(class_id)]["source_catalog_id"],
         "confidence": float(confidence), "xyxy": box}
        for box, class_id, confidence in zip(
            result.boxes.xyxy.cpu().tolist(),
            result.boxes.cls.cpu().tolist(),
            result.boxes.conf.cpu().tolist(),
        )
    ]
    truth = annotation["boxes"]
    identities = match(predictions, truth, True)
    localized = match(predictions, truth, False)
    truth_brands = Counter(source_catalog[b["class_id"]]["brand"] for b in truth)
    predicted_brands = Counter(source_catalog[b["class_id"]]["brand"] for b in predictions)
    brand_error = {
        brand: round(100 * (predicted_brands[brand] / max(1, len(predictions))
                             - truth_brands[brand] / len(truth)), 2)
        for brand in sorted(truth_brands.keys() | predicted_brands.keys())
    }
    summary = {
        "review_status": annotation["review_status"],
        "weights": str(args.weights),
        "confidence": args.confidence,
        "truth_count": len(truth),
        "predicted_count": len(predictions),
        "correct_identities": len(identities),
        "localized_fronts": len(localized),
        "absolute_count_error": abs(len(predictions) - len(truth)),
        "brand_sos_error_points": brand_error,
        "predictions": [
            {**p, "sku_key": source_catalog[p["class_id"]]["sku_key"]}
            for p in predictions
        ],
    }
    dump(DIAGNOSTIC / f"{args.name}.json", summary)

    preview = image.copy()
    draw = ImageDraw.Draw(preview)
    for box in truth:
        xyxy = box["xyxy"]
        draw.rectangle(xyxy, outline="lime", width=12)
        draw.text((xyxy[0] + 8, xyxy[1] + 8), box["sku_key"], fill="lime",
                  stroke_width=2, stroke_fill="black")
    preview.thumbnail((1600, 1600))
    preview.save(DIAGNOSTIC / "provisional_truth_preview.jpg", quality=90)
    print(json.dumps({k: v for k, v in summary.items() if k != "predictions"}, indent=2))


if __name__ == "__main__":
    main()

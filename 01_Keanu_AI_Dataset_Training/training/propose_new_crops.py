"""Generate reviewable box proposals for new photos; never train from these alone."""

import csv
import hashlib
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps
from ultralytics import YOLO

from rebuild import OUT, ROOT, dump, read


DEST = ROOT / "evaluation" / "new_photo_diagnostic" / "proposals"


def main() -> None:
    rows = list(csv.DictReader((DEST.parent / "intake.csv").open(encoding="utf-8")))
    catalog = read(OUT / "catalog.json")["classes"]
    model = YOLO(str(ROOT / "models" / "best.pt"))
    assert model.names == {c["id"]: c["sku_key"] for c in catalog}
    for index, row in enumerate(rows):
        photo = ROOT / "dataset" / "images" / row["image"]
        assert hashlib.sha256(photo.read_bytes()).hexdigest() == row["sha256"]
        with Image.open(photo) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
        result = model.predict(image, imgsz=800, conf=0.10, iou=0.45,
                               agnostic_nms=True, device=0, verbose=False,
                               max_det=150)[0]
        proposals = [
            {"id": number, "class_id": catalog[int(class_id)]["source_catalog_id"],
             "sku_key": catalog[int(class_id)]["sku_key"],
             "confidence": round(float(confidence), 4),
             "xyxy": [round(v, 1) for v in box], "reviewed": False}
            for number, (box, class_id, confidence) in enumerate(zip(
                result.boxes.xyxy.cpu().tolist(),
                result.boxes.cls.cpu().tolist(),
                result.boxes.conf.cpu().tolist(),
            ), start=1)
        ]
        dump(DEST / f"photo_{index:02d}.json", {
            "image": row["image"], "sha256": row["sha256"],
            "status": "unreviewed_model_proposals_do_not_train",
            "proposals": proposals,
        })
        preview = image.copy()
        preview.thumbnail((1800, 1800))
        sx, sy = preview.width / image.width, preview.height / image.height
        draw = ImageDraw.Draw(preview)
        for box in proposals:
            x1, y1, x2, y2 = box["xyxy"]
            draw.rectangle((x1 * sx, y1 * sy, x2 * sx, y2 * sy), outline="cyan", width=3)
            draw.text((x1 * sx + 3, y1 * sy + 3),
                      f"{box['id']} {box['sku_key']} {box['confidence']:.2f}",
                      fill="cyan", stroke_width=2, stroke_fill="black")
        preview.save(DEST / f"photo_{index:02d}.jpg", quality=90)
        print(f"{index:02d}: {len(proposals)} proposals for {row['image']}", flush=True)


if __name__ == "__main__":
    main()

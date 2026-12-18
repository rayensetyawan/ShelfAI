"""Create an isolated crop-only training trial from visually selected new photos."""

import argparse
import csv
import hashlib
import random
import shutil
from collections import defaultdict
from pathlib import Path

import yaml
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

from rebuild import DATA, OUT, ROOT, dump, label, read


INTAKE = ROOT / "evaluation" / "new_photo_diagnostic"
TRIAL = OUT / "new_crops_v1"


def selected_crops():
    choice = read(INTAKE / "reviewed_crop_selection.json")
    assert choice["review_status"] == "AI_visual_review_provisional"
    rows = list(csv.DictReader((INTAKE / "intake.csv").open(encoding="utf-8")))
    model_catalog = read(OUT / "catalog.json")["classes"]
    source_catalog = read(OUT / "source_catalog.json")["classes"]
    mapping = {c["source_catalog_id"]: c["id"] for c in model_catalog}
    crops = []
    for index_text, picked in choice["photos"].items():
        index = int(index_text)
        assert index not in choice["held_out_photo_indices"]
        row = rows[index]
        assert row["group"] == choice["source_group"]
        photo = ROOT / "dataset" / "images" / row["image"]
        assert hashlib.sha256(photo.read_bytes()).hexdigest() == row["sha256"]
        proposal_file = read(INTAKE / "proposals" / f"photo_{index:02d}.json")
        assert proposal_file["sha256"] == row["sha256"]
        proposals = {p["id"]: p for p in proposal_file["proposals"]}
        assert len(picked["include"]) == len(set(picked["include"]))
        with Image.open(photo) as raw:
            image = ImageOps.exif_transpose(raw).convert("RGB")
        for proposal_id in picked["include"]:
            proposed = proposals[proposal_id]
            source_id = int(picked["override_source_class_id"].get(str(proposal_id), proposed["class_id"]))
            assert source_id in mapping, f"Untrained source class {source_id}"
            x1, y1, x2, y2 = proposed["xyxy"]
            assert 0 <= x1 < x2 <= image.width and 0 <= y1 < y2 <= image.height
            crop = image.crop((int(x1), int(y1), int(x2), int(y2)))
            assert crop.width >= 40 and crop.height >= 40
            crops.append({"image": row["image"], "proposal_id": proposal_id,
                          "source_class_id": source_id, "model_class_id": mapping[source_id],
                          "sku_key": source_catalog[source_id]["sku_key"],
                          "xyxy": proposed["xyxy"], "crop": crop})
    return crops


def review(crops):
    sheet = Image.new("RGB", (1800, ((len(crops) + 8) // 9) * 235), "#e8ebef")
    draw = ImageDraw.Draw(sheet)
    for n, item in enumerate(crops):
        x, y = (n % 9) * 200, (n // 9) * 235
        thumb = item["crop"].copy()
        thumb.thumbnail((185, 195))
        sheet.paste(thumb, (x + (200 - thumb.width) // 2, y + 4))
        draw.text((x + 4, y + 202), f"{Path(item['image']).stem[-8:]} #{item['proposal_id']}", fill="black")
        draw.text((x + 4, y + 217), item["sku_key"][:26], fill="black")
    TRIAL.mkdir(parents=True, exist_ok=True)
    sheet.save(TRIAL / "crop_review.jpg", quality=92)
    dump(TRIAL / "selected_crops.json", [
        {k: v for k, v in item.items() if k != "crop"} for item in crops
    ])
    print(f"Review sheet: {len(crops)} crops in {TRIAL / 'crop_review.jpg'}")


def prepare(crops):
    destination = TRIAL / "data"
    if destination.exists():
        raise RuntimeError(f"Trial data already exists: {destination}")
    shutil.copytree(DATA, destination)
    rng = random.Random(20261217)
    by_class = defaultdict(list)
    for i, item in enumerate(crops):
        by_class[item["model_class_id"]].append(i)
    indices = list(range(len(crops)))
    while len(indices) < 256:
        category = rng.choice(sorted(by_class))
        indices.append(rng.choice(by_class[category]))
    rng.shuffle(indices)
    provenance = []
    for n in range(16):
        size = 768
        canvas = Image.new("RGB", (size, size), tuple(rng.randint(80, 190) for _ in range(3)))
        draw = ImageDraw.Draw(canvas)
        lines = []
        used = []
        for shelf in range(4):
            draw.rectangle((0, shelf * 192 + 180, size, shelf * 192 + 190), fill=(210, 210, 210))
        for slot, crop_id in enumerate(indices[n * 16:(n + 1) * 16]):
            item = crops[crop_id]
            patch = item["crop"].copy()
            patch.thumbnail((rng.randint(115, 177), rng.randint(125, 174)))
            patch = ImageEnhance.Brightness(patch).enhance(rng.uniform(.75, 1.2))
            x = slot % 4 * 192 + (192 - patch.width) // 2 + rng.randint(-5, 5)
            y = slot // 4 * 192 + 179 - patch.height
            canvas.paste(patch, (x, y))
            lines.append(label(item["model_class_id"], [x, y, x + patch.width, y + patch.height], size, size))
            used.append({"image": item["image"], "proposal_id": item["proposal_id"],
                         "model_class_id": item["model_class_id"]})
        name = f"new_store_composite_{n:03d}"
        canvas.save(destination / "train" / "images" / f"{name}.jpg", quality=92)
        (destination / "train" / "labels" / f"{name}.txt").write_text("\n".join(lines), encoding="utf-8")
        provenance.append({"composite": name, "sources": used})
    model_catalog = read(OUT / "catalog.json")["classes"]
    (destination / "data.yaml").write_text(yaml.safe_dump({
        "train": "train/images",
        "val": "val/images", "test": "test/images",
        "names": {c["id"]: c["sku_key"] for c in model_catalog},
    }), encoding="utf-8")
    dump(TRIAL / "augmentation_sources.json", provenance)
    assert len({(p["image"], p["proposal_id"]) for r in provenance for p in r["sources"]}) == len(crops)
    print("Prepared isolated dataset:", destination)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("phase", choices=("review", "prepare"))
    args = parser.parse_args()
    crops = selected_crops()
    if args.phase == "review":
        review(crops)
    else:
        prepare(crops)


if __name__ == "__main__":
    main()

# common.py
# Small helper functions that all the check scripts and tests use.
# You don't run this file yourself. The other files do "import common".

import csv
import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageOps


# ---------------------------------------------------------------
# 1. Where everything is
# ---------------------------------------------------------------
# This file is in 04_Oliver_Testing_Validation/scripts/
OLIVER_FOLDER = Path(__file__).resolve().parent.parent
SHELFAI_FOLDER = OLIVER_FOLDER.parent

LABELLED_PHOTOS = OLIVER_FOLDER / "test_images" / "labelled"     # the 2 photos with hand-drawn boxes
TEAM_PHOTOS = OLIVER_FOLDER / "test_images" / "team_photos"      # normal, occluded, low_light, low_quality
GROUND_TRUTH = OLIVER_FOLDER / "ground_truth"
RESULTS = OLIVER_FOLDER / "test_results"


def find_folder(options):
    # Return the first folder in the list that exists
    for folder in options:
        if folder.exists():
            return folder
    raise FileNotFoundError("Could not find any of these folders: " + str(options))


# Ryan's backend and Bryan's engine. Works with the current layout and with the final one.
BACKEND = find_folder([SHELFAI_FOLDER / "02_Ryan_Backend",
                       SHELFAI_FOLDER / "06_Final_Integrated_Project" / "backend"])
BRYAN = find_folder([SHELFAI_FOLDER / "03_Bryan_Analytics_Engine",
                     SHELFAI_FOLDER / "06_Final_Integrated_Project" / "analytics"])


def setup_backend():
    # Tell Ryan's backend to use Bryan's engine, and let Python find both folders.
    # This must run BEFORE importing anything from Ryan's "app" package.
    os.environ["SHELFAI_ANALYTICS_ENGINE"] = "bryan"
    if str(BACKEND) not in sys.path:
        sys.path.insert(0, str(BACKEND))
    if str(BRYAN) not in sys.path:
        sys.path.append(str(BRYAN))


# ---------------------------------------------------------------
# 2. Products and brands (from sku_catalog.json)
# ---------------------------------------------------------------
def load_catalog():
    # Returns two dictionaries:
    #   names[class_id]   -> product name, e.g. 2 -> "nestle_milo"
    #   brands[name]      -> brand, e.g. "nestle_milo" -> "Nestle"
    catalog_file = BACKEND / "models" / "sku_catalog.json"
    if not catalog_file.exists():
        catalog_file = BRYAN / "sku_mapping" / "sku_catalog.json"
    data = json.loads(catalog_file.read_text(encoding="utf-8"))
    names = {}
    brands = {}
    for name, info in data["skus"].items():
        names[info["class_id"]] = name
        brands[name] = info["brand"]
    return names, brands


NAMES, BRANDS = load_catalog()


def load_legacy_catalog():
    """The hand labels and manual counts were made with the old 18-class IDs."""
    path = BACKEND / "models" / "sku_catalog_18class_old.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    names = {}
    brands = {}
    for key, info in data["skus"].items():
        canonical = key.removeprefix("nestle_").removeprefix("kelloggs_")
        names[info["class_id"]] = canonical
        brands[key] = info["brand"]
        brands.setdefault(canonical, info["brand"])
    return names, brands


LEGACY_NAMES, LEGACY_BRANDS = load_legacy_catalog()


# ---------------------------------------------------------------
# Which photos Keanu used to build the model (from his images.csv)
# ---------------------------------------------------------------
# A photo the model was trained on is not a fair test, because the model may just remember it.
# Keanu's file says for each photo: train, val (used to pick the best model) or test.
KEANU_IMAGES = SHELFAI_FOLDER / "01_Keanu_AI_Dataset_Training" / "training" / "full_rebuild" / "images.csv"


def load_keanu_split():
    split = {}
    if KEANU_IMAGES.exists():
        with open(KEANU_IMAGES, encoding="utf-8") as f:
            for row in csv.DictReader(f):
                split[Path(row["image"]).stem] = row["split"]
    return split


KEANU_SPLIT = load_keanu_split()


def keanu_used(photo_name):
    # "training", "validation", "test" or "not used". Works with or without the file ending.
    # The low_light and low_quality copies have the same name as the normal photo they were made from.
    split = KEANU_SPLIT.get(Path(photo_name).stem)
    return {"train": "training", "val": "validation", "test": "test"}.get(split, "not used")


def brand_of(product_name):
    # Products the catalog doesn't know (for example "cereal_product") get brand "Unknown"
    return BRANDS.get(product_name, LEGACY_BRANDS.get(product_name, "Unknown"))


# ---------------------------------------------------------------
# 3. Photos and the model
# ---------------------------------------------------------------
def list_photos(folder):
    # All .jpg / .jpeg / .png files in a folder, sorted by name
    photos = []
    for file in sorted(Path(folder).iterdir()):
        if file.suffix.lower() in (".jpg", ".jpeg", ".png"):
            photos.append(file)
    return photos


def open_photo(path):
    # Open a photo the same way the backend does: turn it upright (phones store a
    # rotation tag) and use normal RGB colours
    image = Image.open(path)
    image = ImageOps.exif_transpose(image)
    return image.convert("RGB")


def load_model(weights_file=None):
    # Load the YOLO model through Ryan's own code, so the photo is prepared
    # exactly like in the real app. weights_file=None means the backend's models/best.pt
    setup_backend()
    from app.config import Settings
    from app.services.inference import YoloDetector

    if weights_file is None:
        settings = Settings()
    else:
        weights_file = Path(weights_file)
        extra = {}
        # An old model like best_18class_old.pt has its own settings and catalog files next to it
        # (model_settings_18class_old.json, sku_catalog_18class_old.json). Use them, so the old model
        # is tested with its own image size, confidence and product names, not the new model's.
        tag = weights_file.stem[len("best_"):] if weights_file.stem.startswith("best_") else None
        if tag:
            own_settings = weights_file.parent / ("model_settings_" + tag + ".json")
            own_catalog = weights_file.parent / ("sku_catalog_" + tag + ".json")
            if own_settings.exists():
                extra["model_settings_path"] = own_settings
            if own_catalog.exists():
                extra["sku_catalog_path"] = own_catalog
        settings = Settings(weights_path=weights_file, **extra)
    return YoloDetector(settings)


def run_model(model, image, conf=None):
    # Run the model on one photo. Returns a list of boxes like:
    #   {"name": "nestle_milo", "conf": 0.91, "x1": 10, "y1": 20, "x2": 110, "y2": 220}
    result = model.detect(image, conf=conf)
    boxes = []
    for d in result.detections:
        # Normalize archived brand-prefixed model names for comparison with
        # the 18-class hand labels and the active short-key model.
        name = d.class_name.removeprefix("nestle_").removeprefix("kelloggs_")
        boxes.append({"name": name, "conf": d.confidence,
                      "x1": d.bbox.x1, "y1": d.bbox.y1, "x2": d.bbox.x2, "y2": d.bbox.y2})
    return boxes


# ---------------------------------------------------------------
# 4. Hand-drawn boxes and comparing boxes
# ---------------------------------------------------------------
def read_hand_boxes(label_file, width, height):
    # Read a YOLO label file. Each line is: class_id  centre_x  centre_y  box_width  box_height
    # (all numbers between 0 and 1). We turn them into pixel boxes like the model's.
    boxes = []
    for line in Path(label_file).read_text(encoding="utf-8").splitlines():
        parts = line.split()
        if len(parts) < 5:
            continue
        class_id = int(parts[0])
        cx = float(parts[1]) * width
        cy = float(parts[2]) * height
        w = float(parts[3]) * width
        h = float(parts[4]) * height
        boxes.append({"name": LEGACY_NAMES[class_id], "conf": 1.0,
                      "x1": cx - w / 2, "y1": cy - h / 2, "x2": cx + w / 2, "y2": cy + h / 2})
    return boxes


def overlap(a, b):
    # IoU (Intersection over Union): how much two boxes overlap.
    # 1.0 = exactly the same box, 0.0 = not touching at all.
    left = max(a["x1"], b["x1"])
    top = max(a["y1"], b["y1"])
    right = min(a["x2"], b["x2"])
    bottom = min(a["y2"], b["y2"])
    if right <= left or bottom <= top:
        return 0.0
    shared = (right - left) * (bottom - top)
    area_a = (a["x2"] - a["x1"]) * (a["y2"] - a["y1"])
    area_b = (b["x2"] - b["x1"]) * (b["y2"] - b["y1"])
    return shared / (area_a + area_b - shared)


def match(ai_boxes, hand_boxes, same_name_needed):
    # Pair each AI box with a hand-drawn box that overlaps it by at least 50 %.
    # The most confident AI box picks first, and each hand box can only be used once.
    #   same_name_needed=True  -> the product name must also be the same ("correct")
    #   same_name_needed=False -> any name is fine ("found")
    # Returns: pairs [(ai_index, hand_index, overlap)], AI boxes with no pair, hand boxes with no pair
    order = sorted(range(len(ai_boxes)), key=lambda i: ai_boxes[i]["conf"], reverse=True)
    used = []
    pairs = []
    for i in order:
        best_j = None
        best_overlap = 0.5
        for j in range(len(hand_boxes)):
            if j in used:
                continue
            if same_name_needed and ai_boxes[i]["name"] != hand_boxes[j]["name"]:
                continue
            value = overlap(ai_boxes[i], hand_boxes[j])
            if value >= best_overlap:
                best_j = j
                best_overlap = value
        if best_j is not None:
            used.append(best_j)
            pairs.append((i, best_j, best_overlap))

    paired_ai = [p[0] for p in pairs]
    ai_alone = [i for i in range(len(ai_boxes)) if i not in paired_ai]
    hand_alone = [j for j in range(len(hand_boxes)) if j not in used]
    return pairs, ai_alone, hand_alone


# ---------------------------------------------------------------
# 5. Counting and Share of Shelf
# ---------------------------------------------------------------
def count_by_brand(boxes):
    # {"Nestle": 5, "Kellogg's": 2}
    counts = {}
    for box in boxes:
        brand = brand_of(box["name"])
        counts[brand] = counts.get(brand, 0) + 1
    return counts


def share_of_shelf(brand_counts):
    # SOS = brand facings / all facings * 100
    total = sum(brand_counts.values())
    sos = {}
    for brand, count in brand_counts.items():
        sos[brand] = round(count / total * 100, 2) if total > 0 else 0.0
    return sos


def sos_text(sos):
    # {"Nestle": 71.43, "Other": 28.57} -> "Nestle 71.43%, Other 28.57%" (biggest first)
    parts = []
    for brand in sorted(sos, key=lambda b: sos[b], reverse=True):
        parts.append("%s %s%%" % (brand, sos[brand]))
    return ", ".join(parts)


def percent(part, whole):
    # part as a percentage of whole, 1 decimal. Avoids dividing by zero.
    if whole == 0:
        return 0.0
    return round(part / whole * 100, 1)


# ---------------------------------------------------------------
# 6. Saving results
# ---------------------------------------------------------------
def save_csv(path, rows):
    # rows is a list of dictionaries that all have the same keys
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        if not rows:
            return
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def table(rows):
    # Turn a list of dictionaries into a Markdown table (for the .md result files)
    if not rows:
        return "(nothing)\n"
    headers = list(rows[0].keys())
    lines = ["| " + " | ".join(headers) + " |", "|" + "---|" * len(headers)]
    for row in rows:
        lines.append("| " + " | ".join(str(row[h]) for h in headers) + " |")
    return "\n".join(lines) + "\n"

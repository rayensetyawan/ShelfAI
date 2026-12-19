# check_4_team_photos.py
# Runs the AI on all team photo sets: normal, occluded, low_light and low_quality.
#
#   A. What the AI outputs for each set (how many boxes, how many called Honey Stars, ...)
#   B. Low light / low quality vs the SAME normal photo: how many boxes are lost
#   C. My box-by-box check of 15 photos (from ground_truth/team_photos_ai_review.csv)
#   D. AI counts vs my manual counts (ground_truth/team_photos_counts.csv), split by whether
#      Keanu used the photo to build the model (training and validation photos are not a fair test)
#
# Run:     python scripts/check_4_team_photos.py
# Results: test_results/team_photos/

import csv

from PIL import ImageDraw, ImageFont

import common

OUT = common.RESULTS / "team_photos"
SETS = ["normal", "low_light", "low_quality", "occluded"]


def run_all_photos(model):
    # results[set_name][photo_name] = {"size": (w, h), "boxes": [...]}
    results = {}
    for set_name in SETS:
        results[set_name] = {}
        for photo_file in common.list_photos(common.TEAM_PHOTOS / set_name):
            photo = common.open_photo(photo_file)
            results[set_name][photo_file.stem] = {"size": photo.size, "boxes": common.run_model(model, photo)}
        print(set_name, len(results[set_name]), "photos done")
    return results


def part_a(results):
    rows = []
    for set_name in SETS:
        all_boxes = []
        empty_photos = 0
        for photo in results[set_name].values():
            all_boxes += photo["boxes"]
            if len(photo["boxes"]) == 0:
                empty_photos += 1
        honey_stars = len([b for b in all_boxes if b["name"] == "honey_stars"])
        kelloggs = len([b for b in all_boxes if common.brand_of(b["name"]) == "Kellogg's"])
        rows.append({"set": set_name, "photos": len(results[set_name]), "ai_boxes": len(all_boxes),
                     "photos_with_no_boxes": empty_photos,
                     "called_honey_stars_%": common.percent(honey_stars, len(all_boxes)),
                     "kelloggs_boxes": kelloggs})
    return rows


def part_b(results):
    rows = []
    for set_name in ["low_light", "low_quality"]:
        normal_total = kept = name_changed = 0
        for photo_name, normal in results["normal"].items():
            changed = results[set_name][photo_name]
            # low_quality photos are smaller, so shrink the normal boxes to the same size
            sx = changed["size"][0] / normal["size"][0]
            sy = changed["size"][1] / normal["size"][1]
            normal_boxes = []
            for b in normal["boxes"]:
                normal_boxes.append({"name": b["name"], "conf": b["conf"], "x1": b["x1"] * sx, "y1": b["y1"] * sy,
                                     "x2": b["x2"] * sx, "y2": b["y2"] * sy})
            same_name = len(common.match(changed["boxes"], normal_boxes, same_name_needed=True)[0])
            any_name = len(common.match(changed["boxes"], normal_boxes, same_name_needed=False)[0])
            normal_total += len(normal_boxes)
            kept += same_name
            name_changed += any_name - same_name
        rows.append({"set": set_name, "boxes_on_normal_photos": normal_total,
                     "still_found_same_name_%": common.percent(kept, normal_total),
                     "found_but_name_changed_%": common.percent(name_changed, normal_total),
                     "lost_%": common.percent(normal_total - kept - name_changed, normal_total)})
    return rows


def part_c():
    rows = []
    with open(common.GROUND_TRUTH / "team_photos_ai_review.csv", encoding="utf-8") as f:
        review = list(csv.DictReader(f))
    for set_name in ["normal", "occluded"]:
        for source in ["real", "ai_generated"]:
            products = found = correct = photos = 0
            for row in review:
                if row["set"] == set_name and row["source"] == source:
                    photos += 1
                    products += int(row["gt_facings"])
                    correct += int(row["correct"])
                    found += int(row["correct"]) + int(row["wrong_sku"])
            if photos > 0:
                rows.append({"set": set_name, "photos": source + " (" + str(photos) + ")", "products": products,
                             "found_%": common.percent(found, products), "correct_%": common.percent(correct, products)})
    return rows


def part_d(results):
    # manual[(set, photo_name)] = {"nestle_milo": 2, ...}, source[photo_name] = "real" or "ai_generated"
    manual = {}
    source = {}
    with open(common.GROUND_TRUTH / "team_photos_counts.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            key = (row["set"], row["image"].replace(".jpg", ""))
            manual.setdefault(key, {})
            # The historical manual CSV uses brand-prefixed SKU keys; the active
            # model uses short canonical keys. Preserve the CSV and map for comparison.
            name = row["sku_key"].removeprefix("nestle_").removeprefix("kelloggs_")
            manual[key][name] = int(row["manual_count"])
            source[key[1]] = row["source"]

    rows = []
    for set_name in SETS:
        for which in ["not used by Keanu", "Keanu training", "Keanu validation", "all"]:
            products = right = photos = ai_total = 0
            for (counted_set, photo_name), counts in manual.items():
                # dark and low-quality photos show the same shelf as the normal photo
                if counted_set == "normal" and set_name in ("normal", "low_light", "low_quality"):
                    pass
                elif counted_set == set_name:
                    pass
                else:
                    continue
                used = common.keanu_used(photo_name)
                if which == "not used by Keanu" and used != "not used":
                    continue
                if which == "Keanu training" and used != "training":
                    continue
                if which == "Keanu validation" and used != "validation":
                    continue
                ai_counts = {}
                for b in results[set_name][photo_name]["boxes"]:
                    ai_counts[b["name"]] = ai_counts.get(b["name"], 0) + 1
                photos += 1
                products += sum(counts.values())
                ai_total += len(results[set_name][photo_name]["boxes"])
                for name, count in counts.items():
                    right += min(count, ai_counts.get(name, 0))
            if photos > 0:
                # ai_boxes: if this is much bigger than products, the AI draws extra boxes,
                # which counted_under_right_name_% does not punish
                rows.append({"set": set_name, "photos": which + " (" + str(photos) + ")", "products": products,
                             "ai_boxes": ai_total,
                             "counted_under_right_name_%": common.percent(right, products)})
    return rows


def draw_examples(results):
    (OUT / "examples").mkdir(parents=True, exist_ok=True)
    for set_name, photo_name in [("normal", "005"), ("low_light", "005"), ("low_quality", "005"),
                                 ("normal", "richie_022"), ("occluded", "oliver_occluded_08")]:
        photo = common.open_photo(common.TEAM_PHOTOS / set_name / (photo_name + ".jpg"))
        pen = ImageDraw.Draw(photo)
        font = ImageFont.load_default(size=max(12, photo.width // 70))
        for b in results[set_name][photo_name]["boxes"]:
            pen.rectangle([b["x1"], b["y1"], b["x2"], b["y2"]], outline=(255, 40, 40), width=max(2, photo.width // 400))
            pen.text((b["x1"] + 3, b["y1"] + 3), "%s %.2f" % (b["name"], b["conf"]), fill=(255, 255, 0),
                     font=font, stroke_width=2, stroke_fill=(0, 0, 0))
        photo.thumbnail((1400, 1400))
        photo.save(OUT / "examples" / (photo_name + "_" + set_name + ".jpg"), quality=85)


def main():
    model = common.load_model()
    results = run_all_photos(model)
    a, b, c, d = part_a(results), part_b(results), part_c(), part_d(results)

    OUT.mkdir(parents=True, exist_ok=True)
    common.save_csv(OUT / "a_per_set.csv", a)
    common.save_csv(OUT / "b_vs_normal_photo.csv", b)
    common.save_csv(OUT / "c_box_check.csv", c)
    common.save_csv(OUT / "d_vs_manual_count.csv", d)
    draw_examples(results)
    text = ("# Team photos, active 43-class model\n\n## A. What the AI outputs\n\n" + common.table(a) +
            "\n## B. Low light / low quality vs the same normal photo\n\n" + common.table(b) +
            "\n## C. Archived 18-class box review (not rerun for this model; human verification flags remain no)\n\n" + common.table(c) +
            "\n## D. AI counts vs manual counts (box positions not checked, extra boxes not punished, see ai_boxes)\n\n" + common.table(d))
    (OUT / "results.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()

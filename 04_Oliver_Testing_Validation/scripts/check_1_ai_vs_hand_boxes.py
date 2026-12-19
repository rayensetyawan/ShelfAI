# check_1_ai_vs_hand_boxes.py
# Compares the AI's boxes with the boxes I drew by hand on the 2 labelled photos.
#
#   found   = the AI put a box on the product (the name can be wrong)
#   correct = the AI put a box on the product AND gave it the right name
#
# Run:     python scripts/check_1_ai_vs_hand_boxes.py
# Results: test_results/ai_vs_hand_boxes/

import sys

from PIL import ImageDraw, ImageFont

import common

OUT = common.RESULTS / "ai_vs_hand_boxes"


def check_photos(model, conf=None):
    # Check every labelled photo. Returns one row per photo plus a list of mistakes.
    rows = []
    mistakes = []
    pictures = []
    for photo in common.list_photos(common.LABELLED_PHOTOS):
        image = common.open_photo(photo)
        hand = common.read_hand_boxes(common.GROUND_TRUTH / "labels" / (photo.stem + ".txt"), image.width, image.height)
        ai = common.run_model(model, image, conf)

        correct_pairs, _, _ = common.match(ai, hand, same_name_needed=True)
        found_pairs, extra_ai, missed_hand = common.match(ai, hand, same_name_needed=False)

        # Write down every mistake
        for ai_i, hand_i, _ in found_pairs:
            if ai[ai_i]["name"] != hand[hand_i]["name"]:
                mistakes.append({"photo": photo.name, "mistake": "wrong name", "real_product": hand[hand_i]["name"],
                                 "ai_said": ai[ai_i]["name"], "confidence": round(ai[ai_i]["conf"], 2)})
        for ai_i in extra_ai:
            mistakes.append({"photo": photo.name, "mistake": "box on nothing", "real_product": "-",
                             "ai_said": ai[ai_i]["name"], "confidence": round(ai[ai_i]["conf"], 2)})
        for hand_i in missed_hand:
            mistakes.append({"photo": photo.name, "mistake": "missed", "real_product": hand[hand_i]["name"],
                             "ai_said": "-", "confidence": "-"})

        rows.append({"photo": photo.name, "keanu_used_it_for": common.keanu_used(photo.name),
                     "products": len(hand), "ai_boxes": len(ai),
                     "found": len(found_pairs), "correct": len(correct_pairs),
                     "real_sos": common.sos_text(common.share_of_shelf(common.count_by_brand(hand))),
                     "ai_sos": common.sos_text(common.share_of_shelf(common.count_by_brand(ai)))})
        pictures.append((photo, image, hand, ai, correct_pairs))
    return rows, mistakes, pictures


def totals(rows):
    products = sum(r["products"] for r in rows)
    ai_boxes = sum(r["ai_boxes"] for r in rows)
    found = sum(r["found"] for r in rows)
    correct = sum(r["correct"] for r in rows)
    return {"products": products, "ai_boxes": ai_boxes, "found": found, "correct": correct,
            "found_%": common.percent(found, products), "correct_%": common.percent(correct, products)}


def draw(pictures):
    # Green = my hand-drawn box, blue = AI box with the right name, red = AI box with a wrong name
    (OUT / "pictures").mkdir(parents=True, exist_ok=True)
    for photo, image, hand, ai, correct_pairs in pictures:
        picture = image.copy()
        pen = ImageDraw.Draw(picture)
        font = ImageFont.load_default(size=max(14, picture.width // 60))
        line = max(4, picture.width // 400)
        right = [p[0] for p in correct_pairs]
        for box in hand:
            pen.rectangle([box["x1"], box["y1"], box["x2"], box["y2"]], outline=(0, 200, 0), width=line)
            pen.text((box["x1"] + line, box["y2"] - font.size - 2 * line), "REAL: " + box["name"], fill=(0, 255, 0),
                     font=font, stroke_width=3, stroke_fill=(0, 0, 0))
        for i, box in enumerate(ai):
            colour = (40, 120, 255) if i in right else (255, 40, 40)
            pen.rectangle([box["x1"], box["y1"], box["x2"], box["y2"]], outline=colour, width=line)
            pen.text((box["x1"] + line, box["y1"] + line), "AI: %s %.2f" % (box["name"], box["conf"]), fill=colour,
                     font=font, stroke_width=3, stroke_fill=(0, 0, 0))
        picture.thumbnail((1600, 1600))
        picture.save(OUT / "pictures" / (photo.stem + "_real_vs_ai.jpg"), quality=85)


def main():
    weights = sys.argv[1] if len(sys.argv) > 1 else None
    model = common.load_model(weights)

    rows, mistakes, pictures = check_photos(model)
    total = totals(rows)
    # Fair test: only the photos Keanu did not train on
    unseen = [r for r in rows if r["keanu_used_it_for"] != "training"]
    total_unseen = totals(unseen) if unseen else None

    # Compare thresholds around the active app default of 0.50.
    sweep = []
    for conf in [0.25, 0.30, 0.35, 0.40, 0.45, 0.50, 0.60, 0.70]:
        t = totals(check_photos(model, conf)[0])
        sweep.append({"threshold": conf, "ai_boxes": t["ai_boxes"], "found_%": t["found_%"], "correct_%": t["correct_%"]})

    OUT.mkdir(parents=True, exist_ok=True)
    common.save_csv(OUT / "per_photo.csv", rows)
    common.save_csv(OUT / "mistakes.csv", mistakes)
    common.save_csv(OUT / "threshold_sweep.csv", sweep)
    draw(pictures)
    text = ("# AI vs hand-drawn boxes\n\n"
            "## Total\n\n" + common.table([total]) +
            ("\n## Total, only photos Keanu did not train on (fair test)\n\n" + common.table([total_unseen])
             if total_unseen else "") +
            "\n## Per photo\n\n" + common.table(rows) +
            "\n## Mistakes\n\n" + common.table(mistakes) +
            "\n## Confidence threshold\n\n" + common.table(sweep))
    (OUT / "results.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()

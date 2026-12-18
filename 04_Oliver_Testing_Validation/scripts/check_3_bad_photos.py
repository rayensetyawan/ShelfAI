# check_3_bad_photos.py
# Makes the 2 labelled photos worse (dark, blurry, covered, tilted...) and checks
# how many products the AI still finds and names correctly.
#
# Run:     python scripts/check_3_bad_photos.py
# Results: test_results/bad_photos/

import common
import photo_effects

OUT = common.RESULTS / "bad_photos"


def main():
    model = common.load_model()
    rows = []
    (OUT / "examples").mkdir(parents=True, exist_ok=True)

    effects = list(photo_effects.EFFECTS.items()) + [("covered", None)]
    for effect_name, effect in effects:
        products = found = correct = 0
        for photo_file in common.list_photos(common.LABELLED_PHOTOS):
            photo = common.open_photo(photo_file)
            hand = common.read_hand_boxes(common.GROUND_TRUTH / "labels" / (photo_file.stem + ".txt"),
                                          photo.width, photo.height)
            if effect_name == "covered":
                new_photo = photo_effects.covered(photo, hand)
            else:
                new_photo = effect(photo)
            hand = photo_effects.move_boxes(hand, photo, new_photo, effect_name)

            ai = common.run_model(model, new_photo)
            products += len(hand)
            found += len(common.match(ai, hand, same_name_needed=False)[0])
            correct += len(common.match(ai, hand, same_name_needed=True)[0])

            # keep a small example picture of the first photo
            if photo_file == common.list_photos(common.LABELLED_PHOTOS)[0]:
                example = new_photo.copy()
                example.thumbnail((800, 800))
                example.save(OUT / "examples" / (effect_name + ".jpg"), quality=80)

        rows.append({"effect": effect_name, "products": products,
                     "found_%": common.percent(found, products), "correct_%": common.percent(correct, products)})
        print(rows[-1])

    common.save_csv(OUT / "results.csv", rows)
    (OUT / "results.md").write_text("# AI on bad photos (2 labelled photos)\n\n" + common.table(rows), encoding="utf-8")


if __name__ == "__main__":
    main()

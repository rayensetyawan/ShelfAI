# check_5_compare_models.py
# Tests several best.pt files on the 2 labelled photos, so the team can pick the best one.
# Useful after Keanu retrains: compare the old and the new model.
#
# Run:     python scripts/check_5_compare_models.py old_best.pt new_best.pt
# Results: test_results/compare_models/

import sys
from pathlib import Path

import common
from check_1_ai_vs_hand_boxes import check_photos, totals

OUT = common.RESULTS / "compare_models"


def main():
    if len(sys.argv) < 2:
        print("Give one or more .pt files (or a folder with .pt files)")
        return
    files = []
    for arg in sys.argv[1:]:
        path = Path(arg)
        if path.is_dir():
            files += sorted(path.glob("*.pt"))
        else:
            files.append(path)

    rows = []
    for weights in files:
        model = common.load_model(weights)
        t = totals(check_photos(model)[0])
        rows.append({"model": weights.name, "classes": len(model.names), "products": t["products"],
                     "found_%": t["found_%"], "correct_%": t["correct_%"]})
        print(rows[-1])

    common.save_csv(OUT / "results.csv", rows)
    note = "\nA model with 1 class (like 'cereal_product') can find boxes but can't name products, so its correct_% is 0.\n"
    (OUT / "results.md").write_text("# Model comparison\n\n" + common.table(rows) + note, encoding="utf-8")


if __name__ == "__main__":
    main()

# check_2_counts_and_sos.py
# Sends the 2 labelled photos to the real app (POST /analyze, with Bryan's engine)
# and checks two things:
#   1. Is the app's SOS maths right? (brand facings / total facings * 100)
#   2. Do the app's counts match my manual count? (ground_truth/manual_counts.csv)
#
# Run:     python scripts/check_2_counts_and_sos.py
# Results: test_results/counts_and_sos/

import csv

import common

OUT = common.RESULTS / "counts_and_sos"


def read_manual_counts():
    # {"IMG_6422.jpg": {"nestle_milo": 1, "kelloggs_corn_flakes": 3, ...}, ...}
    counts = {}
    with open(common.GROUND_TRUTH / "manual_counts.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            counts.setdefault(row["image"], {})
            counts[row["image"]][row["sku_key"]] = int(row["manual_count"])
    return counts


def main():
    common.setup_backend()
    from fastapi.testclient import TestClient
    from app.main import app

    manual = read_manual_counts()
    maths_mistakes = 0
    rows = []

    with TestClient(app) as client:
        for photo_name, products in manual.items():
            photo = common.LABELLED_PHOTOS / photo_name
            response = client.post("/analyze", files={"file": (photo_name, photo.read_bytes(), "image/jpeg")})
            answer = response.json()
            total = answer["summary"]["total_facings"]

            # 1. Redo the app's SOS maths by hand
            for brand in answer["brand_distribution"]:
                by_hand = round(brand["facing_count"] / total * 100, 2)
                if by_hand != brand["sos_percentage"]:
                    maths_mistakes += 1

            # 2. Compare with the manual count, brand by brand
            manual_brands = {}
            for name, count in products.items():
                brand = common.brand_of(name)
                manual_brands[brand] = manual_brands.get(brand, 0) + count
            manual_sos = common.share_of_shelf(manual_brands)

            app_brands = {}
            app_sos = {}
            for brand in answer["brand_distribution"]:
                app_brands[brand["brand"]] = brand["facing_count"]
                app_sos[brand["brand"]] = brand["sos_percentage"]

            for brand in sorted(set(manual_brands) | set(app_brands)):
                rows.append({"photo": photo_name, "brand": brand,
                             "manual_facings": manual_brands.get(brand, 0), "app_facings": app_brands.get(brand, 0),
                             "manual_sos_%": manual_sos.get(brand, 0.0), "app_sos_%": app_sos.get(brand, 0.0),
                             "difference": round(abs(manual_sos.get(brand, 0.0) - app_sos.get(brand, 0.0)), 2)})

    OUT.mkdir(parents=True, exist_ok=True)
    common.save_csv(OUT / "brands.csv", rows)
    text = ("# App counts and SOS vs manual count\n\n"
            "## 1. SOS maths\n\nEvery SOS value from the app was recalculated by hand. Mistakes found: %d\n\n"
            "## 2. App vs manual count\n\n" % maths_mistakes) + common.table(rows)
    (OUT / "results.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()

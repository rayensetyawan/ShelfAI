# Ground truth

Manual annotations of the photos in `../test_images/labelled/`. Used as the "correct answer" when checking the AI. I drew them with the old 18-class product names. `../scripts/common.py` turns them into the new model's names (for example `kelloggs_corn_flakes` becomes `corn_flakes`). Note: IMG_20261203_194659 was later used by Keanu to train the new model, so for the new model only IMG_6422 is a fair test.

- `labels/*.txt`: one line per product: `class_id cx cy w h` (YOLO format, values 0-1, class ids from the old 18-product catalog `02_Ryan_Backend/models/sku_catalog_18class_old.json`)
- `manual_counts.csv`: number of facings per SKU per photo
- `visual_check/*_gt.jpg`: the boxes drawn on the photos, to check the annotation by eye

## Counting rule

One facing = one product front visible in the front row of the shelf being audited.

Not counted:

- a product hidden behind another one (IMG_6422: the 2nd Milo pack behind the front pack)
- stock stacked behind or on top (IMG_6422: the Kellogg's box at the very top)
- products on the next rack (IMG_6422: the rice cereal bags on the right)

| Photo | Ground truth | Brands |
|---|---|---|
| IMG_20261203_194659.jpg | Honey Stars 4, Milo 3 | Nestle 7 (100 %) |
| IMG_6422.jpg | Milo 1, Froot Loops 2, KitKat 1, Corn Flakes 3 | Kellogg's 5 (71.43 %), Nestle 2 (28.57 %) |

## Team photo sets (`../test_images/team_photos/`)

- `team_photos_counts.csv`: manual count per SKU for 15 photos (11 normal, 4 occluded). Products not in the 18-class catalog (Special K, Cheerios, Fitnesse, Cookie Crisp, Rice Krispies, Quaker, Nestum, Chocapic, ...) are counted as `other_cereal`. The `note` column explains the edge cases.
- `team_photos_ai_review.csv`: for the same photos, every AI box checked by eye: `correct`, `wrong_sku` (right place, wrong product), `extra_box` (no counted product there), `missed`.
- Same counting rule as above. In occluded photos, a box counts if at least half of it and its name are visible. Products fully hidden by a person are not counted.
- The `source` column records photo provenance. The user confirmed that the `heagan_*` and `richie_*` series are original store photos, and those rows have been corrected. Other photo provenance should not be inferred from dimensions or unusual product artwork.

`verified_by_human`: I checked the 2 labelled photos in `visual_check/` box by box on 19 Dec, so `manual_counts.csv` is set to `yes`. `team_photos_counts.csv` was checked photo by photo. `team_photos_ai_review.csv` stays `no`, because it is a review of the old model's boxes and was not redone for the new model.

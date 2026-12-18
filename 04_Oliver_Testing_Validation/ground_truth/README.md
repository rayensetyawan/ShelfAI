# Ground truth

Manual annotations of the photos in `../test_images/labelled/`. These labels use the historical 18-class catalog and are mapped to current SKU keys by `../scripts/common.py`. They are useful diagnostics but are not an untouched final test set.

- `labels/*.txt`: one line per product: `class_id cx cy w h` (YOLO format, values 0-1, IDs from the archived `02_Ryan_Backend/models/sku_catalog_18class_old.json`, not the active 43-class catalog)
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

The `verified_by_human` flags refer to Oliver's historical manual-count review, not the user's later acceptance of 86 crop labels in Folder 01. `team_photos_ai_review.csv` still has `no` flags; do not change them without a new box-by-box review.

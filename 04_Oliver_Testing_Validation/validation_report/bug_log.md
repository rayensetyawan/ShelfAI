# ShelfAI bug log

> Historical observations from the 10 December 18-class model. Some backend bugs have since been fixed; see [current validation status](CURRENT_VALIDATION_2026-12-17.md). The user confirmed that `heagan_*` and `richie_*` are original store photos, correcting ISSUE-13's initial provenance assumption.

Written by Oliver (Member 4, testing). Tested on 14 and 15 December 2026.

Model used: Keanu's best.pt from the 10 Dec run (all54_yolo11s_30e-2, 18 classes).
Analytics engine used: Bryan's engine (SHELFAI_ANALYTICS_ENGINE=bryan).

Severity:
- Critical: the main result (SKU counts or Share of Shelf) is wrong
- High: something important breaks or can't be trusted
- Medium: works, but will cause problems later
- Low: small issue

The 5 main bugs (BUG-01, 02, 04, 05 and 10) have a test in tests/test_4_known_bugs.py. While the bug is open, the test shows XFAIL. When it is fixed, it shows XPASS.

## Summary

| ID | Severity | Owner | Problem |
|---|---|---|---|
| BUG-01 | Critical | Keanu | Model gives most products the wrong name. 93% of boxes are called Honey Stars and it never says any Kellogg's product |
| BUG-02 | High | Ryan | /analyze returns error 500 in the final folder (06_Final_Integrated_Project) |
| BUG-04 | High | Ryan | Backend still uses Ryan's temporary engine unless an env var is set |
| BUG-10 | High | Keanu | Model loses most products when the photo is a bit blurry, dark or low quality |
| ISSUE-11 | High | Keanu | Training scores (recall 1.00) are much higher than what I measured (0.57) |
| BUG-03 | Medium | Ryan | /health says "ok" even when the analytics engine can't load |
| BUG-05 | Medium | Keanu | data.yaml has a path to Keanu's own laptop |
| BUG-06 | Medium | Ryan | 4 of Ryan's tests were written for an older model and fail now |
| BUG-09 | Medium | Keanu | Honey Stars confidence is only 0.46 to 0.49 |
| ISSUE-12 | Medium | Joshua | iPhone HEIC photos and photos over 10 MB are rejected |
| ISSUE-13 | Medium | Team | Photo provenance was misclassified; one watermarked stock photo was excluded |
| BUG-07 | Low | Ryan | Home page crashes if Joshua's web folder is missing |
| BUG-08 | Low | Ryan | Bryan's engine is rebuilt for every request |

## BUG-01: wrong product names (Critical, Keanu)

On IMG_6422 (a Kellogg's shelf) the model finds all 7 boxes but names 6 of them wrong. The 3 Corn Flakes become Trix and other_cereal, the 2 Froot Loops become Milo (0.98 confidence) and other_cereal, and KitKat becomes Trix. Only the Milo is right.

Because of this the app says the shelf is 71.43% Nestle and 0% Kellogg's. The real answer is 71.43% Kellogg's. The total count (7) is still correct, so you only see the problem when you check the brands.

On the team's 57 normal photos it gets worse. The model made 688 boxes and 93% of them were labelled Honey Stars, including Milo, Corn Flakes, Frosties, Coco Pops and Cheerios. Not one box was labelled as a Kellogg's product. In a box-by-box check of 11 photos, the old model found 93% of the products in the six-photo subset and named 46% correctly; in the five Heagan/Richie original store photos it named 9% correctly. These subsets contain related views and are not independent accuracy estimates.

Proof: test_results/ai_vs_hand_boxes/pictures/IMG_6422_real_vs_ai.jpg and test_results/team_photos/.

Fix: check the training labels first (see ISSUE-11), then add more photos of every class, especially the Kellogg's ones, KitKat, Milo and Koko Krunch, and retrain.

## BUG-02: /analyze breaks in the final folder (High, Ryan)

Ryan's code looks for Bryan's engine in one fixed place, a folder called 03_Bryan_Analytics_Engine next to the backend. In the final folder the names are backend/ and analytics/, so the import fails. /health still says ok and /detect works, but every /analyze gives error 500.

How I found it: scripts/check_6_final_folder.py copies both folders into the final layout and calls the API.

Fix: in app/services/analytics_interface.py, look in both places:

```python
backend_root = Path(__file__).resolve().parents[2]
for candidate in (backend_root.parent / "03_Bryan_Analytics_Engine", backend_root.parent / "analytics"):
    if candidate.exists():
        sys.path.insert(0, str(candidate))
        break
```

## BUG-04: temporary engine is still the default (High, Ryan)

app/config.py has analytics_engine = "temporary_standin". If nobody sets SHELFAI_ANALYTICS_ENGINE=bryan, the demo runs on Ryan's placeholder instead of Bryan's engine.

Switching is safe. I ran both engines on 300 random shelves and on the real photos, and they gave exactly the same results every time.

Fix: change the default to "bryan".

## BUG-10: model breaks on blurry, dark or low-quality photos (High, Keanu)

With a small blur (4 px on a 4000 px photo) the model finds only 4 of the 14 products in the two labelled photos. With a stronger blur it finds none.

I also made darker and lower-quality copies of the 57 normal team photos. The normal photos gave 688 boxes. The dark copies gave 224 boxes (26 photos had none at all), and the low-quality copies gave 162 boxes (30 photos had none).

Real supermarket photos are often a bit dark or blurry, so this matters for the demo.

Fix: train with more varied photos and with blurred, dark and noisy copies of the training photos. Joshua could also add a "hold the phone still" tip in the app.

## ISSUE-11: training scores look too good (High, Keanu, needs checking)

The 10 Dec model saved recall 1.00 and mAP50 1.00 from training. On my own test it got 0.57. The training run is called pseudo_all54, which sounds like about 54 photos with labels made automatically.

My guess: if those automatic labels were mostly Honey Stars, the model learned to say Honey Stars for everything, and it still scores perfectly when checked against the same labels.

To check: count how many label lines there are for each class in the pseudo_all54 label files, and make sure the val images are not also in train. In the report, use my numbers, not the training numbers.

## BUG-03: /health hides a broken engine (Medium, Ryan)

/health only checks the model. If the analytics engine fails to load, it still says ok, so Joshua's app would think the server is fine.

Fix: try loading the engine inside /health and return "degraded" if it fails.

## BUG-05: absolute path in data.yaml (Medium, Keanu)

The path starts with C:\Users\keanu\..., so training or validating on any other laptop fails.

Fix: use a relative path such as ../dataset/splits.

## BUG-06: Ryan's tests are out of date (Medium, Ryan)

With the 18-class model and Bryan's engine, 4 of Ryan's 80 tests fail. One expects 17 classes, two expect the temporary engine, and one needs Joshua's web folder (see BUG-07). His sample output image was also made with that older model.

Fix: read the class count and engine name from the settings instead of hard-coding them.

## BUG-09: Honey Stars has low confidence (Medium, Keanu)

The 4 Honey Stars in IMG_20261203 are named correctly but only at 0.46 to 0.49 confidence. If the threshold is raised to 0.5, all 4 disappear. The current setting of 0.35 is fine, so don't raise it.

## ISSUE-12: phone photo format and size (Medium, Joshua)

The backend only accepts JPEG and PNG. Two of the team's own photos (003 and 004) were iPhone HEIC files, and the backend rejects them with error 415. Photos over 10 MB are rejected with error 413.

Fix: in the app, convert to JPEG and resize to 2000 px on the longest side before uploading. I tested this in check_3 and the results stayed the same, and the upload gets much smaller.

## ISSUE-13: test photos (Medium, team)

The user confirmed that the `heagan_*` and `richie_*` series are original store photos. File dimensions and unusual packaging do not establish whether another image was generated. Provenance of the remaining team photos should be checked individually.

002.jpg is an Alamy stock photo with the watermark still on it. I left it out because submitting it could be a copyright problem.

The old report's Heagan/Richie subset remains a valid description of the old model's predictions, but its "AI-generated" label was incorrect. Related shelf views are not independent final test photos; a separate session with verified labels is still needed.

## BUG-07: home page crashes without the web folder (Low, Ryan)

GET / gives error 500 when 05_Joshua_Mobile_Application/src/index.html doesn't exist. It should return 404 with a clear message.

## BUG-08: engine rebuilt every request (Low, Ryan)

A new BryanEngine is created and sku_catalog.json is read again for every /analyze call. Results are still correct, but it's wasted work. It could be cached.

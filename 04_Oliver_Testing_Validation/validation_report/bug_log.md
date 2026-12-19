# ShelfAI bug log

Written by Oliver (Member 4, testing).

First test: 14 and 15 December 2026, with Keanu's old model (best.pt from the 10 Dec run, all54_yolo11s_30e-2, 18 classes, confidence 0.35, image size 640).
Re-test: 19 December 2026, with Keanu's new model (seed2026_800 / best, 43 classes, confidence 0.50, image size 800). The old model is kept as 02_Ryan_Backend/models/best_18class_old.pt.
Analytics engine used both times: Bryan's engine (SHELFAI_ANALYTICS_ENGINE=bryan).

The text of each bug below describes what I found on 14 and 15 December. The "Status on 19 Dec" line under each heading says what changed after the re-test. Lines that start with "Update on 19 Dec (post-retest)" were added by the team later the same day, after the last fixes. Oliver has not re-run his checks on those fixes himself.

Severity:
- Critical: the main result (SKU counts or Share of Shelf) is wrong
- High: something important breaks or can't be trusted
- Medium: works, but will cause problems later
- Low: small issue

The 5 main bugs (BUG-01, 02, 04, 05 and 10) have a test in tests/test_4_known_bugs.py. While a bug is open, its test is marked xfail and shows XFAIL. On 19 Dec only BUG-01 is still marked xfail. The other 4 tests pass.

## Summary

| ID | Severity | Owner | Problem | Status on 19 Dec |
|---|---|---|---|---|
| BUG-01 | Critical | Keanu | Model gives most products the wrong name. 93% of boxes are called Honey Stars and it never says any Kellogg's product | Better, still open |
| BUG-02 | High | Ryan | /analyze returns error 500 in the final folder (06_Final_Integrated_Project) | Fixed |
| BUG-04 | High | Ryan | Backend still uses Ryan's temporary engine unless an env var is set | Fixed |
| BUG-10 | High | Keanu | Model loses most products when the photo is a bit blurry, dark or low quality | Mostly fixed, dark photos and strong blur still open |
| ISSUE-11 | High | Keanu | Training scores (recall 1.00) are much higher than what I measured (0.57) | Better, still open |
| ISSUE-16 | High | Keanu, Oliver | Some of my test photos were used by Keanu to train or choose the new model | New, open |
| BUG-15 | High | Keanu | New model draws about twice as many boxes as there are products | Not confirmed |
| BUG-03 | Medium | Ryan | /health says "ok" even when the analytics engine can't load | Fixed (19 Dec, post-retest) |
| BUG-05 | Medium | Keanu | data.yaml has a path to Keanu's own laptop | Fixed |
| BUG-06 | Medium | Ryan | 4 of Ryan's tests were written for an older model and fail now | Fixed |
| BUG-09 | Medium | Keanu | Honey Stars confidence is only 0.46 to 0.49 | Fixed |
| ISSUE-12 | Medium | Joshua | iPhone HEIC photos and photos over 10 MB are rejected | Partly fixed: size fixed, HEIC still open |
| ISSUE-13 | Medium | Team | Photo provenance was misclassified; one watermarked stock photo was excluded | Not re-checked |
| BUG-14 | Medium | Keanu | 8 catalog products, including KitKat, can never be found by the new model | New, open |
| ISSUE-17 | Medium | Oliver | My model comparison tested the old model with the new model's settings | New, fixed |
| ISSUE-19 | Medium | Keanu | A stock-looking photo of unknown source is in the new training set | New, open |
| BUG-07 | Low | Ryan | Home page crashes if Joshua's web folder is missing | Fixed (19 Dec, post-retest) |
| BUG-08 | Low | Ryan | Bryan's engine is rebuilt for every request | Fixed (19 Dec, post-retest) |
| BUG-18 | Low | Bryan | Bryan's own sku_catalog.json still has the old 18 products | Fixed (19 Dec, post-retest) |

On 19 Dec, after the post-retest fixes, the 19 entries stand like this:
- 10 fixed: BUG-02, 03, 04, 05, 06, 07, 08, 09, 18 and ISSUE-17
- 1 mostly fixed (BUG-10) and 1 partly fixed (ISSUE-12)
- 2 better but still open: BUG-01 and ISSUE-11
- 3 new and open: BUG-14, ISSUE-16 and ISSUE-19
- 1 not confirmed: BUG-15
- 1 not re-checked: ISSUE-13

Two project limitations, SCOPE-1 and ENV-1, are listed at the end of this file.

## BUG-01: wrong product names (Critical, Keanu)

Status on 19 Dec: better, still open. The new model no longer calls everything Honey Stars (10% of boxes on the 57 normal team photos instead of 93%) and it now finds Kellogg's products (589 boxes instead of 0). But on IMG_6422, which Keanu did not train on, it names only 2 of 7 products correctly at the app setting of 0.50. It misses the other 5, one of them the KitKat it can never find (BUG-14). The app says Kellogg's 100% instead of the real 71.43%. The BUG-01 test (at least 80% right names) still fails. Note: one of the 2 labelled photos (IMG_20261203) was a training photo for the new model, so the 7 of 7 on it does not count as a fair test (ISSUE-16).

On IMG_6422 (a Kellogg's shelf) the model finds all 7 boxes but names 6 of them wrong. The 3 Corn Flakes become Trix and other_cereal, the 2 Froot Loops become Milo (0.98 confidence) and other_cereal, and KitKat becomes Trix. Only the Milo is right.

Because of this the app says the shelf is 71.43% Nestle and 0% Kellogg's. The real answer is 71.43% Kellogg's. The total count (7) is still correct, so you only see the problem when you check the brands.

On the team's 57 normal photos it gets worse. The model made 688 boxes and 93% of them were labelled Honey Stars, including Milo, Corn Flakes, Frosties, Coco Pops and Cheerios. Not one box was labelled as a Kellogg's product. In a box-by-box check of 11 photos, the old model found 93% of the products in the six-photo subset and named 46% correctly; in the five Heagan/Richie original store photos it named 9% correctly. These subsets contain related views and are not independent accuracy estimates.

Proof: test_results/ai_vs_hand_boxes/pictures/IMG_6422_real_vs_ai.jpg and test_results/team_photos/.

Fix: check the training labels first (see ISSUE-11), then add more photos of every class, especially the Kellogg's ones, KitKat, Milo and Koko Krunch, and retrain.

## BUG-02: /analyze breaks in the final folder (High, Ryan)

Status on 19 Dec: fixed. Ryan's code now looks for both folder names. /analyze gives 200 in the 02 + 03 folders and in 06_Final_Integrated_Project. The BUG-02 test passes.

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

Status on 19 Dec: fixed. app/config.py now has analytics_engine = "bryan". The BUG-04 test passes.

app/config.py has analytics_engine = "temporary_standin". If nobody sets SHELFAI_ANALYTICS_ENGINE=bryan, the demo runs on Ryan's placeholder instead of Bryan's engine.

Switching is safe. I ran both engines on 300 random shelves and on the real photos, and they gave exactly the same results every time.

Fix: change the default to "bryan".

## BUG-10: model breaks on blurry, dark or low-quality photos (High, Keanu)

Status on 19 Dec: mostly fixed. With a small blur the new model finds 86% of the products on the 2 labelled photos (the old model found 29%). Strong blur is still a problem (36% found). On the 57 team photos, the dark copies lose 47% of the boxes and the low-quality copies lose 20% (the old model lost 68% and 77%). The BUG-10 test passes.

With a small blur (4 px on a 4000 px photo) the model finds only 4 of the 14 products in the two labelled photos. With a stronger blur it finds none.

I also made darker and lower-quality copies of the 57 normal team photos. The normal photos gave 688 boxes. The dark copies gave 224 boxes (26 photos had none at all), and the low-quality copies gave 162 boxes (30 photos had none).

Real supermarket photos are often a bit dark or blurry, so this matters for the demo.

Fix: train with more varied photos and with blurred, dark and noisy copies of the training photos. Joshua could also add a "hold the phone still" tip in the app.

## ISSUE-11: training scores look too good (High, Keanu, needs checking)

Status on 19 Dec: better, still open. Keanu now reports honest numbers for the new model instead of the training scores: 76.4% precision and 86.8% recall on his validation photos, and 10 of 18 correct on his 3 test photos. His own notes say these are not independent, because the validation photos are all from one related set (richie_001 to 025) and were used to choose the model. The 76.4% / 86.8% should be described that way in the group report.

The 10 Dec model saved recall 1.00 and mAP50 1.00 from training. On my own test it got 0.57. The training run is called pseudo_all54, which sounds like about 54 photos with labels made automatically.

My guess: if those automatic labels were mostly Honey Stars, the model learned to say Honey Stars for everything, and it still scores perfectly when checked against the same labels.

To check: count how many label lines there are for each class in the pseudo_all54 label files, and make sure the val images are not also in train. In the report, use my numbers, not the training numbers.

## BUG-03: /health hides a broken engine (Medium, Ryan)

Status on 19 Dec: fixed (post-retest). It was still open in the re-test. /health now also tries to load the analytics engine. If that fails, it returns "status": "degraded" with the reason in analytics_error.

/health only checks the model. If the analytics engine fails to load, it still says ok, so Joshua's app would think the server is fine.

Fix: try loading the engine inside /health and return "degraded" if it fails.

## BUG-05: absolute path in data.yaml (Medium, Keanu)

Status on 19 Dec: fixed. The BUG-05 test passes.

The path starts with C:\Users\keanu\..., so training or validating on any other laptop fails.

Fix: use a relative path such as ../dataset/splits.

## BUG-06: Ryan's tests are out of date (Medium, Ryan)

Status on 19 Dec: probably fixed (see the update below). Keanu's project check says all 80 of Ryan's tests passed. I did not run them myself.

Update on 19 Dec (post-retest): fixed. The team ran the backend suite and 86 of 86 tests passed (the 80 existing tests plus 6 new ones in test_validation_bugs.py).

With the 18-class model and Bryan's engine, 4 of Ryan's 80 tests fail. One expects 17 classes, two expect the temporary engine, and one needs Joshua's web folder (see BUG-07). His sample output image was also made with that older model.

Fix: read the class count and engine name from the settings instead of hard-coding them.

## BUG-09: Honey Stars has low confidence (Medium, Keanu)

Status on 19 Dec: fixed for the new model. All 4 Honey Stars on IMG_20261203 are found at 0.50. This is weak evidence, because that photo was used to train the new model (ISSUE-16).

The 4 Honey Stars in IMG_20261203 are named correctly but only at 0.46 to 0.49 confidence. If the threshold is raised to 0.5, all 4 disappear. The current setting of 0.35 is fine, so don't raise it.

## ISSUE-12: phone photo format and size (Medium, Joshua)

Status on 19 Dec: fixed in the app (see the update below). Joshua's app (src/app.js) turns every photo into a JPEG and shrinks it to 1600 px on the longest side before uploading, so HEIC and large photos from an iPhone are no longer a problem. The backend itself still only accepts JPEG and PNG up to 10 MB, which is fine.

Update on 19 Dec (post-retest): partly fixed. The size problem is fixed, but HEIC only works if the phone's browser can open HEIC files. Edge on Windows cannot, and the app then shows a clear message. This is a known limitation: use JPEG or PNG photos.

The backend only accepts JPEG and PNG. Two of the team's own photos (003 and 004) were iPhone HEIC files, and the backend rejects them with error 415. Photos over 10 MB are rejected with error 413.

Fix: in the app, convert to JPEG and resize to 2000 px on the longest side before uploading. I tested this in check_3 and the results stayed the same, and the upload gets much smaller.

## ISSUE-13: test photos (Medium, team)

The user confirmed that the `heagan_*` and `richie_*` series are original store photos. File dimensions and unusual packaging do not establish whether another image was generated. Provenance of the remaining team photos should be checked individually.

002.jpg is an Alamy stock photo with the watermark still on it. I left it out because submitting it could be a copyright problem.

The old report's Heagan/Richie subset remains a valid description of the old model's predictions, but its "AI-generated" label was incorrect. Related shelf views are not independent final test photos; a separate session with verified labels is still needed.

## BUG-07: home page crashes without the web folder (Low, Ryan)

Status on 19 Dec: fixed (post-retest). It was still open in the re-test. GET / now returns a clean 404 when index.html is missing. Addresses under /web/ also return 404 when the whole frontend folder is missing.

GET / gives error 500 when 05_Joshua_Mobile_Application/src/index.html doesn't exist. It should return 404 with a clear message.

## BUG-08: engine rebuilt every request (Low, Ryan)

Status on 19 Dec: fixed (post-retest). It was still open in the re-test. BryanEngine() is now made once and reused for every /analyze call. Repeated calls gave identical results.

A new BryanEngine is created and sku_catalog.json is read again for every /analyze call. Results are still correct, but it's wasted work. It could be cached.

## New entries from the 19 Dec re-test

## ISSUE-16: some test photos were used to build the new model (High, Keanu and Oliver)

Keanu's file 01_Keanu_AI_Dataset_Training/training/full_rebuild/images.csv lists the 61 photos he used and what each was used for:

| Photos | Keanu used them for | Fair test for the new model? |
|---|---|---|
| IMG_20261203_194659 (my labelled photo 1) | training | No |
| heagan_001 to heagan_029 | training | No |
| richie_001 to richie_025 | validation (to choose the best model) | Not fully |
| IMG_6422 (my labelled photo 2) | test (never trained on) | Yes |
| 001 to 008 and the oliver_occluded photos | not used | Yes |

A model can score well on a photo it learned from just by remembering it. So for the new model I only treat IMG_6422, 001 to 008 and the occluded photos as a fair test. The dark and low-quality copies count the same as the photo they were made from.

Fix: I changed check 1, check 4 and check 5 so they show the photos Keanu did not train on separately. For future retraining, Keanu and I should agree on a set of photos that is never used for training.

## BUG-15: the new model draws too many boxes (High, Keanu)

Status on 19 Dec: not confirmed (post-retest correction). The comparison below sets about 28 boxes per photo, averaged over 57 photos, against product counts from only 11 of them. On those same 11 photos the model drew 142 boxes for 157 products (check 4 part D), so the data does not show twice as many boxes as products. The totals alone cannot rule out extra boxes on single photos, because box positions were not checked.

On the 57 normal team photos the new model drew 1625 boxes, about 28 per photo. The 11 normal photos I counted by hand have about 14 products each. So it probably draws boxes on things that are not front-row products, or counts one product more than once. This makes the facing counts and SOS wrong even when the names are right.

My count check (check 4 part D) only asks whether each product I counted was found under the right name. It does not punish extra boxes, so on its own it makes the model look better than it is. I added an ai_boxes column to part D so the extra boxes can be seen.

Fix: Keanu should check the extra boxes on a few photos (they may be products on the back rows or on the next shelf) and decide whether more training examples or a different confidence setting helps.

## BUG-14: 8 products can never be found (Medium, Keanu)

The new model has 43 classes, but Keanu's catalog has 51 products. 8 of them had too few training examples and were left out: kitkat, fitness_honey_almond, corn_flakes_less_sugar, nestle_cheerios_5_grains, quaker_oat_crunch, nestle_gofree, kelloggs_nutri_grain and nestle_cheerios_whole_oats. My IMG_6422 photo has a KitKat, so the new model can never get that one right.

Fix: collect more photos of these 8 products, or say clearly in the report that the app does not support them.

## ISSUE-17: my model comparison was unfair to the old model (Medium, Oliver)

When I first compared the two models on 19 Dec, check 5 ran the old model with the new model's settings (image size 800 and confidence 0.50). The old model was trained at size 640 with confidence 0.35, so it scored only 28.6% correct instead of the 57.1% I measured on 14 Dec.

Fix (done): check 5 now loads each model with its own settings file and catalog (model_settings_18class_old.json and sku_catalog_18class_old.json for the old model).

## ISSUE-19: a photo of unknown source in the training set (Medium, Keanu)

Keanu's training set includes "Rak Sereal Supermarket Berwarna-warni.png", marked as unverified. It looks like a downloaded stock image. I removed a watermarked stock photo (002.jpg) from my test photos for the same reason (ISSUE-13).

Fix: Keanu should check where it came from and remove it if we don't have the right to use it.

## BUG-18: Bryan's catalog file is out of date (Low, Bryan)

Status on 19 Dec: fixed (post-retest). The text below describes the problem as it was in the re-test.

03_Bryan_Analytics_Engine/sku_mapping/sku_catalog.json still lists the old 18 products. When the app runs, Bryan's engine uses the backend's 43-product catalog instead, so the results are correct. But the old file could confuse someone, or break Bryan's engine if it is used without the backend.

Also note for the report: with the new catalog, Share of Shelf has 7 brands (Nestle, Kellogg's, Post, Quaker, General Mills, Nature Valley and Lotus's). There is no "Other" group any more.

Fix (done): the backend's 43-product catalog was copied into Bryan's folder and the unit test was updated. All 7 of Bryan's tests pass.

## Post-Validation Audit Fixes (19 Dec)

After the re-test, the team checked the final integrated build and fixed these extra problems. They are not in the summary table because they were found after Oliver's testing.

| ID | Owner | What was fixed |
|---|---|---|
| F-1 | Joshua | A photo waiting in the offline queue is kept when the server answers with a 5xx error. Before, it was deleted |
| F-2 | Joshua | The app header shows "Analysis unavailable" when /health is degraded |
| F-3 | Joshua | Opening #home, #scan or #analysis directly no longer logs a console error |
| F-4 | Joshua | Quaker, General Mills, Nature Valley and Lotus's each have their own colour in charts and boxes |
| F-5 | Joshua | Landing page menu links now stop with the section label and title in view |
| CAM-1 | Joshua | On a plain http:// address the scan page now explains that live preview needs HTTPS and points to the camera button and Gallery. Live preview itself still needs HTTPS |
| D-1 | Ryan | API documents updated with the new /health fields, and the backend test count corrected to 86 |
| D-2 | Ryan | .env.example now shows the model's real settings (confidence 0.50, image size 800) |
| D-3 | Team | Setup guide written |
| DOC-1 | Ryan | check_training_handoff.py marked as historical. It now stops with a clear message, because its label_rebuild folder is no longer in the project |
| INT-1 | Team | assemble.py now copies every page file into 06_Final_Integrated_Project. The smoke test passes, with 15 of 15 page files returning HTTP 200 |

Test results after these fixes: backend 86 of 86, Bryan's engine 7 of 7, and Oliver's suite 33 passed with 1 expected failure (BUG-01). The app was checked in a desktop browser at phone and laptop sizes, not on a real phone.

## Limitations that stay open

These need new labels, retraining or a larger change, so they are reported and not fixed:

- BUG-01, BUG-10, ISSUE-11: the model still names products wrongly, still loses products in dark or very blurry photos, and has no fully independent accuracy score
- BUG-14: 8 of the 51 catalog products are not supported
- ISSUE-16: some test photos were also used to train or choose the model
- ISSUE-19: one training photo has an unknown source
- ISSUE-12: HEIC photos depend on the phone's browser
- SCOPE-1: the original task document asks for a React Native/Expo app. The team built a web app that runs in the phone's browser
- ENV-1: check_project.ps1 cannot pass fully, because 8 newer photos are not fully annotated and Keanu's Python environment points to a folder on Keanu's own laptop. The separate test results above are reported instead

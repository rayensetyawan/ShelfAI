# ShelfAI final testing report

> Historical report for the 10 December 18-class model, tested 14-15 December 2026. These accuracy figures and the 0.35 threshold do not describe the active 43-class model. See [current validation status](CURRENT_VALIDATION_2026-12-17.md). The user later confirmed that the `heagan_*` and `richie_*` images are original store photos; provenance statements below have been corrected without changing the recorded old-model results.

Oliver (Member 4, testing and validation)
SOF106 Principles of Artificial Intelligence
Tested on 14 and 15 December 2026

## 1. What I tested

ShelfAI takes a photo of a cereal shelf and returns the products it found, how many facings each brand has, and each brand's Share of Shelf (SOS). SOS is a brand's facings divided by all facings, times 100.

I wanted to answer three questions:

1. Does the software work? (uploads, error handling, the facing and SOS maths)
2. Is the AI accurate? (does it find the right products on the shelf)
3. Does it still work when everyone's parts are put together?

Parts tested:

| Part | Owner | Version |
|---|---|---|
| YOLO model | Keanu | best.pt from the 10 Dec run (all54_yolo11s_30e-2), 18 classes |
| Backend | Ryan | 02_Ryan_Backend v0.3.0 |
| Analytics engine | Bryan | 03_Bryan_Analytics_Engine |
| Mobile app | Joshua | not tested directly, only the API it uses |

Setup: Python 3.13, torch 2.15.0, ultralytics 8.4.230 (same version Keanu trained with), CPU only. The backend's models folder wasn't in the files I got, so I copied sku_catalog.json from Bryan's folder and recreated model_settings.json from Ryan's default settings (confidence 0.35).

## 2. Photos I used and why

Set A: 2 labelled photos (test_images/labelled/)
- IMG_20261203_194659.jpg: 4 Honey Stars and 3 Milo (all Nestle)
- IMG_6422.jpg: 1 Milo, 2 Froot Loops, 1 KitKat and 3 Corn Flakes (mostly Kellogg's)

These were the only real shelf photos in Ryan's backend folder when I started. They work well together because one is all Nestle and the other is mostly Kellogg's. I drew a box around every product by hand, so for these two I know exactly where each product is and what it is. Most of my tests use these two.

Set B: team photos (test_images/team_photos/)
- normal/: 57 photos. The team sent 58, and I removed 002.jpg because it is a watermarked stock photo
- occluded/: 12 photos with people, trolleys or baskets in front of the shelf
- low_light/ and low_quality/: 57 each. We had no real dark or low-quality photos, so I made them from the normal ones with scripts/make_dark_and_low_quality_photos.py. Low light means 35% brightness plus grain. Low quality means 800 px wide and heavy JPEG compression

The `heagan_*` and `richie_*` series are original store photos, as confirmed by the user on 2026-12-17. Provenance of other team photos should be assessed separately; image dimensions and unusual packaging are not proof of generation.

Set C: 15 photos from set B that I counted by hand
- Real normal photos: 001, 004, 005, 006, 007, 008 (all the real ones except 003, where the products are too small and far away to count reliably)
- Original store photos from the Heagan and Richie series: heagan_005, heagan_006, richie_001, richie_004, richie_022 (related views, not five independent test families)
- Occluded: oliver_occluded_07, 08 and 09 (the 3 real ones) plus oliver_occluded_01 (one AI-generated)

For these 15 photos I counted every product (ground_truth/team_photos_counts.csv). The counts were first drafted with AI help, and then I checked them photo by photo and corrected 3 of them. I also marked every box the AI drew as correct, wrong product, extra or missed (ground_truth/team_photos_ai_review.csv).

Counting rule: one facing is one product front you can see in the front row. Products hidden behind others, stock stacked on top, products on the next rack, and boxes cut off at the edge of the photo don't count. Cereals that aren't one of the 18 classes count as other_cereal.

## 3. How each test was done

| Test | What it checks | Photos used |
|---|---|---|
Automated tests (tests/ folder, 34 tests):

| Test file | What it checks | Photos used |
|---|---|---|
| test_1_sos_maths.py (10 tests) | Bryan's facing and SOS maths against answers I worked out by hand, and Bryan's engine against Ryan's stand-in on 300 random shelves | No photos. The product lists are typed in, including the counts from set A |
| test_2_app.py (11 tests) | The full path from photo to API to SOS, plus bad uploads | Set A, a blank grey photo, fake files, and a real iPhone HEIC from the team |
| test_3_bad_photos.py (8 tests) | The app doesn't crash on bad photos | IMG_20261203 changed by code (dark, blur, noise, tilt, covered, sideways, tiny) |
| test_4_known_bugs.py (5 tests) | One test for each main bug (BUG-01, 02, 04, 05, 10) | Set A, plus a copy of the project folders for BUG-02 |

Checks (scripts/ folder):

| Check | What it checks | Photos used |
|---|---|---|
| check_1_ai_vs_hand_boxes.py | AI boxes against my hand-drawn boxes, and different confidence thresholds | Set A |
| check_2_counts_and_sos.py | App facings and SOS against my manual count | Set A |
| check_3_bad_photos.py | Accuracy on 12 changed versions of each photo | Set A |
| check_4_team_photos.py | Normal, occluded, low light and low quality | Set B (all 183 photos) and set C |
| check_5_compare_models.py | The 3 best.pt files Keanu shared | Set A |
| check_6_final_folder.py | Does /analyze work in the final folder layout? | One photo from set A |

A box counts as correct when it overlaps my box by at least 50% (IoU 0.5) and has the right product name. It counts as found when it overlaps but the name might be wrong.

Everything runs with one command: python run_all.py

## 4. Results

### 4.1 Automated tests

34 tests: 29 passed, 5 XFAIL, 0 failed. The 5 XFAIL are known bugs from bug_log.md, and I checked that each one fails because of the bug and not because of a mistake in the test.

I also ran the other members' own tests. Bryan's 7 all pass. Ryan's 80 give 78 passes with his temporary engine and 76 with Bryan's engine. The failures are tests written for an older model (BUG-06) and one that needs Joshua's web folder (BUG-07).

### 4.2 The maths is correct

Every hand-calculated case matched. For example, on IMG_6422 Kellogg's has 5 of 7 facings, which is 71.43%, and Nestle has 2 of 7, which is 28.57%. Edge cases also worked: an empty shelf, unknown products, and bad input.

Bryan's engine and Ryan's stand-in gave the same answer on all 300 random shelves. Two people wrote them separately, so this is a good sign the maths is right. When I recalculated every SOS the API returned by hand, there were 0 mismatches.

So if the app shows a wrong SOS, the cause is the AI's detections, not the calculation.

### 4.3 AI accuracy on set A

| Photo | Products | Found | Correct name | Real SOS | App SOS |
|---|---|---|---|---|---|
| IMG_20261203 | 7 | 7 | 7 | Nestle 100% | Nestle 100% |
| IMG_6422 | 7 | 7 | 1 | Kellogg's 71.43%, Nestle 28.57% | Nestle 71.43%, Other 28.57% |

The model finds every product, but on the Kellogg's shelf it names 6 of 7 wrong. Over both photos, 8 of 14 are correct (57%). The total count is still right (14), so the mistake only shows when you compare brands.

Confidence threshold: from 0.25 to 0.45 nothing changes. At 0.5 the 4 Honey Stars disappear because their confidence is only 0.46 to 0.49. The current 0.35 is the right setting.

### 4.4 Bad photo conditions (set A)

| Condition | Products found | Correct name |
|---|---|---|
| Original | 100% | 57% |
| Warm light, heavy JPEG, resized to 2000 px, 5 degree tilt | 86 to 100% | 57% |
| Overexposed, low resolution | 64 to 100% | 50% |
| Part of the boxes covered | 86% | 43% |
| Low contrast, noise | 43 to 86% | 29% |
| Dark | 93% | 21% |
| Small blur | 29% | 14% |
| Strong blur | 0% | 0% |

Colour changes and compression are fine. Darkness and blur are a big problem. Even a small blur removes most of the products (BUG-10).

### 4.5 Which best.pt to use

I tested all 3 model files Keanu shared on set A. The 8 Dec model found 79% of products but named only 7% correctly. The 1-class box detector from 11 Dec finds products but can't tell brands apart, so it can't be used for SOS. The 10 Dec model is the best one: 100% found and 57% named correctly. That's the one in the backend now.

Its saved training scores say recall 1.00, but my test says 0.57, so the report should use my numbers (ISSUE-11).

### 4.6 Team photos (sets B and C)

On the 57 normal photos the model made 688 boxes, and 93% of them were labelled Honey Stars. It never labelled anything as a Kellogg's product. That's why SOS comes out as almost 100% Nestle on every shelf.

Box-by-box check on set C:

| Photos | Products | Found | Correct name |
|---|---|---|---|
| Real normal (6) | 56 | 93% | 46% |
| Heagan/Richie original store photos (5) | 101 | 83% | 9% |
| Real occluded (3) | 71 | 34% | 6% |
| AI-generated occluded (1) | 32 | 13% | 0% |

Low light and low quality, compared with the same normal photo:

| Condition | Boxes (normal had 688) | Photos with no boxes | Lost |
|---|---|---|---|
| Low light | 224 | 26 of 57 | 68% |
| Low quality | 162 | 30 of 57 | 77% |

What I took from this:
- The model works best on real photos of Nestle shelves (001 got 3 of 3, 007 got 7 of 7)
- On the busy Heagan/Richie subset with many catalog gaps, it does much worse
- On occluded photos it misses most of the products that are still visible, not just the hidden ones. So the low score is mostly the model's general weakness. Comparing oliver_occluded_08 (person at the edge, 11 boxes) with 07 (person in the middle, 7 boxes) shows the extra loss from blocking
- Dark and low-quality photos lose most detections, and about half of those photos end up with no boxes at all

Example pictures are in test_results/team_photos/examples/.

### 4.7 Integration and speed

With the current folders (02 and 03), Bryan's engine works inside Ryan's backend. In the final folder layout (06_Final_Integrated_Project), /analyze breaks with error 500 (BUG-02). The backend also still defaults to Ryan's temporary engine (BUG-04).

Other checks passed: the model's classes match the SKU catalog (18 and 18), the same photo always gives the same answer, and bad uploads (empty file, not a photo, HEIC, over 10 MB) get clear error messages.

Each photo gets an answer in well under a second on a normal CPU (test_2 checks that it stays under 5 seconds), which is fast enough for the demo. Resizing photos to 2000 px before upload keeps the same accuracy (check_3) and makes uploads much smaller.

## 5. Bugs

There are 13 entries in bug_log.md: 1 critical, 4 high, 6 medium and 2 low. Keanu has the model problems (BUG-01, 05, 09, 10, ISSUE-11). Ryan has the backend ones (BUG-02, 03, 04, 06, 07, 08). Joshua has the photo format issue (ISSUE-12). ISSUE-13, about the test photos, is for the whole team.

## 6. Limits of this testing

- Only 2 photos have exact hand-drawn boxes. 15 more have manual counts. That's enough to show the problems clearly, but not enough for exact accuracy numbers. Keanu's test split would make this stronger.
- The old grouping was based on an incorrect provenance assumption. The Heagan/Richie subset consists of original store photos, but its views are related and cannot be counted as independent test families.
- The dark, blurry and low-quality photos were made with code, not taken in a store.
- I don't know if any of the test photos were used in training. If they were, real accuracy would be even lower.
- I didn't test the mobile app itself, only the API it uses.

## 7. Conclusion

The software side works well. The backend handles uploads and errors properly, Bryan's maths is correct, and it is fast. Before the final build, Ryan needs to fix two small things: the final folder layout (BUG-02) and the default engine (BUG-04).

The AI model is the weak part. On real photos it finds about 93% of the products but names only about half of them correctly. On the team photos it calls almost everything Honey Stars and never says Kellogg's, so the SOS is wrong. It also loses most products in dark or blurry photos.

Next step: Keanu checks the training labels, adds more varied photos and retrains. Then I run python run_all.py again and compare the old and new model.

# 04_Oliver_Testing_Validation

Testing and validation for ShelfAI (Member 4, Oliver).

The backend now uses Keanu's new 43-class model (19 Dec). The first part of the report and bug log describe the old 18-class model I tested on 14 and 15 December. The re-test with the new model is in section 8 of `validation_report/final_testing_report.md` and in the "Status on 19 Dec" lines of `validation_report/bug_log.md`.

```
04_Oliver_Testing_Validation/
├── run_all.py           run this to do everything
├── test_images/         photos used for testing
├── ground_truth/        the correct answers (what is really on each shelf)
├── tests/               34 automated tests
├── scripts/             6 checks that compare the AI with the correct answers
├── test_results/        everything the tests and checks produce
└── validation_report/   final testing report and bug log
```

## How to run

Install Ryan's backend packages into your own virtual environment (`python -m pip install -r ../02_Ryan_Backend/requirements.txt`). The model and its catalog are already in `02_Ryan_Backend/models/`. Then:

```
cd 04_Oliver_Testing_Validation
python run_all.py
```

It takes about 3 to 5 minutes. Then open `test_results/SUMMARY.md`.

To also compare the old and the new model: `python run_all.py ..\02_Ryan_Backend\models\best_18class_old.pt ..\02_Ryan_Backend\models\best.pt`. Each model is tested with its own settings and product list.

## tests/

| File | What it tests |
|---|---|
| conftest.py | setup: starts the backend once so the tests can send it photos |
| test_1_sos_maths.py | Bryan's facing and SOS maths vs my hand calculations (10 tests) |
| test_2_app.py | sending photos to the app like a phone would, and bad uploads (11 tests) |
| test_3_bad_photos.py | the app doesn't crash on dark, blurry, tilted or covered photos (8 tests) |
| test_4_known_bugs.py | five regression checks; only the unresolved identity target remains xfail |

## scripts/

| File | What it does | Results in test_results/ |
|---|---|---|
| check_1_ai_vs_hand_boxes.py | AI boxes vs my hand-drawn boxes | ai_vs_hand_boxes/ |
| check_2_counts_and_sos.py | app's counts and SOS vs my manual count | counts_and_sos/ |
| check_3_bad_photos.py | how accurate the AI stays on bad photos | bad_photos/ |
| check_4_team_photos.py | team photos: normal, occluded, low light, low quality | team_photos/ |
| check_5_compare_models.py | compares several best.pt files | compare_models/ |
| check_6_final_folder.py | does /analyze work in 06_Final_Integrated_Project? | final_folder.txt |
| make_dark_and_low_quality_photos.py | makes the low_light and low_quality team photos | (saves into test_images/) |
| common.py | small helper functions the other files use | - |
| photo_effects.py | functions that make a photo dark, blurry, noisy and so on | - |

Each check saves a `results.md` to read, plus `.csv` files with the numbers.

## Other folders

- `test_images/labelled/`: the 2 photos with a hand-drawn box on every product
- `test_images/team_photos/`: normal, occluded, low_light, low_quality, plus 2 iPhone HEIC files
- `ground_truth/`: hand-drawn boxes and counts (see `ground_truth/README.md`)
- `validation_report/`: `final_testing_report.md` and `bug_log.md`

## Test output

- passed: works
- XFAIL: a known bug, expected to fail until it is fixed
- XPASS: a test marked xfail has started passing; review its marker and update the bug status
- failed: something new broke

# ShelfAI current validation status — 2026-12-17

## System under test

The source backend in Folder 02 uses the selected experimental 43-class `seed2026_800 / best` YOLO11s weights, `imgsz=800`, default confidence `0.50`, IoU `0.45`, and Bryan's analytics engine. The responsive browser client is served by the backend. The 14-15 December [final_testing_report.md](final_testing_report.md) and [bug_log.md](bug_log.md) describe the former 18-class model and remain historical records, not current accuracy claims.

The user confirmed that `heagan_*` and `richie_*` are original store photos. The `source` fields in the manual-count and archived AI-review CSVs now reflect that confirmation. This does **not** make related shelf views independent test families. The archived `team_photos_ai_review.csv` records old-model boxes and still has `verified_by_human=no`; it was not relabeled as current ground truth.

## Functional and diagnostic checks

| Check | Current result | Evidence and limit |
|---|---|---|
| Folder 04 automated suite | 33 passed, 1 expected failure | The remaining expected failure is the 80% identity target on two old hand-labeled photos. The portable YAML path check now passes. |
| Source and assembled `/analyze` | HTTP 200 in both layouts | [Final folder check](../test_results/final_folder.txt); verifies integration, not accuracy. |
| SOS calculation | No arithmetic mismatches on checked responses | [Manual comparison](../test_results/counts_and_sos/results.md); SOS can still be wrong when detections are wrong. |
| Two hand-labeled photos, active default 0.50 | 9/14 fronts localized and correctly named | [Box comparison](../test_results/ai_vs_hand_boxes/results.md). Both photos were inspected during development; one contains an unsupported KitKat identity. |
| Eleven manually counted normal photos | 61.1% of facings counted under the right SKU name | [Team photo check](../test_results/team_photos/results.md). Count-based diagnostic without fresh per-box review; related photos and old hand counts. |
| Frozen 61-photo rebuild, Richie validation family | 447/697 correct identities across all targets; 16.1% count error | [Model evaluation](../../01_Keanu_AI_Dataset_Training/evaluation/full_review/RESULTS.md). Related validation views, not an independent release estimate. |
| Historical three-photo test family | 10/18 correct identities; 38.9% count error | Same model evaluation; this family has already been inspected during development. |

The Folder 04 scripts now map the old 18-class hand labels and brand-prefixed manual-count keys to the active model's short SKU keys. Their old box-review table is labeled archived; it is not a fresh review of 43-class predictions. The `heagan_*` and `richie_*` photo provenance correction changes grouping descriptions, not old counts.

The repository-wide `check_project.ps1` also passed 80 backend tests, 7 analytics tests, the Folder 04 suite, browser logic, assembly, and integrated UI/model/analytics smoke test. Its overall exit remains nonzero solely because the strict source inventory check detects the eight new photos without complete scene annotations. This is a data-coverage gate, not a backend startup failure.

## Open release requirements

The active model has 43 supported classes out of a 51-identity catalog. Eight identities lack training support, and some older fronts remain unresolved. The user accepted 86 selected product crops from six new original photos, recorded in [Folder 01's intake](../../01_Keanu_AI_Dataset_Training/evaluation/full_review/NEW_PHOTO_INTAKE.md); the isolated crop-trained candidate worsened validation identity and SOS metrics and was not promoted. Full scene annotations for the eight new photos are incomplete. There is no untouched, unrelated photo family with complete verified labels for a final release test.

The release criteria remain at least 90% identity precision and all-product recall, at most 10% count error, and at most 5 percentage points brand SOS mean absolute error on varied independent real photos. **These criteria are not met or not yet measurable as final generalization claims.** Functional test success and user-approved crop labels do not certify the model.

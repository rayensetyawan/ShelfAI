# Accuracy improvement trials, 2026-12-17

The active 43-class model and backend were **not replaced**. All new experiments were isolated from the active weights. Eight user-confirmed original store photos were added after the frozen 61-photo review. The first fine-tune used no new photos; the later crop trial used provisional crops from six new photos. Neither trial changed the frozen validation family.

## Inference search on the frozen validation family

Tested image sizes 960 and 1280, with and without test-time augmentation where configured, and confidence values 0.10 to 0.70 in 0.05 steps. The active 800-pixel model at 0.50 confidence had supported identity F1 **0.813**, count absolute error **16.1%**, and brand SOS MAE on complete scenes **5.62 points**. The best new setting subject to count error <=10% was 960 pixels / no augmentation / 0.35 confidence: F1 **0.788**, count error **9.3%**, SOS MAE **6.13 points**. It trades away identity and SOS accuracy for a smaller count error, so it was not promoted. Full per-setting results: [inference sweep](../../training/full_rebuild/inference_sweep/results.json).

## Isolated low-learning-rate fine-tune

Started from the selected checkpoint and trained for 20 epochs on the same frozen training split, with no new images or classes. Validation mAP50 rose slightly, but task metrics worsened. At 0.50 confidence, supported identity F1 changed **0.813 -> 0.795**, count error **16.1% -> 17.2%**, and SOS MAE **5.62 -> 6.28 points**. With the predeclared rule of maximizing F1 subject to <=10% count error, the active model scored **0.790 F1** at 0.30 confidence versus **0.760** for the fine-tune. The trial was rejected. See [validation comparison](../../training/full_rebuild/runs/finetune_low_lr_800/validation_comparison.json).

## New-photo diagnostic

One new store photo has a provisional AI visual review of 12 clear front facings, kept outside training and model selection. The active model at 0.50 confidence produced 7 detections: **7/12 correct identities**, **5 missed fronts**, and count error **5/12**. At 0.05 confidence it localized all 12 but produced 14 boxes, only 9 with correct identities. Lowering confidence alone is therefore not an accuracy fix. The boxes are in [the provisional annotation](../new_photo_diagnostic/12_30_24_2.json) and [preview](../new_photo_diagnostic/provisional_truth_preview.jpg); these are not independently human-verified ground truth.

## Isolated new-store crop trial

From six confirmed original photos, 86 visually clear package crops were provisionally reviewed and selected. The user subsequently confirmed that they inspected and accepted all 86 selected crop labels, recorded in the [review queue](../../training/full_rebuild/new_crops_v1/human_review_queue.csv) and [confirmation](../../training/full_rebuild/new_crops_v1/human_review_confirmation.json). The selection is in [reviewed crop selection](../new_photo_diagnostic/reviewed_crop_selection.json), with a [contact sheet](../../training/full_rebuild/new_crops_v1/crop_review.jpg). The source photos have partial annotations, so only crops and 16 derivative composites entered the isolated training dataset. The seventh photo was reserved for the diagnostic above; the eighth remains unreviewed. All eight photos appear to come from one session, so the diagnostic is not an independent test of this trial.

The crop trial started from the active checkpoint and stopped after 11 epochs. At the same 0.50 confidence on the frozen Richie validation family, supported identity F1 changed **0.813 -> 0.793**, count error **16.1% -> 20.8%**, and brand SOS MAE **5.62 -> 6.98 points**. Under the predeclared selection rule of maximum F1 with count error <=10%, active scored **0.790 F1** at 0.30 confidence, versus **0.763** for the trial at 0.15; the trial count error was 7.6% but SOS MAE rose from 5.36 to 7.04 points. On the related provisional diagnostic photo at 0.50, correct identities improved from **7/12 to 9/12**, but the session overlap and provisional labels make that only a diagnostic observation, not evidence of generalization. The trial was rejected and its weights remain isolated. See [validation comparison](../../training/full_rebuild/new_crops_v1/runs/new_store_crops_800/validation_comparison.json) and [provisional diagnostic](../new_photo_diagnostic/new_crop_trial_provisional.json).

## Limiting factor

The validation family has 515 fronts with classes supported by training out of 697 total fronts. Because the current model has no output class for eight catalog identities and 106 fronts remain unresolved, the **maximum possible measured all-product recall lower bound is 515/697 = 73.9%**, even with perfect detection of every supported front. More epochs, higher image resolution, or confidence tuning cannot make that metric reach the 90% release target. The 25 validation images are one related family; the historical three-photo test family has been inspected during development and is not an independent release test.

Next work is to complete scene annotations and reserve a separate unrelated shelf family for final testing. Photo groups must not cross training, validation, or test. The current 61-photo experiment and its metrics remain frozen.

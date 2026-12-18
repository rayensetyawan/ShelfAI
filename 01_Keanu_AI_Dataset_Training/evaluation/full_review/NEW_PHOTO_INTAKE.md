# New photo intake, 2026-12-17

Eight JPEG files were added to `dataset/images` after the 61-photo rebuild review. The user confirmed on 2026-12-17 that these are original store photos and may be used for training **after label review**. They are **not** in the frozen reviewed annotation manifest or its reported evaluation. Six photos supplied 86 selected product crops to an isolated, rejected training trial; the user later confirmed that they checked and accepted all 86 crop labels. No partially annotated full shelf image was used as a complete training scene. `training/check_rebuild.py` correctly fails with `Manifest does not cover exact source inventory` because these eight files lack complete scene review. This does not invalidate the frozen 61-photo evaluation; it blocks claiming that the current directory has complete review coverage.

SHA-256 hashes, dimensions and a provisional same-session group are recorded in the [intake CSV](../new_photo_diagnostic/intake.csv). One photo has a [provisional 12-front annotation](../new_photo_diagnostic/12_30_24_2.json) for diagnostics only. Six photos have accepted partial crop review, recorded in the [selection file](../new_photo_diagnostic/reviewed_crop_selection.json), [review sheet](../../training/full_rebuild/new_crops_v1/crop_review.jpg), and [user confirmation](../../training/full_rebuild/new_crops_v1/human_review_confirmation.json). One photo remains unreviewed. The diagnostic annotation is not human-verified ground truth. The diagnostic photo and crop sources share a session, so comparing trial predictions on it would not establish independent accuracy.

The [human review queue](../../training/full_rebuild/new_crops_v1/human_review_queue.csv) has one row for each of the 86 crops in the contact sheet, in reading order. All 86 `human_decision` fields are `accept`, based on the user's explicit confirmation that they checked the sheet and accepted it. This queue does not cover every visible facing in each full photo.

- `WhatsApp Image 2026-12-17 at 12.30.23 AM (1).jpeg`
- `WhatsApp Image 2026-12-17 at 12.30.23 AM (2).jpeg`
- `WhatsApp Image 2026-12-17 at 12.30.23 AM.jpeg`
- `WhatsApp Image 2026-12-17 at 12.30.24 AM (1).jpeg`
- `WhatsApp Image 2026-12-17 at 12.30.24 AM (2).jpeg`
- `WhatsApp Image 2026-12-17 at 12.30.24 AM (3).jpeg`
- `WhatsApp Image 2026-12-17 at 12.30.24 AM.jpeg`
- `WhatsApp Image 2026-12-17 at 12.30.25 AM.jpeg`

Next: complete shelf annotations, resolve unsupported classes, then use unrelated photo groups for training, validation and an untouched final test. Do not invent labels to make the integrity check pass.

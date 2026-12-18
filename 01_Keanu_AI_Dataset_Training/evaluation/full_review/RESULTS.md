# Completed rebuild and diagnostic evaluation

The annotation, training, model selection and diagnostic evaluation workflow for the frozen 61-photo dataset is complete. **The selected 43-class model is now the backend default, but remains experimental; reliability is not certified.** Later crop experiments did not replace these active weights.

All 61 source photos were reviewed at box level: 1515 resolved product fronts and 529 unresolved identities. Original photo SHA-256 hashes match the pre-rebuild audit. User-confirmed store-photo provenance is retained for Heagan and Richie; the Rak image remains unverified.

The catalog has 51 brand/variant identities, not package-size-specific SKUs. The model has 43 classes with actual training examples. 8 other catalog identities have no training support under the grouped split.

## Training and selection

33 source images supply training crops; 25 Richie images form one related validation family; Bell, IMG_6421 and IMG_6422 form one historical test family. Heagan and the December 3 shelf photos are grouped together. All 61 images participate in review and evaluation; holdout photos are deliberately not used for fitting.

Training uses all 906 resolved training crops, 7 fully resolved source scenes, and 128 balanced composite augmentations. Unresolved regions never become guessed identities, and partially resolved scenes are not exported as complete training backgrounds. Composites are not new independent store photos.

Both YOLO11s trials started from generic COCO weights, not an old ShelfAI model. Seeds 42 / 2026 use 640 / 800 input resolution, up to 80 epochs and early stopping. Best/last checkpoints and confidence thresholds 0.15, 0.25, 0.35 and 0.50 are compared using validation identity F1 only.

Selected: **seed2026_800 / best**, confidence **0.5**, image size **800**. Test predictions were computed after this choice was saved.

## Measured results

| Split | Correct / all target fronts | Identity precision lower bound | Supported identity recall | All-product identity recall lower bound | Count absolute error |
|---|---:|---:|---:|---:|---:|
| val | 447 / 697 | 76.4% | 86.8% | 64.1% | 16.1% |
| test | 10 / 18 | 76.9% | 58.8% | 55.6% | 38.9% |

Identity requires the correct class and IoU >= 0.50 with one-to-one matching. Precision includes all predictions in its denominator: predictions on unresolved identities are unverified, not counted as correct. Supported recall excludes identities absent from training; all-product recall includes unsupported and unresolved fronts. Count error is the sum of absolute per-image count differences divided by all annotated fronts.

YOLO validation mAP omits unresolved and unsupported targets from its labels; it is a diagnostic on labelled supported identities, not whole-shelf accuracy. Training-set results are resubstitution diagnostics only.

### Historical test detail

| Photo | Correct / all fronts | Predictions | Count error | Brand SOS MAE |
|---|---:|---:|---:|---:|
| Bell.jpg | 1 / 3 | 4 | 1 | 25.0 pp |
| IMG_6421.jpg | 7 / 8 | 7 | 1 | 0.0 pp |
| IMG_6422.jpg | 2 / 7 | 2 | 5 | 28.6 pp |

## Reliability limits and unresolved work

Release targets are >=90% identity precision and all-product recall, <=10% count error, and <=5 percentage points brand share MAE on varied independent real photos. This dataset has only one related validation family and one three-photo historical test family. It cannot establish deployment reliability, even if a small diagnostic exceeds those thresholds.

AI visual review is not independent human verification. Conflicting brand text, unclear variants and weak examples remain recorded explicitly. Several supported identities have only one or two training examples. Training longer cannot establish the true identity of an unreadable or contradictory package.

Unsupported catalog identities: kitkat, fitness_honey_almond, corn_flakes_less_sugar, nestle_cheerios_5_grains, quaker_oat_crunch, nestle_gofree, kelloggs_nutri_grain, nestle_cheerios_whole_oats.

The remaining uncertainty is identity verification and independent performance evidence, not an unfinished training job. Do not use this model for unattended SKU decisions or brand-share reporting without review.

## Review and reproducibility

- [Interactive local review](review.html): all 61 annotations, predictions, split and unresolved counts.
- [Coverage CSV](coverage.csv): every image, status and source hash.
- [Evaluation JSON](../../training/full_rebuild/evaluation.json): every known miss, unverified prediction and per-class result.
- [Selection JSON](../../training/full_rebuild/selection.json): all validation candidates.
- [Verification JSON](../../training/full_rebuild/verification.json): leakage, geometry and mapping checks.
- [Model config](../../models/model_config.json): matching weights/catalog/config.

Commands from repository root:

```powershell
& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/check_rebuild.py
& 01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe 01_Keanu_AI_Dataset_Training/training/report_rebuild.py
```

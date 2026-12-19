# Team photos, active 43-class model

## A. What the AI outputs

| set | photos | ai_boxes | photos_with_no_boxes | called_honey_stars_% | kelloggs_boxes |
|---|---|---|---|---|---|
| normal | 57 | 1625 | 0 | 10.4 | 625 |
| low_light | 57 | 963 | 1 | 6.1 | 253 |
| low_quality | 57 | 1380 | 0 | 12.4 | 492 |
| occluded | 12 | 261 | 0 | 18.8 | 57 |

## B. Low light / low quality vs the same normal photo

| set | boxes_on_normal_photos | still_found_same_name_% | found_but_name_changed_% | lost_% |
|---|---|---|---|---|
| low_light | 1625 | 46.2 | 6.8 | 47.0 |
| low_quality | 1625 | 77.6 | 2.6 | 19.8 |

## C. Archived 18-class box review (not rerun for this model; human verification flags remain no)

| set | photos | products | found_% | correct_% |
|---|---|---|---|---|
| normal | real (11) | 157 | 86.6 | 22.3 |
| occluded | real (3) | 71 | 33.8 | 5.6 |
| occluded | ai_generated (1) | 32 | 12.5 | 0.0 |

## D. AI counts vs manual counts (box positions not checked)

| set | photos | products | counted_under_right_name_% |
|---|---|---|---|
| normal | real (11) | 157 | 61.1 |
| normal | all (11) | 157 | 61.1 |
| low_light | real (11) | 157 | 40.8 |
| low_light | all (11) | 157 | 40.8 |
| low_quality | real (11) | 157 | 61.8 |
| low_quality | all (11) | 157 | 61.8 |
| occluded | real (3) | 71 | 85.9 |
| occluded | ai_generated (1) | 32 | 50.0 |
| occluded | all (4) | 103 | 74.8 |

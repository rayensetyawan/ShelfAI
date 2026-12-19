# AI vs hand-drawn boxes

## Total

| products | ai_boxes | found | correct | found_% | correct_% |
|---|---|---|---|---|---|
| 14 | 9 | 9 | 9 | 64.3 | 64.3 |

## Total, only photos Keanu did not train on (fair test)

| products | ai_boxes | found | correct | found_% | correct_% |
|---|---|---|---|---|---|
| 7 | 2 | 2 | 2 | 28.6 | 28.6 |

## Per photo

| photo | keanu_used_it_for | products | ai_boxes | found | correct | real_sos | ai_sos |
|---|---|---|---|---|---|---|---|
| IMG_20261203_194659.jpg | training | 7 | 7 | 7 | 7 | Nestle 100.0% | Nestle 100.0% |
| IMG_6422.jpg | test | 7 | 2 | 2 | 2 | Kellogg's 71.43%, Nestle 28.57% | Kellogg's 100.0% |

## Mistakes

| photo | mistake | real_product | ai_said | confidence |
|---|---|---|---|---|
| IMG_6422.jpg | missed | milo | - | - |
| IMG_6422.jpg | missed | kitkat | - | - |
| IMG_6422.jpg | missed | corn_flakes | - | - |
| IMG_6422.jpg | missed | corn_flakes | - | - |
| IMG_6422.jpg | missed | corn_flakes | - | - |

## Confidence threshold

| threshold | ai_boxes | found_% | correct_% |
|---|---|---|---|
| 0.25 | 15 | 85.7 | 85.7 |
| 0.3 | 15 | 85.7 | 85.7 |
| 0.35 | 14 | 85.7 | 85.7 |
| 0.4 | 12 | 85.7 | 85.7 |
| 0.45 | 10 | 71.4 | 71.4 |
| 0.5 | 9 | 64.3 | 64.3 |
| 0.6 | 9 | 64.3 | 64.3 |
| 0.7 | 9 | 64.3 | 64.3 |

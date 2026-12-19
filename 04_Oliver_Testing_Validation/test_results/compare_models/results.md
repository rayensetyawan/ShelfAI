# Model comparison

| model | classes | conf | imgsz | products | found_% | correct_% | correct_%_not_trained_on |
|---|---|---|---|---|---|---|---|
| best_18class_old.pt | 18 | 0.35 | 640 | 14 | 100.0 | 57.1 | 14.3 |
| best.pt | 43 | 0.5 | 800 | 14 | 64.3 | 64.3 | 28.6 |

Each model uses its own confidence, image size and product list.
correct_%_not_trained_on only counts the labelled photos Keanu did not train on.

A model with 1 class (like 'cereal_product') can find boxes but can't name products, so its correct_% is 0.

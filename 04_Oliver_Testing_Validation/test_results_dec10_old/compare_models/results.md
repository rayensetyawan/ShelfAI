# Model comparison

| model | classes | products | found_% | correct_% |
|---|---|---|---|---|
| box1_dec11.pt | 1 | 14 | 92.9 | 0.0 |
| sku18_dec08_ep63.pt | 18 | 14 | 78.6 | 7.1 |
| sku18_dec10.pt | 18 | 14 | 100.0 | 57.1 |

A model with 1 class (like 'cereal_product') can find boxes but can't name products, so its correct_% is 0.

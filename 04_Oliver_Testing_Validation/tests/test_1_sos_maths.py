# test_1_sos_maths.py
# Tests Bryan's facing count and Share of Shelf (SOS) maths.
# No photos and no AI here: I type in a list of products and check the answer
# against what I worked out by hand.
#
# SOS = brand facings / all facings * 100

import random

import pytest

import common
from analytics_engine import BryanEngine          # Bryan's engine
from app.config import Settings                     # Ryan's settings
from app.schemas import BoundingBoxPixels, InferenceResult, RawDetection
from schema import AnalyticsError

# Resolve current IDs by SKU key. The historical 18-class IDs are different.
IDS = {name: class_id for class_id, name in common.NAMES.items()}
MILO, HONEY_STARS, TRIX = (IDS[name] for name in ("milo", "honey_stars", "trix"))
FROSTIES, FROOT_LOOPS, CORN_FLAKES = (IDS[name] for name in ("frosties", "froot_loops", "corn_flakes"))
OTHER = max(common.NAMES) + 1  # synthetic unknown class named other_cereal below
UNKNOWN = OTHER + 1


def shelf(class_ids):
    # Make a fake AI result: one box per class id, next to each other
    boxes = []
    x = 10
    for class_id in class_ids:
        name = "other_cereal" if class_id == OTHER else common.NAMES.get(class_id, "new_product")
        boxes.append(RawDetection(class_id=class_id, class_name=name, confidence=0.8,
                                  bbox=BoundingBoxPixels(x1=x, y1=20, x2=x + 100, y2=220)))
        x += 110
    return InferenceResult(width=5000, height=1000, detections=boxes)


def sos(class_ids, include_other=True):
    # Run Bryan's engine and return {"Nestle": 71.43, ...} plus the total facings
    report = BryanEngine().analyze(shelf(class_ids), Settings(include_other_cereal=include_other), 0.35)
    result = {}
    for brand in report.brand_distribution:
        result[brand.brand] = brand.sos_percentage
    return result, report.summary.total_facings


def test_honey_stars_and_milo_shelf():
    # Photo IMG_20261203: 4 Honey Stars + 3 Milo = 7, all Nestle -> 7/7 = 100 %
    result, total = sos([HONEY_STARS] * 4 + [MILO] * 3)
    assert total == 7
    assert result == {"Nestle": 100.0}


def test_kelloggs_shelf():
    # The current model has no KitKat class, so use Trix for the second Nestle front.
    # Kellogg's = 2 + 3 = 5 -> 5/7 = 71.43 %; Nestle = 1 + 1 = 2 -> 2/7 = 28.57 %.
    result, total = sos([MILO, FROOT_LOOPS, FROOT_LOOPS, TRIX, CORN_FLAKES, CORN_FLAKES, CORN_FLAKES])
    assert total == 7
    assert result == {"Kellogg's": 71.43, "Nestle": 28.57}


def test_other_cereal_counted():
    # Other is a synthetic unknown detection, since the active model has no other_cereal class.
    result, total = sos([MILO, MILO, HONEY_STARS, FROSTIES, FROOT_LOOPS, OTHER])
    assert total == 6
    assert result == {"Nestle": 50.0, "Kellogg's": 33.33, "Unknown": 16.67}


def test_other_cereal_left_out():
    # Same shelf, but "other" is not counted: Nestle 3, Kellogg's 2 = 5 -> 60 %, 40 %
    result, total = sos([MILO, MILO, HONEY_STARS, FROSTIES, FROOT_LOOPS, OTHER], include_other=False)
    assert total == 5
    assert result == {"Nestle": 60.0, "Kellogg's": 40.0}


def test_all_current_products_once():
    # One detection per active class must produce the catalog's brand distribution.
    class_ids = sorted(common.NAMES)
    result, total = sos(class_ids)
    assert total == len(class_ids) == 43
    expected_counts = {}
    for class_id in class_ids:
        brand = common.brand_of(common.NAMES[class_id])
        expected_counts[brand] = expected_counts.get(brand, 0) + 1
    assert result == {brand: round(count / total * 100, 2) for brand, count in expected_counts.items()}


def test_empty_shelf():
    # No products -> 0 facings, no brands, and no crash
    result, total = sos([])
    assert total == 0
    assert result == {}


def test_unknown_product():
    # A product the catalog doesn't know gets brand "Unknown".
    result, total = sos([UNKNOWN, MILO])
    assert result == {"Nestle": 50.0, "Unknown": 50.0}


def test_bad_input_gives_clear_error():
    # Nothing at all, or a confidence above 1.0, must give Bryan's AnalyticsError (not a crash)
    with pytest.raises(AnalyticsError):
        BryanEngine().analyze(None)
    with pytest.raises(AnalyticsError):
        BryanEngine().analyze(shelf([MILO]), Settings(), 1.5)


def test_bryan_and_ryan_engines_agree_on_300_random_shelves():
    # Ryan wrote a stand-in engine and Bryan wrote the real one, separately.
    # If both give the same answer on 300 random shelves, the maths is very likely right.
    from app.services.analytics_standin import TemporaryStandInEngine
    random.seed(1)  # same random shelves every run
    for _ in range(300):
        class_ids = [random.choice(tuple(common.NAMES)) for _ in range(random.randint(0, 30))]
        bryan = BryanEngine().analyze(shelf(class_ids), Settings(), 0.35)
        ryan = TemporaryStandInEngine().analyze(shelf(class_ids), Settings(), 0.35)
        assert bryan.model_dump() == ryan.model_dump()


def test_sos_always_adds_up_to_100():
    # Each brand percentage is rounded to two decimals, so the sum can drift by
    # up to half a cent per brand.
    random.seed(2)
    for _ in range(300):
        class_ids = [random.choice(tuple(common.NAMES)) for _ in range(random.randint(1, 30))]
        result, total = sos(class_ids)
        assert total == len(class_ids)
        assert abs(sum(result.values()) - 100) <= len(result) * 0.005 + 1e-9

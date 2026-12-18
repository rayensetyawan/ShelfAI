"""Maths tests for the temporary stand-in analytics engine (no model needed).
Expected numbers are calculated BY HAND in the comments, not by the code under test."""

from __future__ import annotations

import pytest

from app.config import Settings
from app.schemas import BoundingBoxPixels, InferenceResult, RawDetection
from app.services.analytics_interface import AnalyticsEngine, AnalyticsError, get_analytics_engine
from app.services.analytics_standin import TemporaryStandInEngine
from app.services.inference import load_catalog

# A tiny catalog written by hand (so the expected numbers do not depend on the real file)
CATALOG = {
    2: {"sku_key": "nestle_milo", "brand": "Nestle", "product_name": "Milo Cereal"},
    4: {"sku_key": "nestle_honey_stars", "brand": "Nestle", "product_name": "Honey Stars"},
    9: {"sku_key": "kelloggs_frosties", "brand": "Kellogg's", "product_name": "Frosties"},
    17: {"sku_key": "other_cereal", "brand": "Other", "product_name": "Other Cereal"},
}
NAMES = {2: "nestle_milo", 4: "nestle_honey_stars", 9: "kelloggs_frosties", 17: "other_cereal"}


def det(class_id, conf, box=(100, 50, 200, 250), name=None) -> RawDetection:
    x1, y1, x2, y2 = box
    return RawDetection(
        class_id=class_id,
        class_name=name or NAMES[class_id],
        confidence=conf,
        bbox=BoundingBoxPixels(x1=x1, y1=y1, x2=x2, y2=y2),
    )


def infer(detections, width=1000, height=500) -> InferenceResult:
    return InferenceResult(width=width, height=height, detections=detections)


def run(detections, include_other=True, conf=0.35, width=1000, height=500):
    engine = TemporaryStandInEngine(catalog=CATALOG)
    settings = Settings(include_other_cereal=include_other)
    return engine.analyze(infer(detections, width, height), settings, conf)


# Scenario used in several tests: 6 normal detections
#   milo x3 (0.80, 0.60, 0.70)   frosties x2 (0.90, 0.50)   honey_stars x1 (0.75)
SIX = [det(2, 0.80), det(2, 0.60), det(2, 0.70), det(9, 0.90), det(9, 0.50), det(4, 0.75)]


# --------------------------------------------------------------------------- basic cases
def test_empty_detections():
    report = run([])
    assert report.summary.total_facings == 0
    assert report.summary.unique_skus_detected == 0
    assert report.summary.confidence_threshold_used == 0.35
    assert report.sku_counts == [] and report.brand_distribution == [] and report.detections == []


def test_one_detection():
    report = run([det(9, 0.9)])
    assert report.summary.total_facings == 1
    assert report.summary.unique_skus_detected == 1
    assert len(report.sku_counts) == 1
    sku = report.sku_counts[0]
    assert (sku.sku_key, sku.brand, sku.product_name, sku.count, sku.avg_confidence) == (
        "kelloggs_frosties", "Kellogg's", "Frosties", 1, 0.9,
    )
    assert report.brand_distribution[0].brand == "Kellogg's"
    assert report.brand_distribution[0].facing_count == 1
    assert report.brand_distribution[0].sos_percentage == 100.0


def test_several_skus_and_brands_by_hand():
    report = run(SIX)
    # total = 6 facings, 3 different SKUs
    assert report.summary.total_facings == 6
    assert report.summary.unique_skus_detected == 3
    # milo: 3 facings, avg (0.80+0.60+0.70)/3 = 0.7 ; frosties: 2, avg (0.90+0.50)/2 = 0.7 ; honey: 1, avg 0.75
    got = [(s.sku_key, s.count, s.avg_confidence) for s in report.sku_counts]
    assert got == [
        ("nestle_milo", 3, pytest.approx(0.7)),
        ("kelloggs_frosties", 2, pytest.approx(0.7)),
        ("nestle_honey_stars", 1, pytest.approx(0.75)),
    ]
    # Nestle = milo 3 + honey 1 = 4 of 6 = 66.67 % ; Kellogg's = 2 of 6 = 33.33 %
    brands = [(b.brand, b.facing_count, b.sos_percentage) for b in report.brand_distribution]
    assert brands == [("Nestle", 4, 66.67), ("Kellogg's", 2, 33.33)]


def test_sorting_ties_by_name():
    # one facing each of two SKUs -> equal counts -> alphabetical by sku_key / brand
    report = run([det(9, 0.5), det(2, 0.5)])
    assert [s.sku_key for s in report.sku_counts] == ["kelloggs_frosties", "nestle_milo"]
    assert [b.brand for b in report.brand_distribution] == ["Kellogg's", "Nestle"]


def test_avg_confidence_is_rounded_to_4_decimals():
    # (0.1234 + 0.1235 + 0.9) / 3 = 1.1469 / 3 = 0.3823
    report = run([det(2, 0.1234), det(2, 0.1235), det(2, 0.9)])
    assert report.sku_counts[0].avg_confidence == 0.3823
    # (0.6667 + 0.6668 + 0.6668) / 3 = 2.0003 / 3 = 0.666766... -> rounds UP to 0.6668
    report = run([det(2, 0.6667), det(2, 0.6668), det(2, 0.6668)])
    assert report.sku_counts[0].avg_confidence == 0.6668


def test_sos_rounded_to_2_decimals_and_not_forced_to_100():
    # three brands with 1 facing each: 33.33 + 33.33 + 33.33 = 99.99 (we do NOT force 100)
    cat = dict(CATALOG)
    cat[5] = {"sku_key": "x_sku", "brand": "X", "product_name": "X"}
    engine = TemporaryStandInEngine(catalog=cat)
    report = engine.analyze(
        infer([det(2, 0.5), det(9, 0.5), det(5, 0.5, name="x_sku")]), Settings(), 0.35
    )
    values = [b.sos_percentage for b in report.brand_distribution]
    assert values == [33.33, 33.33, 33.33]
    assert round(sum(values), 2) == 99.99


# --------------------------------------------------------------------------- other_cereal switch
OTHERS = SIX + [det(17, 0.40), det(17, 0.50)]


def test_other_cereal_included():
    report = run(OTHERS, include_other=True)
    # 8 facings: Nestle 4 = 50.0 %, Kellogg's 2 = 25.0 %, Other 2 = 25.0 %
    assert report.summary.total_facings == 8
    assert report.summary.unique_skus_detected == 4
    brands = [(b.brand, b.facing_count, b.sos_percentage) for b in report.brand_distribution]
    assert brands == [("Nestle", 4, 50.0), ("Kellogg's", 2, 25.0), ("Other", 2, 25.0)]
    assert all(d.counted for d in report.detections)
    assert len(report.detections) == 8


def test_other_cereal_excluded():
    report = run(OTHERS, include_other=False)
    # other_cereal is left out of the numbers (same as SIX) but still listed
    assert report.summary.total_facings == 6
    assert report.summary.unique_skus_detected == 3
    assert "other_cereal" not in [s.sku_key for s in report.sku_counts]
    assert [(b.brand, b.sos_percentage) for b in report.brand_distribution] == [("Nestle", 66.67), ("Kellogg's", 33.33)]
    assert len(report.detections) == 8  # still all listed
    flags = [d.counted for d in report.detections if d.class_name == "other_cereal"]
    assert flags == [False, False]
    assert all(d.counted for d in report.detections if d.class_name != "other_cereal")


def test_only_other_cereal_and_excluded_gives_zero_without_crash():
    report = run([det(17, 0.5)], include_other=False)
    assert report.summary.total_facings == 0
    assert report.sku_counts == [] and report.brand_distribution == []
    assert len(report.detections) == 1 and report.detections[0].counted is False


# --------------------------------------------------------------------------- unknown ids and brand text
def test_unknown_class_id_gets_unknown_brand():
    report = run([det(99, 0.6, name="mystery_box")])
    d = report.detections[0]
    assert (d.brand, d.product_name, d.sku_key, d.class_name) == ("Unknown", "mystery_box", "mystery_box", "mystery_box")
    assert report.summary.total_facings == 1
    assert report.brand_distribution[0].brand == "Unknown"
    assert report.brand_distribution[0].sos_percentage == 100.0


def test_real_catalog_keeps_apostrophe_in_kelloggs():
    real = load_catalog(Settings().sku_catalog_path)
    class_id = next(cid for cid, info in real.items() if info["brand"] == "Kellogg's")
    engine = TemporaryStandInEngine(catalog=real)
    report = engine.analyze(infer([det(class_id, 0.8, name=real[class_id]["sku_key"])]), Settings(), 0.35)
    assert report.brand_distribution[0].brand == "Kellogg's"
    assert report.sku_counts[0].brand == "Kellogg's"
    assert report.detections[0].brand == "Kellogg's"


# --------------------------------------------------------------------------- invariants
@pytest.mark.parametrize("detections", [[], SIX, OTHERS])
@pytest.mark.parametrize("include_other", [True, False])
def test_invariants(detections, include_other):
    report = run(detections, include_other=include_other)
    total = report.summary.total_facings
    assert sum(1 for d in report.detections if d.counted) == total
    assert sum(s.count for s in report.sku_counts) == total
    assert sum(b.facing_count for b in report.brand_distribution) == total
    assert all(0 <= b.sos_percentage <= 100 for b in report.brand_distribution)
    assert report.summary.unique_skus_detected == len(report.sku_counts)
    assert len(report.detections) == len(detections)


# --------------------------------------------------------------------------- boxes
def test_normalized_boxes_match_pixel_boxes():
    # image 1000 x 500, box (100, 50, 200, 250) -> x/1000, y/500 = (0.1, 0.1, 0.2, 0.5)
    report = run([det(2, 0.8, box=(100, 50, 200, 250))])
    d = report.detections[0]
    assert (d.bbox.x1, d.bbox.y1, d.bbox.x2, d.bbox.y2) == (100, 50, 200, 250)
    assert (d.bbox_norm.x1, d.bbox_norm.y1, d.bbox_norm.x2, d.bbox_norm.y2) == (0.1, 0.1, 0.2, 0.5)


def test_normalized_boxes_are_clipped_and_rounded():
    # width 3: 1/3 = 0.333333 (6 decimals); a box edge at the image border gives exactly 1.0
    report = run([det(2, 0.8, box=(1, 0, 3, 500))], width=3, height=500)
    n = report.detections[0].bbox_norm
    assert n.x1 == 0.333333 and n.x2 == 1.0 and n.y1 == 0.0 and n.y2 == 1.0
    for v in (n.x1, n.y1, n.x2, n.y2):
        assert 0.0 <= v <= 1.0


# --------------------------------------------------------------------------- factory
def test_factory_returns_standin():
    engine = get_analytics_engine(Settings(analytics_engine="temporary_standin"))
    assert engine.name == "temporary_standin"
    assert isinstance(engine, AnalyticsEngine)


def test_factory_unknown_engine_raises_clear_error():
    with pytest.raises(AnalyticsError):
        get_analytics_engine(Settings(analytics_engine="does_not_exist"))

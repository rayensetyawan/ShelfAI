from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from analytics_engine import BryanEngine
from schema import AnalyticsError, BoundingBoxPixels, InferenceResult, RawDetection

CATALOG = {
    2: {"sku_key": "nestle_milo", "brand": "Nestle", "product_name": "Milo Cereal"},
    4: {"sku_key": "nestle_honey_stars", "brand": "Nestle", "product_name": "Honey Stars"},
    9: {"sku_key": "kelloggs_frosties", "brand": "Kellogg's", "product_name": "Frosties"},
    17: {"sku_key": "other_cereal", "brand": "Other", "product_name": "Other Cereal"},
}


def make_det(cid: int, conf: float, name: str, box=(100, 50, 200, 250)) -> RawDetection:
    return RawDetection(
        class_id=cid,
        class_name=name,
        confidence=conf,
        bbox=BoundingBoxPixels(x1=box[0], y1=box[1], x2=box[2], y2=box[3]),
    )


def test_empty_detections():
    engine = BryanEngine(catalog=CATALOG)
    report = engine.analyze(InferenceResult(width=1000, height=500, detections=[]), confidence_threshold=0.35)
    assert report.summary.total_facings == 0
    assert report.summary.unique_skus_detected == 0
    assert report.sku_counts == []
    assert report.brand_distribution == []
    assert report.detections == []


def test_real_sku_catalog_file_loads_properly():
    engine = BryanEngine()
    dets = [make_det(2, 0.85, "nestle_milo"), make_det(9, 0.90, "kelloggs_frosties")]
    report = engine.analyze(InferenceResult(width=1000, height=500, detections=dets))
    brands = {d.class_id: (d.brand, d.product_name) for d in report.detections}
    assert brands[2] == ("Nestle", "Milo Cereal")
    assert brands[9] == ("Kellogg's", "Frosties")


def test_facing_and_sos_calculation_and_rounding():
    engine = BryanEngine(catalog=CATALOG)
    dets = [
        make_det(2, 0.80, "nestle_milo"),
        make_det(2, 0.60, "nestle_milo"),
        make_det(4, 0.75, "nestle_honey_stars"),
        make_det(9, 0.90, "kelloggs_frosties"),
    ]
    report = engine.analyze(InferenceResult(width=1000, height=500, detections=dets))
    assert report.summary.total_facings == 4
    assert report.summary.unique_skus_detected == 3
    assert [(b.brand, b.facing_count, b.sos_percentage) for b in report.brand_distribution] == [
        ("Nestle", 3, 75.0),
        ("Kellogg's", 1, 25.0),
    ]

    cat3 = dict(CATALOG)
    cat3[5] = {"sku_key": "x_sku", "brand": "BrandX", "product_name": "X"}
    engine3 = BryanEngine(catalog=cat3)
    rep3 = engine3.analyze(
        InferenceResult(
            width=1000,
            height=500,
            detections=[make_det(2, 0.5, "nestle_milo"), make_det(9, 0.5, "kelloggs_frosties"), make_det(5, 0.5, "x_sku")],
        )
    )
    assert [b.sos_percentage for b in rep3.brand_distribution] == [33.33, 33.33, 33.33]


def test_tie_sorting_and_bbox_normalization():
    engine = BryanEngine(catalog=CATALOG)
    dets = [
        make_det(2, 0.80, "nestle_milo", box=(100, 50, 200, 250)),
        make_det(9, 0.80, "kelloggs_frosties", box=(300, 50, 400, 250)),
    ]
    report = engine.analyze(InferenceResult(width=1000, height=500, detections=dets))
    assert [b.brand for b in report.brand_distribution] == ["Kellogg's", "Nestle"]
    assert (report.detections[0].bbox_norm.x1, report.detections[0].bbox_norm.y2) == (0.1, 0.5)


def test_confidence_filter():
    engine = BryanEngine(catalog=CATALOG, apply_confidence_filter=True, min_confidence=0.70)
    dets = [
        make_det(2, 0.85, "nestle_milo"),
        make_det(2, 0.40, "nestle_milo"),
        make_det(9, 0.72, "kelloggs_frosties"),
    ]
    report = engine.analyze(InferenceResult(width=1000, height=500, detections=dets), confidence_threshold=0.70)
    assert report.summary.total_facings == 2
    assert len(report.detections) == 2


def test_exclude_other_cereal():
    engine = BryanEngine(catalog=CATALOG, include_other_cereal=False)
    dets = [make_det(2, 0.80, "nestle_milo"), make_det(17, 0.65, "other_cereal")]
    report = engine.analyze(InferenceResult(width=1000, height=500, detections=dets))
    assert report.summary.total_facings == 1
    assert report.detections[1].counted is False


def test_unknown_and_invalid_inputs():
    engine = BryanEngine(catalog=CATALOG)
    report = engine.analyze(InferenceResult(width=1000, height=500, detections=[make_det(99, 0.88, "new_box")]))
    assert report.detections[0].brand == "Unknown"

    with pytest.raises(AnalyticsError):
        engine.analyze(None)  # type: ignore[arg-type]

    bad_det = RawDetection(class_id=2, class_name="nestle_milo", confidence=0.8, bbox=BoundingBoxPixels(x1=300, y1=50, x2=100, y2=250))
    with pytest.raises(AnalyticsError):
        engine.analyze(InferenceResult(width=1000, height=500, detections=[bad_det]))
"""Tests for POST /analyze, POST /analyze/image, warm-up and engine swapping."""

from __future__ import annotations

import base64
import io

import pytest
from PIL import Image

from app.main import analytics_engine_dep, app
from app.schemas import AuditReport, BrandDistribution, SkuCount, Summary
from app.services.inference import YoloDetector
from fastapi.testclient import TestClient
from tests.conftest import make_image_bytes

ERROR_KEYS = {"error", "message"}


def post(client, path, content: bytes, filename="shelf.jpg", content_type="image/jpeg", params=None):
    return client.post(path, files={"file": (filename, content, content_type)}, params=params)


def assert_error(response, status: int, code: str | None = None):
    assert response.status_code == status, response.text
    body = response.json()
    assert set(body.keys()) == ERROR_KEYS
    if code:
        assert body["error"] == code
    assert "Traceback" not in response.text


# --------------------------------------------------------------------------- end to end (real model)
def test_analyze_real_images(client, sample_images):
    names = client.app.state.detector.names
    for path in sample_images:
        response = post(client, "/analyze", path.read_bytes(), filename=path.name)
        assert response.status_code == 200, response.text
        body = response.json()

        assert body["analytics_source"] == "bryan"
        assert body["annotated_image_media_type"] == "image/jpeg"
        assert not body["annotated_image"].startswith("data:")
        assert body["model"]["num_classes"] == len(names)
        w, h = body["image_width"], body["image_height"]

        total = body["summary"]["total_facings"]
        counted = [d for d in body["detections"] if d["counted"]]
        assert len(counted) == total
        assert sum(s["count"] for s in body["sku_counts"]) == total
        assert sum(b["facing_count"] for b in body["brand_distribution"]) == total
        assert body["summary"]["unique_skus_detected"] == len(body["sku_counts"])
        assert body["summary"]["confidence_threshold_used"] == pytest.approx(client.app.state.detector.model_info.conf)
        for b in body["brand_distribution"]:
            assert 0 <= b["sos_percentage"] <= 100

        for d in body["detections"]:
            assert d["class_id"] in names and d["class_name"] == names[d["class_id"]]
            box, norm = d["bbox"], d["bbox_norm"]
            assert 0 <= box["x1"] < box["x2"] <= w and 0 <= box["y1"] < box["y2"] <= h
            for v in norm.values():
                assert 0.0 <= v <= 1.0
            assert norm["x1"] == pytest.approx(box["x1"] / w, abs=1e-5)
            assert norm["y2"] == pytest.approx(box["y2"] / h, abs=1e-5)


def test_analyze_matches_detect(client, sample_images):
    data = sample_images[0].read_bytes()
    raw = post(client, "/detect", data).json()["detections"]
    rich = post(client, "/analyze", data).json()["detections"]
    assert [(d["class_id"], d["confidence"], d["bbox"]) for d in rich] == [
        (d["class_id"], d["confidence"], d["bbox"]) for d in raw
    ]


def test_analyze_blank_image(client):
    body = post(client, "/analyze", make_image_bytes((640, 480))).json()
    assert body["summary"] == {"total_facings": 0, "unique_skus_detected": 0, "confidence_threshold_used": client.app.state.detector.model_info.conf}
    assert body["sku_counts"] == [] and body["brand_distribution"] == [] and body["detections"] == []


def test_analyze_query_params(client, sample_images):
    body = post(client, "/analyze", sample_images[0].read_bytes(), params={"conf": 0.9}).json()
    assert body["summary"]["confidence_threshold_used"] == 0.9


# --------------------------------------------------------------------------- errors (same as /detect)
@pytest.mark.parametrize("path", ["/analyze", "/analyze/image"])
class TestErrors:
    def test_empty_file(self, client, path):
        assert_error(post(client, path, b""), 400, "empty_file")

    def test_text_file_renamed_jpg(self, client, path):
        assert_error(post(client, path, b"not an image", filename="fake.jpg"), 400, "invalid_image")

    def test_wrong_type(self, client, path):
        assert_error(post(client, path, make_image_bytes(), content_type="text/plain"), 415)

    def test_too_large(self, client, path):
        assert_error(post(client, path, b"\0" * (10 * 1024 * 1024 + 1)), 413, "file_too_large")

    def test_bad_conf(self, client, path):
        assert_error(post(client, path, make_image_bytes(), params={"conf": 2}), 422, "invalid_request")

    def test_missing_file(self, client, path):
        assert_error(client.post(path), 422, "invalid_request")


# --------------------------------------------------------------------------- /analyze/image
def test_analyze_image_returns_jpeg(client, sample_images):
    response = post(client, "/analyze/image", sample_images[0].read_bytes())
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    image = Image.open(io.BytesIO(response.content))
    assert image.format == "JPEG"
    info = post(client, "/analyze", sample_images[0].read_bytes()).json()
    scale = min(1.0, 1600 / max(info["image_width"], info["image_height"]))
    assert image.size == (round(info["image_width"] * scale), round(info["image_height"] * scale))
    assert int(response.headers["x-detection-count"]) == len(info["detections"])


# --------------------------------------------------------------------------- swapping the engine
class FakeEngine:
    """Not a real analyser: proves the endpoint uses whatever engine the factory gives."""

    name = "fake_engine_for_test"

    def analyze(self, inference, settings, confidence_threshold):
        return AuditReport(
            summary=Summary(total_facings=123, unique_skus_detected=1, confidence_threshold_used=confidence_threshold),
            sku_counts=[SkuCount(sku_key="s", product_name="p", brand="b", count=123, avg_confidence=0.5)],
            brand_distribution=[BrandDistribution(brand="b", facing_count=123, sos_percentage=100.0)],
            detections=[],
        )


class BrokenEngine:
    name = "broken"

    def analyze(self, inference, settings, confidence_threshold):
        raise RuntimeError("boom")


def test_engine_can_be_swapped(client, sample_images):
    app.dependency_overrides[analytics_engine_dep] = lambda: FakeEngine()
    try:
        body = post(client, "/analyze", sample_images[0].read_bytes()).json()
    finally:
        app.dependency_overrides.clear()
    assert body["analytics_source"] == "fake_engine_for_test"
    assert body["summary"]["total_facings"] == 123


def test_engine_failure_returns_analytics_failure(client, sample_images):
    app.dependency_overrides[analytics_engine_dep] = lambda: BrokenEngine()
    try:
        response = post(client, "/analyze", sample_images[0].read_bytes())
    finally:
        app.dependency_overrides.clear()
    assert_error(response, 500, "analytics_failure")
    assert "boom" not in response.text  # internal details are not leaked


# --------------------------------------------------------------------------- health + warm-up
def test_health_shows_analytics_and_warmup(client):
    body = client.get("/health").json()
    assert body["analytics_engine"] == "bryan"
    assert body["warmup_done"] is True
    assert body["warmup_ms"] >= 0


def test_warmup_failure_does_not_stop_server(monkeypatch):
    def broken_warmup(self):
        raise RuntimeError("warm-up broke")

    # The app object is shared with the other tests, so save and restore its state.
    saved = {k: getattr(app.state, k, None) for k in ("detector", "load_error", "warmup_done", "warmup_ms")}
    monkeypatch.setattr(YoloDetector, "warmup", broken_warmup)
    try:
        with TestClient(app) as local:
            body = local.get("/health").json()
            assert body["status"] == "ok"
            assert body["model_loaded"] is True
            assert body["warmup_done"] is False
    finally:
        for key, value in saved.items():
            setattr(app.state, key, value)

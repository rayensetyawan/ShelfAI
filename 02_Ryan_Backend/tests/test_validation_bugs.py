"""Regression tests for the backend bugs in Oliver's bug log (BUG-03, BUG-07, BUG-08)."""

from __future__ import annotations

import sys
from concurrent.futures import ThreadPoolExecutor

import pytest

import app.main as main
from app.config import Settings, get_settings
from app.services import analytics_interface
from app.services.analytics_interface import check_analytics_engine, get_analytics_engine


@pytest.fixture
def no_shared_engine(monkeypatch):
    """Start without a loaded engine; the real one comes back after the test."""
    monkeypatch.setattr(analytics_interface, "_shared_engines", {})


def post_analyze(client, sample_images):
    return client.post("/analyze", files={"file": ("shelf.jpg", sample_images[0].read_bytes(), "image/jpeg")})


# --------------------------------------------------------------------------- BUG-07
def test_home_page_without_index_html_is_404(client, monkeypatch, tmp_path):
    monkeypatch.setattr(main, "WEB_DIR", tmp_path)
    response = client.get("/")
    assert response.status_code == 404
    assert response.json()["error"] == "http_404"
    assert "index.html" in response.json()["message"]


# --------------------------------------------------------------------------- BUG-08
def test_analyze_reuses_one_engine(client, sample_images, no_shared_engine, monkeypatch):
    from analytics_engine import BryanEngine

    created = []
    original = BryanEngine.__init__

    def counting_init(self, *args, **kwargs):
        created.append(self)
        original(self, *args, **kwargs)

    monkeypatch.setattr(BryanEngine, "__init__", counting_init)
    bodies = [post_analyze(client, sample_images).json() for _ in range(3)]
    assert len(created) == 1
    for key in ("summary", "sku_counts", "brand_distribution", "detections"):
        assert bodies[0][key] == bodies[1][key] == bodies[2][key]


def test_parallel_first_requests_share_one_engine(no_shared_engine):
    with ThreadPoolExecutor(8) as pool:
        engines = list(pool.map(lambda _: get_analytics_engine(get_settings()), range(32)))
    assert len({id(engine) for engine in engines}) == 1


def test_another_catalog_gets_its_own_engine(no_shared_engine, tmp_path):
    other = Settings(sku_catalog_path=tmp_path / "other.json")
    assert get_analytics_engine(other) is not get_analytics_engine(get_settings())


# --------------------------------------------------------------------------- BUG-03
def test_health_is_degraded_when_engine_cannot_load_and_recovers(client, sample_images, no_shared_engine):
    with pytest.MonkeyPatch.context() as broken:
        broken.setitem(sys.modules, "analytics_engine", None)  # makes the import fail
        health = client.get("/health")
        analysis = post_analyze(client, sample_images)

    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "degraded"
    assert body["model_loaded"] is True  # the model itself is fine
    assert body["analytics_loaded"] is False
    assert "analytics engine" in body["analytics_error"]
    assert analysis.status_code == 500
    assert analysis.json()["error"] == "analytics_failure"

    body = client.get("/health").json()  # the failure is not remembered
    assert body["status"] == "ok"
    assert body["analytics_loaded"] is True and body["analytics_error"] is None


def test_engine_check_also_finds_a_missing_catalog(no_shared_engine, tmp_path):
    error = check_analytics_engine(Settings(sku_catalog_path=tmp_path / "missing.json"))
    assert error and "missing.json" in error

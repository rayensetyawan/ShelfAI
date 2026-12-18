"""Tests for the request-size guard and GET /classes."""

from __future__ import annotations

import pytest

from tests.conftest import make_image_bytes

ERROR_KEYS = {"error", "message"}
LIMIT = 10 * 1024 * 1024


def post(client, path, content: bytes, headers=None):
    return client.post(path, files={"file": ("shelf.jpg", content, "image/jpeg")}, headers=headers)


# --------------------------------------------------------------------------- size guard
@pytest.mark.parametrize("path", ["/detect", "/analyze", "/analyze/image"])
def test_early_rejection_by_content_length_header(client, path):
    # The header says 11 MB (more than limit + margin). The body is tiny, so this proves we
    # decide from the header alone, before looking at the body.
    response = post(client, path, make_image_bytes(), headers={"content-length": str(11 * 1024 * 1024)})
    assert response.status_code == 413
    body = response.json()
    assert set(body) == ERROR_KEYS and body["error"] == "file_too_large"
    assert "request is larger" in body["message"]


def test_lying_small_header_is_caught_by_chunked_check(client):
    # The header says 100 bytes but the body is 10 MB + 1: the second line of defence must catch it.
    response = post(client, "/detect", b"\0" * (LIMIT + 1), headers={"content-length": "100"})
    assert response.status_code == 413
    body = response.json()
    assert set(body) == ERROR_KEYS and body["error"] == "file_too_large"
    assert "request is larger" not in body["message"]  # came from the chunked check, not the header check


def test_honest_header_just_over_limit_is_caught_by_chunked_check(client):
    # 10 MB + 1 byte is inside the multipart margin, so the header check lets it through
    # and the chunked check rejects it.
    response = post(client, "/detect", b"\0" * (LIMIT + 1))
    assert response.status_code == 413
    assert response.json()["error"] == "file_too_large"


def test_bad_content_length_header_is_ignored(client):
    response = post(client, "/detect", make_image_bytes((300, 200)), headers={"content-length": "abc"})
    assert response.status_code != 413


def test_normal_upload_still_works(client, sample_images):
    assert post(client, "/detect", sample_images[0].read_bytes()).status_code == 200


# --------------------------------------------------------------------------- /classes
def test_classes_real_situation(client):
    response = client.get("/classes")
    assert response.status_code == 200
    body = response.json()
    names = client.app.state.detector.names
    assert body["model_class_count"] == len(names)
    assert body["catalog_class_count"] == len(names)
    assert body["class_check_ok"] is True
    assert body["warnings"] == []

    by_id = {c["class_id"]: c for c in body["classes"]}
    assert sorted(by_id) == sorted(names)
    assert [c["class_id"] for c in body["classes"]] == sorted(names)
    for class_id, name in names.items():
        assert by_id[class_id]["sku_key"] == name
        assert by_id[class_id]["in_model"] and by_id[class_id]["in_catalog"]


def test_classes_matches_model_names(client):
    names = client.app.state.detector.names
    body = client.get("/classes").json()
    in_model = {c["class_id"]: c["sku_key"] for c in body["classes"] if c["in_model"]}
    assert in_model == names


def test_classes_and_health_agree(client):
    health = client.get("/health").json()
    classes = client.get("/classes").json()
    for key in ("model_class_count", "catalog_class_count", "class_check_ok", "warnings"):
        assert health[key] == classes[key]

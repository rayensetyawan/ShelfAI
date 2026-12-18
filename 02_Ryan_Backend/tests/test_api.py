"""Tests for /health, /detect, error handling and the class check."""

from __future__ import annotations

import base64
import io

import pytest
from PIL import Image

from app.services.inference import check_classes
from tests.conftest import make_image_bytes

ERROR_KEYS = {"error", "message"}


def post_detect(client, content: bytes, filename="shelf.jpg", content_type="image/jpeg", params=None):
    return client.post("/detect", files={"file": (filename, content, content_type)}, params=params)


def assert_error(response, status: int):
    assert response.status_code == status, response.text
    body = response.json()
    assert set(body.keys()) == ERROR_KEYS
    assert isinstance(body["error"], str) and body["message"]
    assert "Traceback" not in response.text


# --------------------------------------------------------------------------- health
def test_health_ok(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["model_loaded"] is True
    assert body["status"] == "ok"
    assert body["model_class_count"] > 0
    assert body["catalog_class_count"] > 0
    assert isinstance(body["class_check_ok"], bool)
    assert isinstance(body["warnings"], list)
    assert body["model_info"]["imgsz"] == client.app.state.detector.model_info.imgsz


# --------------------------------------------------------------------------- good images
def test_detect_real_images(client, sample_images):
    names = client.app.state.detector.names
    for path in sample_images:
        response = post_detect(client, path.read_bytes(), filename=path.name)
        assert response.status_code == 200, response.text
        body = response.json()

        width, height = body["image_width"], body["image_height"]
        assert body["detection_count"] == len(body["detections"])
        assert body["annotated_image_media_type"] == "image/jpeg"
        assert not body["annotated_image"].startswith("data:")
        assert body["confidence_threshold_used"] == pytest.approx(client.app.state.detector.model_info.conf)
        assert body["iou_threshold_used"] == pytest.approx(0.45)

        for det in body["detections"]:
            assert det["class_id"] in names
            assert det["class_name"] == names[det["class_id"]]
            assert 0.0 <= det["confidence"] <= 1.0
            box = det["bbox"]
            assert 0 <= box["x1"] < box["x2"] <= width
            assert 0 <= box["y1"] < box["y2"] <= height

        # sorted top to bottom, then left to right
        order = [(d["bbox"]["y1"], d["bbox"]["x1"]) for d in body["detections"]]
        assert order == sorted(order)


def test_detect_is_repeatable(client, sample_images):
    data = sample_images[0].read_bytes()
    first = post_detect(client, data).json()["detections"]
    second = post_detect(client, data).json()["detections"]
    assert first == second


def test_annotated_image_is_valid_jpeg(client, sample_images):
    body = post_detect(client, sample_images[0].read_bytes()).json()
    raw = base64.b64decode(body["annotated_image"], validate=True)
    image = Image.open(io.BytesIO(raw))
    assert image.format == "JPEG"
    # Only the annotated copy is shrunk (longest side 1600); the aspect ratio stays the same.
    w, h = body["image_width"], body["image_height"]
    scale = min(1.0, 1600 / max(w, h))
    assert image.size == (round(w * scale), round(h * scale))


def test_query_params_override_thresholds(client, sample_images):
    body = post_detect(client, sample_images[0].read_bytes(), params={"conf": 0.9, "iou": 0.5}).json()
    assert body["confidence_threshold_used"] == 0.9
    assert body["iou_threshold_used"] == 0.5
    assert all(d["confidence"] >= 0.9 for d in body["detections"])


def test_blank_white_image_gives_empty_list(client):
    response = post_detect(client, make_image_bytes((640, 480)))
    assert response.status_code == 200
    body = response.json()
    assert body["detections"] == []
    assert body["detection_count"] == 0
    assert body["annotated_image"]


def test_png_with_transparency_is_accepted(client):
    data = make_image_bytes((300, 200), (255, 0, 0, 0), fmt="PNG", mode="RGBA")
    response = post_detect(client, data, filename="x.png", content_type="image/png")
    assert response.status_code == 200


def test_exif_rotation_is_applied(client):
    # A 400x200 image tagged "rotate 90 degrees" must be reported as 200x400.
    image = Image.new("RGB", (400, 200), (255, 255, 255))
    exif = Image.Exif()
    exif[0x0112] = 6
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", exif=exif)
    body = post_detect(client, buffer.getvalue()).json()
    assert (body["image_width"], body["image_height"]) == (200, 400)


# --------------------------------------------------------------------------- errors
def test_empty_file(client):
    assert_error(post_detect(client, b""), 400)


def test_text_file_renamed_to_jpg(client):
    assert_error(post_detect(client, b"this is not an image", filename="fake.jpg"), 400)


def test_wrong_content_type(client):
    assert_error(post_detect(client, make_image_bytes(), content_type="text/plain"), 415)


def test_gif_is_not_allowed(client):
    data = make_image_bytes(fmt="GIF")
    assert_error(post_detect(client, data, filename="a.gif", content_type="image/jpeg"), 415)


def test_file_too_large(client):
    too_big = b"\0" * (10 * 1024 * 1024 + 1)
    assert_error(post_detect(client, too_big), 413)


def test_corrupt_image(client):
    good = make_image_bytes((300, 300))
    corrupt = good[:100] + b"\xff\x00garbage" * 20
    assert_error(post_detect(client, corrupt), 400)


def test_image_too_small(client):
    assert_error(post_detect(client, make_image_bytes((10, 10))), 400)


@pytest.mark.parametrize("params", [{"conf": 2}, {"iou": -0.1}, {"conf": "abc"}])
def test_invalid_query_params(client, params):
    assert_error(post_detect(client, make_image_bytes(), params=params), 422)


def test_missing_file_field(client):
    assert_error(client.post("/detect"), 422)


def test_unknown_route_uses_error_shape(client):
    assert_error(client.get("/nope"), 404)


def test_wrong_method_uses_error_shape(client):
    assert_error(client.get("/detect"), 405)


# --------------------------------------------------------------------------- class check (no model needed)
def test_class_check_match():
    result = check_classes({0: "a", 1: "b"}, {0: "a", 1: "b"})
    assert result.class_check_ok and result.warnings == []
    assert (result.model_class_count, result.catalog_class_count) == (2, 2)


def test_class_check_missing_in_model():
    result = check_classes({0: "a"}, {0: "a", 1: "other_cereal"})
    assert not result.class_check_ok
    assert result.model_class_count == 1 and result.catalog_class_count == 2
    assert any("id 1" in w and "NOT in the model" in w for w in result.warnings)


def test_class_check_missing_in_catalog():
    result = check_classes({0: "a", 5: "mystery"}, {0: "a"})
    assert not result.class_check_ok
    assert any("id 5" in w and "NOT in the catalog" in w for w in result.warnings)


def test_class_check_name_mismatch():
    result = check_classes({0: "a"}, {0: "b"})
    assert not result.class_check_ok
    assert any("mismatch" in w for w in result.warnings)


def test_unknown_class_id_gets_fallback_brand(client):
    info = client.app.state.detector.lookup_sku(999, "mystery_box")
    assert info["brand"] == "Unknown"
    assert info["sku_key"] == "mystery_box"


def test_known_class_id_gets_catalog_brand(client):
    names = client.app.state.detector.names
    class_id = next(cid for cid, name in names.items() if name == "froot_loops")
    info = client.app.state.detector.lookup_sku(class_id, names[class_id])
    assert info["brand"] == "Kellogg's"
    assert info["sku_key"] == "froot_loops"


def test_web_app_is_served(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    for asset in ("web/app.js", "web/styles.css"):
        assert asset in response.text
        assert client.get(f"/{asset}").status_code == 200

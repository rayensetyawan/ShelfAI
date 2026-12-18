"""Shared test setup."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app

ASSETS = Path(__file__).parent / "assets"


@pytest.fixture(scope="session")
def client():
    # `with` runs the startup code, so the real model is loaded once for all tests.
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


@pytest.fixture(scope="session")
def sample_images() -> list[Path]:
    images = sorted(ASSETS.glob("*.jpg"))
    assert images, "No sample images found in tests/assets"
    return images


def make_image_bytes(size=(200, 150), color=(255, 255, 255), fmt="JPEG", mode="RGB") -> bytes:
    buffer = io.BytesIO()
    Image.new(mode, size, color).save(buffer, format=fmt)
    return buffer.getvalue()

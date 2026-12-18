# conftest.py
# pytest reads this file first. It sets things up for all the test files:
#   - lets the tests use the helper files in scripts/
#   - starts Ryan's backend (with Bryan's engine) once, so every test can send photos to it

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import common  # noqa: E402

common.setup_backend()


@pytest.fixture(scope="session")
def phone():
    # "phone" is a fake phone: tests use it to send photos to the backend, like Joshua's app would.
    # scope="session" means the backend starts only once for all tests (loading the model is slow).
    from fastapi.testclient import TestClient
    from app.main import app as backend
    with TestClient(backend, raise_server_exceptions=False) as client:
        yield client


@pytest.fixture(scope="session")
def model():
    # The YOLO model on its own (without the API), for tests that check the AI directly
    return common.load_model()

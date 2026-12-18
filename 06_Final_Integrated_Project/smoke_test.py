"""Exercise the assembled UI, model and Bryan analytics without starting a port."""

from pathlib import Path
import sys

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))

from app.main import app  # noqa: E402


def main() -> None:
    photo = (ROOT / "backend" / "samples" / "IMG_6422.jpg").read_bytes()
    with TestClient(app, raise_server_exceptions=False) as client:
        health = client.get("/health")
        page = client.get("/")
        assets = [client.get(f"/web/{name}") for name in ("styles.css", "app.js", "logic.js", "motion.bundle.js")]
        classes = client.get("/classes")
        analysis = client.post("/analyze", files={"file": ("shelf.jpg", photo, "image/jpeg")})

    assert health.status_code == page.status_code == classes.status_code == analysis.status_code == 200
    assert all(asset.status_code == 200 for asset in assets)
    assert health.json()["model_loaded"] and health.json()["class_check_ok"]
    assert analysis.json()["analytics_source"] == "bryan"
    assert analysis.json()["model"]["num_classes"] == health.json()["model_class_count"]
    print("Integrated smoke test passed: UI + model + Bryan analytics")


if __name__ == "__main__":
    main()

"""Exercise the assembled UI, model and Bryan analytics without starting a port."""

from pathlib import Path
import re
import sys

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))

from app.main import app  # noqa: E402

PAGE_FOLDER = ROOT / "mobile" / "src"


def page_files() -> list[str]:
    """Every file the page links to, plus every file in its folder."""
    html = (PAGE_FOLDER / "index.html").read_text(encoding="utf-8")
    linked = {url.split("?")[0] for url in re.findall(r'(?:src|href)="web/([^"#]+)"', html)}
    on_disk = {path.relative_to(PAGE_FOLDER).as_posix() for path in PAGE_FOLDER.rglob("*") if path.is_file()}
    return sorted(linked | on_disk)


def main() -> None:
    photo = (ROOT / "backend" / "samples" / "IMG_6422.jpg").read_bytes()
    with TestClient(app, raise_server_exceptions=False) as client:
        health = client.get("/health")
        page = client.get("/")
        assets = {name: client.get(f"/web/{name}").status_code for name in page_files()}
        classes = client.get("/classes")
        analysis = client.post("/analyze", files={"file": ("shelf.jpg", photo, "image/jpeg")})

    assert health.status_code == page.status_code == classes.status_code == analysis.status_code == 200
    missing = [name for name, status in assets.items() if status != 200]
    assert not missing, f"Page files that do not load: {missing}"
    assert len(assets) >= 13, f"Only {len(assets)} page files found: {sorted(assets)}"
    assert health.json()["status"] == "ok", health.json()
    assert health.json()["model_loaded"] and health.json()["class_check_ok"]
    assert analysis.json()["analytics_source"] == "bryan"
    assert analysis.json()["model"]["num_classes"] == health.json()["model_class_count"]
    for name, status in assets.items():
        print(status, f"/web/{name}")
    print(f"Integrated smoke test passed: UI ({len(assets)} page files) + model + Bryan analytics")


if __name__ == "__main__":
    main()

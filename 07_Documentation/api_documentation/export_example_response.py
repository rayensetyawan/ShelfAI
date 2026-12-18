"""Save a compact, current /analyze example from the assembled sample photo."""

import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BACKEND = ROOT / "02_Ryan_Backend"
SAMPLE = ROOT / "06_Final_Integrated_Project" / "backend" / "samples" / "IMG_6422.jpg"
sys.path.insert(0, str(BACKEND))

from app.main import app  # noqa: E402


def main() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/analyze",
            files={"file": (SAMPLE.name, SAMPLE.read_bytes(), "image/jpeg")},
        )
        response.raise_for_status()
        payload = response.json()
        assert payload["analytics_source"] == "bryan"
        assert payload["model"]["num_classes"] == 43
        assert payload["summary"]["confidence_threshold_used"] == 0.5
        payload["annotated_image"] = "<base64 JPEG omitted in documentation>"
    text = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
    for path in (HERE / "example_analyze_response.json", BACKEND / "docs" / "example_analyze_response.json"):
        path.write_text(text, encoding="utf-8")
        print("Exported", path)


if __name__ == "__main__":
    main()

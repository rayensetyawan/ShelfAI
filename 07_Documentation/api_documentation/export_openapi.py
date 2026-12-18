"""Export the schema from the current backend source without starting the model."""

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[1] / "02_Ryan_Backend"
sys.path.insert(0, str(BACKEND))

from app.main import app  # noqa: E402

schema = json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"
for destination in (HERE / "openapi.json", BACKEND / "docs" / "openapi.json"):
    destination.write_text(schema, encoding="utf-8")
    print("Exported", destination)

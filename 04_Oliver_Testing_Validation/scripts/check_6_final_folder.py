# check_6_final_folder.py
# Checks if /analyze still works when the backend and Bryan's engine are put in the
# final project folder (06_Final_Integrated_Project/backend and /analytics).
#
# How: start each existing backend layout in a fresh Python, send one photo to
# /health and /analyze, and print what came back.
#
# Run:     python scripts/check_6_final_folder.py
# Results: test_results/final_folder.txt

import os
import subprocess
import sys

import common

# The small program that runs inside the copied backend folder
PROGRAM = """
import sys
sys.path.insert(0, '.')
from fastapi.testclient import TestClient
from app.main import app
with TestClient(app, raise_server_exceptions=False) as client:
    health = client.get('/health').json()['status']
    photo = open(sys.argv[1], 'rb').read()
    analyze = client.post('/analyze', files={'file': ('shelf.jpg', photo, 'image/jpeg')}).status_code
    print('RESULT', health, analyze)
"""


def try_layout(final_layout):
    # Test the actual source and assembled folders, including their model and web files.
    backend = (common.SHELFAI_FOLDER / "06_Final_Integrated_Project" / "backend"
               if final_layout else common.BACKEND)

    settings = dict(os.environ)
    settings["SHELFAI_ANALYTICS_ENGINE"] = "bryan"
    photo = common.list_photos(common.LABELLED_PHOTOS)[0]
    run = subprocess.run([sys.executable, "-c", PROGRAM, str(photo)], cwd=backend, env=settings,
                         capture_output=True, text=True)
    for line in run.stdout.splitlines():
        if line.startswith("RESULT"):
            parts = line.split()
            return {"health": parts[1], "analyze_status": int(parts[2])}
    return {"health": "crashed", "analyze_status": 0}


def main():
    current = try_layout(final_layout=False)
    final = try_layout(final_layout=True)
    text = ("Current folders (02 + 03):     /health = %s, /analyze = %s\n" % (current["health"], current["analyze_status"]) +
            "Final folder (06 backend + analytics): /health = %s, /analyze = %s\n" % (final["health"], final["analyze_status"]) +
            "(/analyze should be 200. 500 means the backend can't find Bryan's engine, see BUG-02.)\n")
    common.RESULTS.mkdir(parents=True, exist_ok=True)
    (common.RESULTS / "final_folder.txt").write_text(text, encoding="utf-8")
    print(text)
    if current["analyze_status"] != 200 or final["analyze_status"] != 200:
        raise SystemExit(1)


if __name__ == "__main__":
    main()

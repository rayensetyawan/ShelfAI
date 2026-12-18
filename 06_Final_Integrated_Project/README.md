# ShelfAI integrated snapshot

This folder contains copies of the current FastAPI backend, experimental 43-class YOLO model, Bryan analytics engine, and responsive browser UI. Run `python assemble.py` from this folder or the repository root to refresh the copies after editing a source module. Edit the source modules, then reassemble. Restart an already running server after reassembly to load the new code.

## Run

Create a Python 3.12 virtual environment in `backend` and install `backend/requirements.txt`:

```powershell
cd 06_Final_Integrated_Project/backend
py -3.12 -m venv .venv
./.venv/Scripts/python.exe -m pip install -r requirements.txt
powershell -ExecutionPolicy Bypass -File run_server.ps1
```

Open the URL printed by the server. The integrated backend serves the UI at `/`; `/health`, `/classes`, and `/analyze` use the copied model and Bryan analytics by default. The included sample photo is for a smoke test, not an accuracy benchmark.

From the repository root, with the source backend environment installed:

```powershell
& 02_Ryan_Backend/.venv/Scripts/python.exe 06_Final_Integrated_Project/smoke_test.py
```

The model is experimental and has not met the release accuracy targets. See [the evaluation](../01_Keanu_AI_Dataset_Training/evaluation/full_review/RESULTS.md). The `ai-engine` placeholder remains for the team handoff; the runnable model lives in `backend/models`.

This snapshot uses the same selected 43-class weights as Folder 02 after assembly. It does not include the rejected new-crop trial as the active model. Folder 04's [current validation status](../04_Oliver_Testing_Validation/validation_report/CURRENT_VALIDATION_2026-12-17.md) separates current functional checks from historical 18-class accuracy results. The client is a responsive browser app, not a native Expo build.

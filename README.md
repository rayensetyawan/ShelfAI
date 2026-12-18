# ShelfAI

ShelfAI analyzes a cereal shelf photo with YOLO, counts visible product facings, and calculates brand Share of Shelf (SOS). A browser UI works on desktop and phone. The backend uses Bryan's analytics engine by default.

## Project folders

| Folder | Contents |
|---|---|
| `01_Keanu_AI_Dataset_Training` | Reviewed annotations, model training, evaluation, and selected weights |
| `02_Ryan_Backend` | FastAPI server, model files, and API tests |
| `03_Bryan_Analytics_Engine` | Facing counts, SKU mapping, SOS, and tests |
| `04_Oliver_Testing_Validation` | Manual ground truth and diagnostic reports |
| `05_Joshua_Mobile_Application` | Responsive browser UI and logic tests |
| `06_Final_Integrated_Project` | Runnable snapshot of the backend, analytics, model, and UI |
| `07_Documentation` | API and team documentation |

## Run and check

Install the backend environment as described in [its README](02_Ryan_Backend/README.md). From the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File 02_Ryan_Backend/run_server.ps1
```

Open `http://127.0.0.1:8000` on this computer, or use the phone URL printed by the server on the same network. To run the complete checks (requires the model and backend virtual environments plus Node.js):

```powershell
powershell -ExecutionPolicy Bypass -File check_project.ps1
```

The check verifies annotation and split integrity, runs backend, analytics, and validation tests, tests browser logic, rebuilds the final snapshot, and sends a real sample image through the integrated API. See the [final project README](06_Final_Integrated_Project/README.md) for its own run instructions.

As of 2026-12-17, the model integrity step reports eight new photos outside the frozen 61-photo manifest. The user accepted 86 selected crop labels from six of them, but the full shelf scenes are not completely annotated. The script runs the remaining checks and exits with failure until complete scene coverage is established; see the [intake record](01_Keanu_AI_Dataset_Training/evaluation/full_review/NEW_PHOTO_INTAKE.md).

## Model status

The current backend model is an **experimental 43-class rebuild**, with a matching catalog and a 50% recommended confidence threshold. It is functional but has **not passed the release targets**. Its historical three-photo test had 10 correct identities out of 18 annotated fronts and 38.9% count error. The reviewed data still has unresolved identities, unsupported catalog entries, and limited independent test coverage. Treat per-SKU results and SOS as estimates requiring review. See the [model results](01_Keanu_AI_Dataset_Training/evaluation/full_review/RESULTS.md).

The current client is a responsive browser app served by FastAPI. The original [team task distribution](07_Documentation/team_task_distribution.md) calls for a React Native/Expo app; that native-app deliverable is not present. The browser UI works on a desktop and on a phone browser when the phone can reach the backend over the network.

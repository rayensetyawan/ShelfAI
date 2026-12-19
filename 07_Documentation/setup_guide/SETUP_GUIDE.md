# ShelfAI Setup Guide (Windows)

Run ShelfAI on one laptop, then open it on that laptop or on a phone. The model weights are in the repository, so there is nothing extra to download except the Python packages.

## 1. What you need

- Windows with PowerShell
- Python 3.12 (tested on 3.12.10; do not use 3.13)
- Node.js, only to run the frontend tests or rebuild the animation bundle
- An internet connection for the first install

Run every command below from the repository root unless the step says otherwise.

## 2. Install the backend (first time only)

```powershell
cd 02_Ryan_Backend
py -3.12 -m venv .venv
./.venv/Scripts/python.exe -m pip install -r requirements.txt
cd ..
```

If a newer package causes a problem, install the exact tested versions with `requirements.lock.txt` instead of `requirements.txt`.

No settings file is needed. To change a default, copy `02_Ryan_Backend/.env.example` to `02_Ryan_Backend/.env` and edit the copy.

## 3. Start ShelfAI

```powershell
powershell -ExecutionPolicy Bypass -File 02_Ryan_Backend/run_server.ps1
```

The first start can take a little while because the model loads and warms up. Press Ctrl+C to stop the server. Add `-Port 8080` if port 8000 is in use.

| Open | To see |
|---|---|
| `http://127.0.0.1:8000` | Landing page and dashboard |
| `http://127.0.0.1:8000/health` | Server, model and analytics status |
| `http://127.0.0.1:8000/docs` | Interactive API documentation |

`/health` should show `"status": "ok"`, `"model_loaded": true` and `"analytics_loaded": true`. If `status` is `"degraded"`, read `load_error` and `analytics_error`. The dashboard header then says "Analysis unavailable".

Do not open `index.html` by double-clicking it. The page needs the server.

## 4. Use it on a phone

1. Connect the phone and the laptop to the same Wi-Fi. Set that network to **Private** in Windows.
2. Open the phone URL that `run_server.ps1` prints, for example `http://<laptop-ip>:8000`.
3. If it does not load, follow "Phone Cannot Connect?" in the [backend README](../../02_Ryan_Backend/README.md) for the firewall rule.

The live camera preview needs HTTPS or `localhost`, so a phone on plain `http://` shows a note instead. Use **Gallery** or the shutter button to choose or take a photo.

Photos must be JPEG or PNG, up to 10 MB.

## 5. Run the tests

```powershell
./02_Ryan_Backend/.venv/Scripts/python.exe -m pytest -q 02_Ryan_Backend/tests
./02_Ryan_Backend/.venv/Scripts/python.exe -m pytest -q 03_Bryan_Analytics_Engine/tests
node --test --test-isolation=none 05_Joshua_Mobile_Application/tests/logic.test.js
node 05_Joshua_Mobile_Application/tests/landing-i18n.test.js
```

Expected: 86 backend tests and 7 analytics tests pass, and both frontend checks pass.

`check_project.ps1` also checks the model training data. It needs a second environment in `01_Keanu_AI_Dataset_Training/.venv`, and it currently ends with a failure because some newer photos are not fully annotated. See the [main README](../../README.md).

## 6. Rebuild the final project (folder 06)

Folder 06 is a generated copy. Edit folders 02, 03 and 05, then run:

```powershell
./02_Ryan_Backend/.venv/Scripts/python.exe 06_Final_Integrated_Project/assemble.py
./02_Ryan_Backend/.venv/Scripts/python.exe 06_Final_Integrated_Project/smoke_test.py
```

After changing `05_Joshua_Mobile_Application/src/motion-entry.js`, rebuild the bundle before assembling:

```powershell
cd 05_Joshua_Mobile_Application
npm install
npm run build
cd ..
```

To run folder 06 on its own, follow its [README](../../06_Final_Integrated_Project/README.md).

## 7. Model status

The 43-class model is experimental and has not met its accuracy targets. Review the detections before relying on a facing count or Share of Shelf figure.

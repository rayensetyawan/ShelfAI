# 05_Joshua_Mobile_Application

Responsive browser application for ShelfAI, served by the FastAPI backend. It works in desktop and phone browsers. The original team assignment calls for React Native/Expo; this folder does not contain a native Expo project, so that deliverable should not be reported as complete.

## Structure
- `src/` — Mobile application source code
- `assets/` — Static assets (images, fonts, icons)
- `tests/` — Mobile application tests

## Web app
`src/index.html` is served by the backend at `/`. It does not work if opened by double-click.

```powershell
powershell -ExecutionPolicy Bypass -File 02_Ryan_Backend/run_server.ps1
```
Run the command above from the repository root. Open http://127.0.0.1:8000 on the PC, or the Wi-Fi URL printed by the script on a phone connected to the same network. Set up Python first as described in `02_Ryan_Backend/README.md`.

Logic check from the repository root: `node --test --test-isolation=none 05_Joshua_Mobile_Application/tests/logic.test.js`

## Frontend dependencies

Run `npm install` and `npm run build` in this folder after changing `src/motion-entry.js`.
The built `src/motion.bundle.js` is served with the app. Motion animates view changes;
the existing inline SVG icons remain in use because this is a vanilla JavaScript app.
`lucide-react` is installed for a future React UI, but is not loaded by this app.

# PRD — ShelfAI Landing Page & Dashboard Visual Alignment

## 1. Document Metadata & Strict Scope Guardrails
- **Project:** ShelfAI — AI-Powered Breakfast Cereal Shelf Audit Web App (Academic & Portfolio Project)
- **Target Model:** Claude Opus 5.5 (Claude Desktop Local Code Mode)
- **Target Directory (ONLY ALLOWED WRITE SCOPE):** `05_Joshua_Mobile_Application/`

### HARD CONSTRAINTS (NON-NEGOTIABLE)
1. **100% Frontend-Only:** DO NOT create, modify, rename, or delete ANY file outside `05_Joshua_Mobile_Application/`.
2. **Zero Backend / AI / Analytics Modifications:** `02_Ryan_Backend/`, `03_Bryan_Analytics_Engine/`, `04_Oliver_Testing_Validation/`, `06_Final_Integrated_Project/`, and all AI model files MUST remain completely untouched.
3. **Preserve Backend Smoke Tests & Static Paths:** `05_Joshua_Mobile_Application/src/index.html` MUST continue loading `web/styles.css` and `web/app.js` (verified by backend tests). Do NOT delete or rename existing `src/` files or break `#home`, `#scan`, `#analysis` DOM IDs and JavaScript hooks.
4. **Keep Existing Stack:** Stay in Vanilla HTML5, CSS3, Vanilla JavaScript, and `motion` (`^15.0.3`) bundled with `esbuild`. Do NOT introduce React, Tailwind CSS, TypeScript, or new npm packages.
5. **No Fake Backend Claims:** All metrics, model specs, and capabilities described on the landing page MUST match the real codebase (Ultralytics YOLO11s, 43 cereal SKU classes, FastAPI backend, browser `localStorage` offline queue & audit history).

---

## 2. Product Overview & Objectives
ShelfAI currently launches directly into the empty `#home` (Audits) dashboard, giving first-time visitors, lecturers, and evaluators zero context on what the product solves or how to use it.

### Primary Goals
1. **Add a High-Craft Marketing & Onboarding Landing Page (`#landing`):** Explain the problem, demonstrate live hybrid AI cereal shelf detection, walk users through a 4-step workflow, highlight why ShelfAI matters, and showcase the real engineering stack.
2. **Seamless Transition to the Real App:** Clicking the Hero CTA or the in-demo **"Scan a Shelf →"** button navigates directly into the live ShelfAI dashboard (`#home`) without a full page reload.
3. **Bilingual Support (English & Simplified Chinese / 中文):** Provide an instant `EN / 中文` language toggle in the landing page navbar (scoped to the Landing Page views/sections only).
4. **Cohesive Dashboard Visual Polish:** Apply non-breaking visual refinements to the existing `#home`, `#scan`, and `#analysis` views so the entire app shares one unified, Attio-inspired clean design language.

---

## 3. Target Audience & Context
- **Primary Evaluators:** University lecturers, project assessors, and technical recruiters reviewing software engineering & UI/UX execution.
- **Domain Persona:** Retail field merchandisers and FMCG auditors inspecting supermarket breakfast cereal aisles (Nestlé, Kellogg's, Post, and other cereal brands).

---

## 4. Functional Architecture & Client-Side Routing

### 4.1 Single-Page View Routing (`src/app.js` & `src/index.html`)
- Add `<main id="landing" class="view landing-page" hidden>` to `src/index.html`.
- Update `route()` in `src/app.js`:
  - Empty hash (`""`, `"#"`) or `"#landing"` → active view is `"landing"`.
  - `"#home"` → Audits dashboard.
  - `"#scan"` → Live camera scanner.
  - `"#analysis"` → Detection & Share of Shelf analytics.
- Set `document.body.dataset.view = view` on every route change.
- **Chrome Visibility:** When `data-view="landing"`, hide the existing dashboard `.topbar` and mobile bottom `<nav>` via CSS. The landing page renders its own header.
- **Dashboard Logo Navigation:** Clicking the ShelfAI logo inside the dashboard topbar should allow returning to `#landing` (or add a clean subtle link back to Overview) while preserving existing `Audits` (`#home`), `Scan` (`#scan`), and `Analytics` (`#analysis`) tabs.
- **Side-Effect & Shortcut Gating:**
  - When `view === "landing"`, call `stopCamera()`, fire `shelfai:route`, and return early so dashboard-only tasks (`renderHome`, `renderStore`, `checkHealth`, `flushQueue`) do not interfere with landing performance.
  - Gate global keyboard shortcuts (`C` for camera, `Ctrl+K` for store modal) so they DO NOT trigger while `data-view="landing"`.
- **Motion Entry Compatibility:** Update `src/motion-entry.js` initial view detection so initial load respects `#landing` (and empty hash) instead of defaulting to `#home`, then rebuild `src/motion.bundle.js` via `npm run build`.

### 4.2 Bilingual Localization (`EN / 中文` — Landing Page Only)
- Create `src/landing-i18n.js` (zero external dependencies) containing structured dictionaries for `en` and `zh` (Simplified Chinese).
- Tag all translatable elements inside `#landing` with `data-i18n="key"` (and `data-i18n-aria` where needed).
- Persist selection in `localStorage` under key `shelfai.lang` (default: `"en"`).
- Switching language updates all Landing Page text instantaneously—including navbar labels, Hero copy, Hybrid Live Demo labels/KPIs/bounding-box tooltips, Problem Statement, Step-by-Step guide, Why ShelfAI, Tech Stack descriptions, Final CTA, and Footer—without reloading or losing scroll position.
- Dashboard views (`#home`, `#scan`, `#analysis`) remain in their existing English strings to guarantee zero logic regressions in `app.js`.

---

## 5. Landing Page Section Specifications (Sections 1–6)

### Header / Navbar (Sticky inside `#landing`)
- **Left:** ShelfAI brand mark + wordmark.
- **Center:** Smooth-scroll anchor links (scrolling `#landing` container): `Problem`, `How it Works`, `Why ShelfAI`, `Tech Stack`.
- **Right:**
  1. Compact **`EN | 中文`** segmented language toggle (placed immediately beside the secondary button).
  2. Secondary button: **`Open Dashboard`** (`href="#home"`).
  3. Primary button: **`Start Scanning`** (`href="#scan"`).
- Responsive mobile hamburger/compact layout below `900px`.

### Section 1 — Hero & Layered Hybrid Live Demo Showcase
- **Top Badge Pill:** `YOLO11s · 43 Cereal SKUs · Breakfast Cereals`
- **Headline (H1):** `Audit cereal shelves in seconds.` (`数秒完成麦片货架智能巡检。`)
- **Subtitle:** `Turn a single front-on aisle photo into verified product facings, brand Share of Shelf, and confidence-scored retail audits.`
- **Hero CTAs:** Primary `Open Dashboard` (`#home`) + Secondary `Try Live Camera` (`#scan`).
- **Layered Hybrid Visual Demo (Attio-style Floating Windows):**
  - **Main Center Window (macOS-style chrome):**
    - Top bar inside window: `Aisle 4: Breakfast Cereals`, interactive brand filter chips (`All`, `Nestlé`, `Kellogg's`, `Post`), toggle for `Boxes / Scores`, and a prominent Royal Blue CTA button **`Scan a Shelf →`** that navigates straight to `#home` (ShelfAI Dashboard).
    - Canvas: Real cereal shelf photo (copied safely & compressed to `src/assets/hero-shelf-sample.jpg`, ~1200px wide, `<200KB`, sourced read-only from existing repo sample photo without modifying original; include a clean SVG shelf fallback if image fails) overlaid with crisp, interactive **SVG bounding boxes** (colored by brand: Nestlé `#D64545`, Kellogg's `#2F6FED`, Post `#E08A00`). Clicking a brand chip highlights its boxes and updates the displayed counts dynamically.
  - **Floating Bottom-Left Dark Mini-Window (AI Engine Telemetry):** Displays realistic inference metadata (`YOLO11s · best.pt`, `43 SKU Classes`, `Conf ≥ 0.50`, `IoU 0.45 · Agnostic NMS`, sample latency).
  - **Floating Right Mini-Window (Share of Shelf Summary):** Live interactive breakdown mirroring the real `Analytics` view (brand SOS bars for Nestlé, Kellogg's, Post, Total Facings, and `High Confidence` badge).

### Section 2 — Problem Statement (Editorial Quote Band)
- Clean full-width white canvas with subtle vertical framing rails.
- Large centered serif statement articulating the core retail pain point:
  - *"Manual shelf audits are slow, inconsistent, and invisible by the time spreadsheets reach headquarters."* (with natural Mandarin equivalent).
- Supporting caption below (3 concise pain points): manual facing miscounts, unverified Share of Shelf across cereal bays, and lost field photos in low-signal store aisles.

### Section 3 — Step-by-Step Guide: How ShelfAI Works (Interactive Split Showcase)
- Attio-style 2-column split:
  - **Left column:** 4 clickable/interactive step items with an animated active vertical Royal Blue indicator bar:
    1. **01. Set Store & Cereal Aisle** — Choose region, store code, and aisle (`Aisle 4: Breakfast Cereals`, endcap promo, or oats) with `Ctrl+K` quick switching.
    2. **02. Capture or Upload Bay Photo** — Shoot via live rear camera (`1920px` ideal, flash/zoom controls) or drag-and-drop JPEG/PNG up to `10 MB`; offline captures queue automatically in `localStorage`.
    3. **03. AI YOLO11s SKU Detection** — FastAPI `/analyze` runs the 43-class cereal detector, returning pixel/normalized bounding boxes, SKU counts, and adjustable confidence thresholds (`5%–95%`).
    4. **04. Review Share of Shelf & Print Report** — Filter boxes by brand, inspect facing-weighted confidence (`<60%` flagged as *Needs review*), compare SOS delta vs. last audit, and export via print-ready report.
  - **Right column:** Dynamic visual stage that transitions smoothly (via `motion`) when selecting each step, showing a clean UI mockup corresponding to that exact step.

### Section 4 — Why ShelfAI (Dark Horizon Spotlight)
- High-contrast dark section with subtle vertical grid lines and a glowing horizon arc (warm amber/gold transitioning into ShelfAI Royal Blue).
- **Headline:** `Built for real retail aisles.` (`专为真实零售货架打造。`)
- **4 Concise Value Pillars** grounded in real features:
  1. **Consistent SOS Math:** Automated formula (`brand facings ÷ total facings × 100`) eliminates spreadsheet errors across Nestlé, Kellogg's, and Post facings.
  2. **Offline-Resilient Field Capture:** Failed uploads automatically enter `shelfai.queue` and retry on reconnect or every 30 seconds.
  3. **Human-in-the-Loop Transparency:** Adjustable confidence slider (`35% / 50% / 75%` presets), SVG bounding-box inspection, and automatic `<60%` *Needs review* flagging.
  4. **Honest Academic Benchmarks:** Clearly notes current YOLO11s model status (`experimental`, 43 cereal SKUs; 25-image validation: `0.81 F1`, `0.82 Recall`, `5.6 pp Brand SOS MAE`).

### Section 5 — Tech Stack (Dark Icon Strip)
- Attio-style dark grid band (`"Built with a lean, transparent stack."`).
- 8 monochrome glass-bordered square cards with crisp custom SVG icons and short role captions (no unused libraries like React/Tailwind):
  1. **FastAPI** — REST API (`/health`, `/classes`, `/detect`, `/analyze`) & static serving
  2. **Python & Pydantic** — Inference pipeline & strict payload validation
  3. **Ultralytics YOLO11s** — 43-class cereal SKU object detection (`imgsz 800`)
  4. **Vanilla JavaScript** — Zero-framework SPA router & audit state
  5. **HTML5, CSS3 & SVG** — Responsive UI, SVG bbox overlays & print reports
  6. **Motion (`^15`)** — Smooth view transitions & scroll-linked animations
  7. **esbuild** — Fast IIFE animation bundling (`motion.bundle.js`)
  8. **WebRTC & localStorage** — Live rear camera capture & offline upload queue

### Section 6 — Final Dark CTA & Footer
- Dark vertical-grid CTA section:
  - Headline: `Audit your next cereal aisle in seconds.`
  - Buttons: `Open Dashboard` (`#home`) + `Start Scanning` (`#scan`).
- Clean dark multi-column footer:
  - ShelfAI brand & short academic/portfolio description (Breakfast Cereal Shelf Audit System).
  - Quick links: `Audits Dashboard`, `Camera Scanner`, `Analytics View`, plus section anchors (`Problem`, `How it Works`, `Why ShelfAI`, `Tech Stack`).
  - Supported cereal brands note (`Nestlé`, `Kellogg's`, `Post`, `Other Cereals`).

---

## 6. Dashboard Visual Alignment Scope (`#home`, `#scan`, `#analysis`)
To ensure visual continuity when clicking from the Landing Page into the Dashboard:
- Create `src/dashboard-polish.css` loaded after `web/styles.css` (leaving `web/styles.css` intact to minimize risk).
- Refine surface elevation, 1px hairline borders, topbar clarity, KPI cards, capture dropzone styling, recent audits table polish, confidence pills, and button micro-interactions to match the crisp Attio-inspired visual hierarchy while preserving ShelfAI's Royal Blue (`#2347D6`) identity.
- Keep `applyTheme()` light-mode behavior intact and preserve mobile responsive bottom navigation (`<900px`) and print styles (`@media print`).

---

## 7. Acceptance Criteria & Verification Checklist
1. **Zero Backend Changes:** `git status` confirms ONLY files inside `05_Joshua_Mobile_Application/` were added or modified.
2. **Default Entry & Routing:** Opening `/` loads `#landing`; clicking `Open Dashboard` or the Hero demo's `Scan a Shelf →` opens `#home`; clicking `Start Scanning` opens `#scan`; `#analysis` works as before.
3. **Bilingual Completeness:** Clicking `EN | 中文` translates 100% of visible Landing Page text with zero untranslated strings, zero layout overflow, and persists across page refresh.
4. **Animations Built & Working:** `npm run build` succeeds inside `05_Joshua_Mobile_Application/`; scroll-triggered `inView` / `scroll` animations work properly inside the `#landing` scroll container (not broken by `.app { overflow: hidden }`) and respect `prefers-reduced-motion`.
5. **CSS Isolation

# DESIGN.md — ShelfAI Visual System & Motion Specification

## 1. Visual North Star & Reference Direction
- **Primary Reference:** [Attio](https://attio.com) — crisp editorial light-mode clarity paired with high-contrast dark architectural grid bands.
- **Core Brand Identity:** Retain ShelfAI's signature **Royal Blue (`#2347D6`)** primary accent and **Brand Detection Palette** (Nestlé `#D64545`, Kellogg's `#2F6FED`, Post `#E08A00`) so the Landing Page and existing Dashboard feel like one unified, enterprise-grade retail AI product.
- **Anti-Slop Aesthetic Standard:**
  - Rely on crisp 1px architectural hairline borders, generous whitespace, deliberate typography contrast, and real domain visuals.
  - NO generic neon purple/pink AI gradients, NO stock clipart blobs, NO cluttered bouncing badges, NO fake customer logos or fabricated testimonials.

---

## 2. Color Tokens (CSS Variables)

Do NOT redefine global `:root` in `styles.css`. Scope landing tokens under `.landing-page` in `src/landing.css` and non-breaking dashboard polish overrides in `src/dashboard-polish.css`.

### Light Sections (Navbar, Hero, Problem Statement, Step-by-Step, Dashboard)
| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--lp-bg` | `#FFFFFF` | Primary light canvas |
| `--lp-bg-subtle` | `#F8FAFC` / `#F4F6FB` | Soft tinted Hero backdrop & dashboard ground |
| `--lp-surface` | `#FFFFFF` | Floating windows, cards, stage panels |
| `--lp-border` | `#E2E8F0` | Primary 1px hairline border |
| `--lp-border-subtle` | `rgba(15, 23, 42, 0.06)` | Architectural vertical guide rails & grid lines |
| `--lp-text` | `#0F172A` | Primary headings & ink |
| `--lp-text-muted` | `#475569` | Body copy, subtitles, secondary labels |
| `--lp-text-faint` | `#94A3B8` | Inactive step items, captions |
| `--lp-primary` | `#2347D6` | Primary CTA buttons, active step bar, focus rings |
| `--lp-primary-hover` | `#1D4ED8` | Primary button hover |
| `--lp-primary-soft` | `rgba(35, 71, 214, 0.08)` | Soft badges, active tabs |

### Dark Architectural Sections (Why ShelfAI Horizon, Tech Stack, Final CTA, Footer)
| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--lp-dark-bg` | `#0B0D12` | Deep architectural dark canvas |
| `--lp-dark-surface` | `#12151D` | Tech stack icon cards & dark value cards |
| `--lp-dark-border` | `rgba(255, 255, 255, 0.09)` | Crisp card hairlines |
| `--lp-dark-grid` | `rgba(255, 255, 255, 0.035)` | Repeating vertical architectural stripe lines |
| `--lp-dark-text` | `#F8FAFC` | Primary headlines on dark |
| `--lp-dark-muted` | `#94A3B8` | Supporting copy on dark |

### Semantic & Cereal Brand Detection Tokens (Preserved from Dashboard)
| Entity | Hex | Usage |
| :--- | :--- | :--- |
| Nestlé | `#D64545` | SVG bounding box, brand pill, SOS chart segment |
| Kellogg's | `#2F6FED` | SVG bounding box, brand pill, SOS chart segment |
| Post | `#E08A00` | SVG bounding box, brand pill, SOS chart segment |
| Other Cereal | `#64748B` | Fallback detection box |
| Success / Ready | `#15803D` | High confidence & backend ready indicator |
| Warning / Review | `#B45309` | Low confidence (`<60%`) review pill |

---

## 3. Typography (Bilingual EN + Simplified Chinese)

Load Google Fonts cleanly in `index.html`:
- **UI & Display Sans:** `'Inter', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif`
- **Editorial Quote Serif (Section 2 only):** `'Instrument Serif', 'Noto Serif SC', Georgia, serif`
- **Monospace / Telemetry (AI readout & shortcuts):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`

### Scale & Rules
- **Hero H1:** `clamp(2.5rem, 5.2vw, 4.25rem)`, weight `700`, line-height `1.06`, letter-spacing `-0.035em` (in `zh`, tighten letter-spacing to `-0.01em` and line-height `1.18` so CJK characters breathe cleanly).
- **Editorial Problem Quote:** `clamp(1.85rem, 3.6vw, 3.1rem)`, serif, weight `400`, line-height `1.22`, centered max-width `820px`.
- **Section H2:** `clamp(1.75rem, 3vw, 2.5rem)`, weight `600`, letter-spacing `-0.025em`.
- **Body Copy:** `15px–17px`, line-height `1.6`, max-width `62ch`.
- **Numbers & KPIs:** Always apply `font-variant-numeric: tabular-nums` on SOS percentages, facing counts, and confidence scores.

---

## 4. Section-by-Section Layout & Visual Blueprint

### A. Sticky Landing Navbar
- Height `64px`, sticky at top of `#landing`, `background: rgba(255, 255, 255, 0.86)` with `backdrop-filter: blur(12px)`, bottom border `1px solid var(--lp-border)`.
- **Important CSS Safety:** Do NOT use a bare `<nav>` tag inside `#landing` (because `styles.css

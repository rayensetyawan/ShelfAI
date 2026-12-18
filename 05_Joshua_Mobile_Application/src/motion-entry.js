import { animate, stagger, inView, scroll } from "motion";

// View and landing-page motion. Bundled by `npm run build` into motion.bundle.js (IIFE).
// .app is overflow:hidden and every <main class="view"> scrolls itself, so every scroll() and
// inView() on the landing page is bound to the #landing element (container / root), never to
// the window. Scroll-linked effects are scrubbed from one scroll() subscription, so they run
// forwards when scrolling down and in reverse when scrolling back up.
// When the user prefers reduced motion, only the navbar theme switch runs (it is state, not motion).

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const wideLayout = matchMedia("(min-width: 1100px)");
// Below 900px every band is taller than the screen, so pinned curtains would cover content before it
// is read. There the bands scroll normally and the boundary is marked by overlap and a light dim.
const pinLayout = matchMedia("(min-width: 900px)");
const EASE = [0.22, 1, 0.36, 1];
const landing = document.getElementById("landing");
let active = [];

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const mix = (from, to, progress) => from + (to - from) * progress;
const easeOut = (progress) => 1 - (1 - progress) ** 3;
const $$ = (selector, root = landing) => [...root.querySelectorAll(selector)];

function stopAnimations() {
  active.forEach((animation) => animation.cancel());
  active = [];
}

/* ---------- Dashboard views (unchanged behaviour) ---------- */

function enterDashboardView(main) {
  main.scrollTop = 0;
  active.push(animate(main, { opacity: [0, 1], y: [10, 0] }, { duration: 0.28, ease: "easeOut" }));
  const items = [...main.children].filter((child) => !child.hidden).slice(0, 6);
  if (items.length) active.push(animate(items, { opacity: [0, 1], y: [8, 0] }, { delay: stagger(0.035), duration: 0.3, ease: "easeOut" }));
}

/* ---------- Landing geometry ----------
 * Curtain sections are sticky, so getBoundingClientRect() reports where a pinned band is drawn,
 * not where it sits in the page. Positions are measured in document flow instead: each block's
 * top is the sum of the heights before it, and inner elements add their offsetTop chain. */

const geo = { vh: 1, header: 64, blocks: [], byEl: new Map() };
const measureHooks = [];
const scrubs = [];

function relTop(el, ancestor) {
  let top = 0;
  for (let node = el; node && node !== ancestor; node = node.offsetParent) top += node.offsetTop;
  return top;
}

function docTop(el) {
  const block = el.closest("#landing > *");
  const entry = geo.byEl.get(block);
  return entry ? entry.top + relTop(el, block) : 0;
}

function measure() {
  if (!landing || landing.hidden || !landing.offsetHeight) return;
  geo.vh = landing.clientHeight || 1;
  let top = 0;
  geo.blocks = [...landing.children].map((el) => {
    top += parseFloat(getComputedStyle(el).marginTop) || 0; // curtain overlap on narrow screens
    const entry = { el, top, height: el.offsetHeight, dark: el.classList.contains("lp-dark") };
    top += entry.height;
    return entry;
  });
  geo.byEl = new Map(geo.blocks.map((entry) => [entry.el, entry]));
  geo.header = geo.blocks[0] ? geo.blocks[0].height : 64;
  for (const hook of measureHooks) hook();
  update();
}

function update(y = landing.scrollTop) {
  for (const scrub of scrubs) scrub(y);
}

/* ---------- Navbar: light glass to dark glass the moment a dark band crosses under it ---------- */

function setupHeaderTheme() {
  const header = landing.querySelector(".lp-header");
  if (!header) return;
  header.dataset.theme = "light";
  scrubs.push((y) => {
    header.classList.toggle("is-scrolled", y > 8);
    // Later bands cover earlier ones, so the band under the navbar is the last one starting above its midline.
    const line = y + geo.header / 2;
    let dark = false;
    for (const entry of geo.blocks) {
      if (entry.el === header) continue;
      if (entry.top > line) break;
      dark = entry.dark;
    }
    const theme = dark ? "dark" : "light";
    if (header.dataset.theme !== theme) header.dataset.theme = theme;
  });
}

/* ---------- Curtains at every light/dark boundary ---------- */

function setupCurtains() {
  const blocks = [...landing.children].filter((el) => !el.classList.contains("lp-header"));
  blocks.forEach((el, index) => { el.style.zIndex = String(index + 1); });
  const pairs = [];
  for (let i = 0; i < blocks.length - 1; i += 1) {
    const out = blocks[i];
    const next = blocks[i + 1];
    if (out.classList.contains("lp-dark") === next.classList.contains("lp-dark")) continue;
    const scrim = document.createElement("div");
    scrim.className = "lp-scrim";
    scrim.setAttribute("aria-hidden", "true");
    out.append(scrim);
    out.classList.add("lp-pin");
    next.classList.add("lp-curtain-in");
    pairs.push({ out, next, scrim, parts: [...out.children].filter((child) => child !== scrim), last: -1 });
  }
  if (!pairs.length) return;
  landing.classList.add("lp-curtains");

  measureHooks.push(() => {
    for (const pair of pairs) {
      const height = geo.byEl.get(pair.out).height;
      // Tall bands pin when their bottom edge reaches the viewport bottom, so they are read in full first;
      // shorter bands pin right under the navbar so no sliver of the previous band shows above them.
      pair.out.style.setProperty("--lp-pin-top", `${Math.round(Math.min(geo.header, geo.vh - height))}px`);
      // Recede around the centre of the part still on screen.
      const centre = (Math.max(0, height - geo.vh) + height) / 2;
      for (const part of pair.parts) part.style.transformOrigin = `50% ${Math.round(centre - part.offsetTop)}px`;
      pair.last = -1;
    }
  });

  scrubs.push((y) => {
    for (const pair of pairs) {
      // 0 when the incoming band's top meets the viewport bottom, 1 when it reaches the top.
      const progress = clamp01((y + geo.vh - geo.byEl.get(pair.next).top) / geo.vh);
      if (progress === pair.last) continue;
      pair.last = progress;
      const pinned = pinLayout.matches;
      const transform = progress && pinned ? `translate3d(0, ${(progress * 24).toFixed(1)}px, 0) scale(${(1 - 0.045 * progress).toFixed(4)})` : "";
      for (const part of pair.parts) part.style.transform = transform;
      pair.scrim.style.opacity = ((pinned ? 0.6 : 0.35) * progress).toFixed(3);
    }
  });

  pinLayout.addEventListener("change", () => {
    for (const pair of pairs) pair.last = -1;
    measure();
  });

  // Keyboard users must not land on controls hidden under a curtain: bring the control into view.
  landing.addEventListener("focusin", (event) => {
    const block = event.target.closest("#landing > .lp-pin");
    if (!block) return;
    const top = docTop(event.target);
    const y = landing.scrollTop;
    if (top < y + geo.header || top > y + geo.vh - 40) landing.scrollTop = Math.max(0, top - geo.header - 32);
  });
}

/* ---------- Hero: copy recedes while the flanking cards come into focus ---------- */

function setupHeroChoreography() {
  const copy = landing.querySelector("[data-lp-copy]");
  const floats = $$("[data-lp-float-wrap]");
  let copyRange = 1;
  let heroHeight = 1;
  measureHooks.push(() => {
    copyRange = Math.max(1, docTop(copy) + copy.offsetHeight - geo.header);
    heroHeight = Math.max(1, geo.byEl.get(landing.querySelector(".lp-hero")).height);
  });

  scrubs.push((y) => {
    const p = clamp01(y / copyRange);
    copy.style.opacity = mix(1, 0.15, p).toFixed(3);
    copy.style.transform = p ? `translate3d(0, ${(-56 * p).toFixed(1)}px, 0) scale(${mix(1, 0.96, p).toFixed(4)})` : "";

    if (!wideLayout.matches) return;
    const focus = easeOut(clamp01(y / (geo.vh * 0.42)));
    const depth = clamp01(y / heroHeight);
    for (const el of floats) {
      const rest = 1 - focus;
      const x = Number(el.dataset.fromX) * rest;
      const dy = Number(el.dataset.fromY) * rest + Number(el.dataset.lpParallax) * depth;
      el.style.opacity = focus.toFixed(3);
      el.style.filter = rest > 0.001 ? `blur(${(8 * rest).toFixed(2)}px)` : "none";
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${mix(0.94, 1, focus).toFixed(4)})`;
    }
  });

  wideLayout.addEventListener("change", () => {
    for (const el of floats) {
      el.style.opacity = "";
      el.style.filter = "";
      el.style.transform = "";
    }
    update();
  });
}

/* ---------- Problem quote: words light up in reading order as the band scrolls through ---------- */

const MUTED = [71, 85, 105]; // #475569
function wordColour(lit) {
  const [r, g, b] = MUTED.map((channel) => Math.round(mix(channel, 255, lit)));
  return `rgb(${r}, ${g}, ${b})`;
}

function setupQuoteWords() {
  const quote = landing.querySelector("[data-lp-words]");
  if (!quote) return;
  let words = [];
  let start = 0;
  let end = 1;
  const collect = () => { words = $$(".lp-word", quote).map((el) => ({ el, lit: -1 })); };
  collect();
  measureHooks.push(() => {
    const top = docTop(quote);
    start = top - geo.vh * 0.85;
    end = top + quote.offsetHeight - geo.vh * 0.42;
  });
  scrubs.push((y) => {
    const lit = clamp01((y - start) / Math.max(1, end - start)) * words.length;
    words.forEach((word, i) => {
      const value = Math.round(clamp01(lit - i) * 100) / 100;
      if (value === word.lit) return;
      word.lit = value;
      word.el.style.color = wordColour(value);
    });
  });
  document.addEventListener("shelfai:lp-words", () => {
    collect();
    measure();
  });
}

/* ---------- Why ShelfAI: blur-to-sharp headline and the horizon sweep ---------- */

function setupWhyFocus() {
  const title = landing.querySelector("[data-lp-focus]");
  if (!title) return;
  let start = 0;
  let end = 1;
  measureHooks.push(() => {
    const top = docTop(title);
    start = top - geo.vh * 0.95;
    end = top + title.offsetHeight / 2 - geo.vh * 0.52;
  });
  scrubs.push((y) => {
    const p = easeOut(clamp01((y - start) / Math.max(1, end - start)));
    title.style.opacity = mix(0.25, 1, p).toFixed(3);
    title.style.filter = p < 0.999 ? `blur(${(8 * (1 - p)).toFixed(2)}px)` : "none";
    title.style.transform = `scale(${mix(0.96, 1, p).toFixed(4)})`;
  });
}

function setupHorizon() {
  const horizon = landing.querySelector(".lp-horizon");
  const reveal = horizon && horizon.querySelector(".lp-arc-reveal");
  if (!reveal) return;
  // The mask rectangle starts fully left of the arc and slides right, drawing the light from left to right.
  reveal.setAttribute("x", "-2600");
  inView(horizon, () => {
    animate(-2600, -200, {
      duration: 2.6,
      ease: [0.6, 0, 0.25, 1],
      onUpdate: (x) => reveal.setAttribute("x", x.toFixed(1)),
      onComplete: () => horizon.classList.add("is-lit"),
    });
  }, { root: landing, amount: 0.35 });
}

/* ---------- Pop-out reveals for headlines, badges, steps, cards and the final CTA ---------- */

function pop(targets, delay = 0) {
  return animate(targets, { opacity: [0, 1], y: [24, 0], scale: [0.96, 1] }, { delay, duration: 0.8, ease: EASE });
}

function setupReveals() {
  // Callbacks return nothing, so inView stops observing after the first reveal.
  const options = { root: landing, amount: 0.2, margin: "0px 0px -6% 0px" };
  for (const el of $$("[data-lp-reveal]")) {
    el.style.opacity = "0";
    inView(el, () => { pop(el); }, options);
  }
  for (const group of $$("[data-lp-stagger]")) {
    const children = [...group.children].filter((child) => child.getAttribute("aria-hidden") !== "true");
    for (const child of children) child.style.opacity = "0";
    inView(group, () => { pop(children, stagger(0.08)); }, options);
  }
  // Below 1100px the flanking cards sit in a grid under the demo and simply pop in.
  if (!wideLayout.matches) {
    for (const card of $$("[data-lp-float]")) {
      card.style.opacity = "0";
      inView(card, () => { pop(card); }, options);
    }
  }
}

/* ---------- Typed headline accent ---------- */

let typing = null;

function playTyping(delay = 0) {
  const host = landing.querySelector("[data-lp-type]");
  if (!host) return;
  const chars = $$(".lp-ch", host);
  const caret = host.querySelector(".lp-caret");
  if (typing) typing.stop();
  if (!chars.length || !caret) return;
  for (const ch of chars) ch.style.opacity = "0";
  host.prepend(caret);
  caret.classList.add("is-typing");
  let shown = 0;
  typing = animate(0, chars.length, {
    delay,
    duration: chars.length * 0.075,
    ease: "linear",
    onUpdate: (value) => {
      const next = Math.min(chars.length, Math.floor(value + 0.0001));
      while (shown < next) chars[shown++].style.opacity = "";
      chars[shown - 1]?.after(caret);
    },
    onComplete: () => {
      for (const ch of chars) ch.style.opacity = "";
      host.append(caret);
      caret.classList.remove("is-typing");
    },
  });
}

/* ---------- Hero entrance ---------- */

function enterLanding() {
  landing.scrollTop = 0;
  const copy = $$("[data-lp-hero]");
  const demo = landing.querySelector("[data-lp-demo-main]");
  if (copy.length) active.push(animate(copy, { opacity: [0, 1], y: [24, 0], scale: [0.96, 1] }, { delay: stagger(0.08), duration: 0.8, ease: EASE }));
  if (demo) active.push(animate(demo, { opacity: [0, 1], y: [36, 0], scale: [0.98, 1] }, { delay: 0.2, duration: 0.9, ease: EASE }));
  playTyping(0.55);

  // Restart the scan sweep and let each box appear as the beam passes over it.
  const sweep = landing.querySelector(".lp-sweep");
  if (sweep) {
    sweep.style.animation = "none";
    void sweep.offsetWidth;
    sweep.style.animation = "";
  }
  for (const rect of $$("#lp-boxes .lp-box > rect:first-child")) {
    const x = Number(rect.getAttribute("x")) + Number(rect.getAttribute("width")) / 2;
    active.push(animate(rect, { opacity: [0, 1], transform: ["scale(0.9)", "scale(1)"] }, { delay: 0.85 + (x / 1200) * 3.1, duration: 0.45, ease: EASE }));
  }
  requestAnimationFrame(measure);
}

/* ---------- Feedback for demo and tab interactions ---------- */

const leaving = new Map();

document.addEventListener("shelfai:lp-step", (event) => {
  if (reduceMotion.matches || landing.hidden) return;
  const { panel, previous, direction = 1 } = event.detail;
  if (leaving.has(panel)) {
    leaving.get(panel).stop();
    leaving.delete(panel);
    panel.classList.remove("is-leaving");
    panel.removeAttribute("aria-hidden");
  }
  if (previous && previous !== panel) {
    previous.hidden = false;
    previous.classList.add("is-leaving");
    previous.setAttribute("aria-hidden", "true");
    const exit = animate(previous, { opacity: [1, 0], y: [0, -14 * direction] }, { duration: 0.22, ease: "easeIn" });
    leaving.set(previous, exit);
    exit.then(() => {
      if (leaving.get(previous) !== exit) return;
      leaving.delete(previous);
      previous.classList.remove("is-leaving");
      previous.removeAttribute("aria-hidden");
      previous.style.opacity = "";
      previous.style.transform = "";
      const selected = landing.querySelector(`.lp-step[aria-controls="${previous.id}"]`);
      previous.hidden = !selected || selected.getAttribute("aria-selected") !== "true";
    });
  }
  animate(panel, { opacity: [0, 1], y: [18 * direction, 0] }, { delay: previous ? 0.1 : 0, duration: 0.5, ease: EASE });
});

document.addEventListener("shelfai:lp-boxes", (event) => {
  if (reduceMotion.matches || landing.hidden) return;
  const marks = event.detail.layer.querySelectorAll(".lp-box > rect, .lp-box > .lp-tag");
  if (marks.length) animate(marks, { opacity: [0, 1] }, { delay: stagger(0.025), duration: 0.35, ease: "easeOut" });
});

document.addEventListener("shelfai:lp-title", () => {
  if (reduceMotion.matches || landing.hidden) return;
  playTyping(0.1);
});

/* ---------- Router hook ---------- */

function enterView(view) {
  stopAnimations();
  if (view === "landing") requestAnimationFrame(measure);
  if (reduceMotion.matches) return;
  const main = document.getElementById(view);
  if (!main || main.hidden) return;
  if (view === "landing") enterLanding();
  else enterDashboardView(main);
}

if (landing) {
  setupHeaderTheme();
  if (!reduceMotion.matches) {
    setupCurtains();
    setupHeroChoreography();
    setupQuoteWords();
    setupWhyFocus();
    setupHorizon();
    setupReveals();
  }
  // One scroll subscription on the #landing container drives every scrubbed effect, both directions.
  scroll((_, info) => update(info.y.current), { container: landing });
  const resize = new ResizeObserver(() => measure());
  for (const block of landing.children) resize.observe(block);
  resize.observe(landing);
  if (document.fonts) document.fonts.ready.then(measure);
  measure();
}

document.addEventListener("shelfai:route", (event) => enterView(event.detail.view));
enterView(["landing", "scan", "analysis"].find((id) => document.getElementById(id) && !document.getElementById(id).hidden) || "home");

document.addEventListener("shelfai:results", () => {
  if (reduceMotion.matches) return;
  const sections = [...document.querySelectorAll("#result > *")].filter((item) => !item.hidden);
  if (sections.length) active.push(animate(sections, { opacity: [0, 1], y: [8, 0] }, { delay: stagger(0.035), duration: 0.28, ease: "easeOut" }));
});

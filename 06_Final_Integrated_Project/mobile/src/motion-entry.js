import { animate, stagger, inView, scroll } from "motion";

// View and landing-page motion. Bundled by `npm run build` into motion.bundle.js (IIFE).
// .app is overflow:hidden and every <main class="view"> scrolls itself, so every scroll() and
// inView() on the landing page is bound to the #landing element (container / root), never to
// the window. Scroll-linked effects are scrubbed from one scroll() subscription, so they run
// forwards when scrolling down and in reverse when scrolling back up.
// When the user prefers reduced motion, the navbar theme switch (it is state, not motion) and the hero
// transition (the reader's own scrolling moves it) still run; everything that plays by itself is skipped.

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const scrubLayout = matchMedia("(min-width: 768px)"); // the pinned hero; phones keep the plain flow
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
const smooth = (progress) => progress * progress * (3 - 2 * progress);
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
const layoutHooks = []; // set sizes, before anything is measured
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
  geo.header = landing.querySelector(".lp-header")?.offsetHeight || 64;
  for (const hook of layoutHooks) hook();
  let top = 0;
  geo.blocks = [...landing.children].map((el) => {
    top += parseFloat(getComputedStyle(el).marginTop) || 0; // curtain overlap on narrow screens
    const entry = { el, top, height: el.offsetHeight, dark: el.classList.contains("lp-dark") };
    top += entry.height;
    return entry;
  });
  geo.byEl = new Map(geo.blocks.map((entry) => [entry.el, entry]));
  for (const hook of measureHooks) hook();
  update();
}

function update(y = landing.scrollTop) {
  if (!geo.blocks?.length) return; // the dashboard was opened directly: nothing is measured yet
  for (const scrub of scrubs) scrub(y);
}

/* ---------- Navbar: dark glass over the dark hero and bands, light glass over the white ones ----------
 * The hero is dark above a curve and white below it (.lp-sky in landing.css). The backdrop's box runs from the ends of
 * that curve down to its lowest point, so two thirds of the way down it lies the curve's average height: that is
 * the hero's edge for the navbar, which changes there as it does at every straight edge further down. */

const sky = { els: landing ? $$(".lp-sky") : [], low: 0, edge: 0, lift: () => 0 };

function setupHeaderTheme() {
  const header = landing.querySelector(".lp-header");
  if (!header) return;
  const hero = landing.querySelector(".lp-hero");
  measureHooks.push(() => {
    const [box] = sky.els;
    sky.low = docTop(box) + box.offsetHeight;
    sky.edge = sky.low - box.offsetHeight / 3;
  });
  scrubs.push((y) => {
    header.classList.toggle("is-scrolled", y > 8);
    // Later bands cover earlier ones, so the band under the navbar is the last one starting above its midline.
    const line = y + geo.header / 2;
    let dark = sky.edge - sky.lift(y) > line;
    for (const entry of geo.blocks) {
      if (entry.el === header || entry.el === hero) continue;
      if (entry.top > line) break;
      dark = entry.dark;
    }
    const theme = dark ? "dark" : "light";
    if (header.dataset.theme !== theme) header.dataset.theme = theme;
    hero.classList.toggle("is-rim-away", sky.low - sky.lift(y) < y); // off the screen: landing.css rests the curve's light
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
    const block = event.target.closest("#landing > .lp-pin:not(.is-scrub)"); // the hero handles its own focus
    if (!block || event.target.tabIndex < 0) return; // navbar links focus headings and scroll by themselves
    const top = docTop(event.target);
    const y = landing.scrollTop;
    if (top < y + geo.header || top > y + geo.vh - 40) landing.scrollTop = Math.max(0, top - geo.header - 32);
  });
}

/* ---------- Hero to demo: one change of depth, scrubbed by the scroll ----------
 * From 768px up the hero copy and its floating tiles stay pinned under the navbar, blurring and fading back,
 * while the demo window rises over them, scales down to fit the screen and gathers its three cards. Every style
 * is worked out from the scroll position alone, so scrolling back up plays the same frames in reverse.
 *
 * The rise itself is the page's own scroll: landing.css makes the copy and the demo's stage sticky. The stage
 * fills the screen under the navbar, so the page's scroll position when it pins is where the transition ends.
 * The dark backdrop climbs a little faster than the page: by the end its curve has left the screen and the demo
 * stands on white. */

const DEMO_WIDTH = 920; // the window at full size, as in landing.css
const DEMO_CHROME = 144; // height of its title bar, toolbar and readout; the shelf between them is 5:3
const CARD_ROW = 248; // two of the cards in a row under the window, with the gap above them
const SMALL_TEXT = 0.86; // short screens get a narrower window before its text goes below this scale
const START_SCALE = 1.09; // how much larger than full size the window waits under the hero
const SKY_CLEAR = 48; // px between the top of the screen and the backdrop's curve once the demo has settled
const REST = 150; // ms without a scroll before the moving layers are given back
const BLUR = 10; // px, at its strongest
const MIN_BLUR = 0.7; // px: anything softer is hard to see, and the slowest of the shaders below are for those

function setupHeroScrub() {
  const hero = landing.querySelector(".lp-hero");
  const pin = hero.querySelector(".lp-hero-pin");
  const copy = hero.querySelector("[data-lp-copy]");
  const frame = hero.querySelector(".lp-demo-frame");
  const demo = hero.querySelector(".lp-demo");
  const zoom = hero.querySelector(".lp-demo-zoom");
  const main = hero.querySelector("[data-lp-demo-main]");
  const reveal = { mini: [0.25, 0.7], left: [0.35, 0.85], right: [0.45, 0.95] }; // each card's part of the scroll
  const cards = $$("[data-lp-float-wrap]", hero).map((el) => ({
    el,
    span: reveal[el.querySelector("[data-lp-float]").dataset.lpFloat],
    x: Number(el.dataset.fromX), // where it starts, tucked in towards the window
    y: Number(el.dataset.fromY),
    top: 0,
  }));
  const vars = new Map();
  let on = false;
  let stacked = false;
  let from = 1; // the window's scale at the start and at the end
  let fit = 1;
  let start = 0; // scroll positions: the copy pins, the demo settles, the next band starts to rise
  let end = 1;
  let release = 1;
  let lift = 0; // how far the backdrop climbs on top of the page's own scroll
  let last = -1;
  let rest = 0;
  let warm = false;

  function setVar(name, value) {
    if (vars.get(name) === value) return;
    vars.set(name, value);
    hero.style.setProperty(name, value);
  }

  function clear() {
    for (const name of vars.keys()) hero.style.removeProperty(name);
    vars.clear();
    clearTimeout(rest);
    hero.classList.remove("is-receded", "is-stacked", "is-moving");
    main.style.removeProperty("scale");
    for (const el of [copy, zoom, ...sky.els, ...cards.map((card) => card.el)]) {
      for (const name of ["opacity", "filter", "transform", "pointer-events"]) el.style.removeProperty(name);
    }
  }

  // Chromium compiles a shader the first time it draws each class of blur, and the page stands still meanwhile. Draw
  // one of each while the hero appears, on a speck too faint to see, so that none is left for the first scroll.
  async function warmBlur() {
    const speck = document.createElement("div");
    speck.className = "lp-speck";
    speck.setAttribute("aria-hidden", "true");
    speck.append(document.createElement("i"));
    hero.append(speck);
    for (const radius of [1, 2, 4, 5, 6]) { // in device pixels, one per class
      speck.style.filter = `blur(${radius / devicePixelRatio}px)`;
      for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame);
    }
    speck.remove();
  }

  // Nothing here may depend on the height of the copy: a language switch changes that, and it must not
  // resize the hero a second time.
  layoutHooks.push(() => {
    if (scrubLayout.matches !== on) {
      on = scrubLayout.matches;
      hero.classList.toggle("is-scrub", on);
      if (!on) clear();
    }
    if (!on) return;
    if (!warm) {
      warm = true;
      warmBlur();
    }
    const room = landing.clientWidth;
    const stage = Math.max(400, geo.vh - geo.header); // a phone on its side scrolls the last bit into view
    const tallest = stage - 2 * Math.max(14, stage * 0.036);
    const gutter = parseFloat(getComputedStyle(frame).paddingLeft);
    const plan = (widest, area) => {
      const legible = Math.max(600, (area / SMALL_TEXT - DEMO_CHROME) / 0.6);
      const width = 2 * Math.round(Math.min(DEMO_WIDTH, widest, legible) / 2);
      return { width, area, shown: width * Math.min(1, area / (DEMO_CHROME + 0.6 * width)) };
    };
    // The cards hang over both sides of the window. Where the screen is too narrow for that and tall enough
    // (a tablet held upright) two of them stand in a row under it instead, which hides none of the shelf.
    const beside = plan(room * 0.76 - 10, tallest);
    const below = plan(room - 2 * gutter, tallest - CARD_ROW);
    stacked = !wideLayout.matches && below.shown >= beside.shown;
    hero.classList.toggle("is-stacked", stacked);
    const { width, area } = stacked ? below : beside;
    setVar("--lp-demo-w", `${width}px`);
    const fitWidth = 2 * Math.round((width * Math.min(1, area / main.offsetHeight)) / 2);
    fit = fitWidth / width;
    from = Math.min(DEMO_WIDTH * START_SCALE, room - gutter) / width;
    const hold = Math.round(Math.min(160, Math.max(110, stage * 0.2)));
    setVar("--lp-stage-top", `${geo.header}px`);
    setVar("--lp-stage-h", `${stage}px`);
    setVar("--lp-stage-hold", `${hold}px`);
    setVar("--lp-fit", fit.toFixed(5));
    setVar("--lp-fit-w", `${fitWidth}px`);
    setVar("--lp-fit-h", `${Math.round(main.offsetHeight * fit)}px`);
    setVar("--lp-side", `${(room - fitWidth) / 2}px`);
    setVar("--lp-card-scale", (0.8 + 0.2 * clamp01((room - 758) / 432)).toFixed(3));
    setVar("--lp-demo-top", `${Math.floor((stage - demo.offsetHeight) / 2)}px`);
  });

  measureHooks.push(() => {
    if (!on) return;
    // A copy taller than the screen first scrolls until its buttons are in view, then pins.
    const block = copy.parentElement;
    const copyTop = Math.min(geo.header, geo.vh - block.offsetTop - block.offsetHeight);
    setVar("--lp-copy-top", `${copyTop}px`);
    start = geo.header - copyTop;
    end = Math.max(start + 1, pin.offsetHeight + parseFloat(getComputedStyle(frame).marginTop));
    release = end + parseFloat(vars.get("--lp-stage-hold"));
    lift = Math.max(0, sky.low - end + SKY_CLEAR);
    for (const card of cards) card.top = card.el.offsetTop;
    last = -1;
  });

  const progress = (y) => clamp01((y - start) / (end - start));
  sky.lift = (y) => (on ? lift * progress(y) : 0);

  // p is the progress, 0 to 1. While the scroll moves them, the backdrop, the copy, the window and the cards are layers
  // of their own (is-moving in landing.css), so no frame has to paint them again. The window is then painted once at its
  // largest and scaled down from there, which keeps it sharp in both directions. At rest everything is painted at
  // its exact size.
  function draw(p, moving) {
    hero.classList.toggle("is-moving", moving);
    for (const box of sky.els) box.style.transform = p ? `translateY(${(-lift * p).toFixed(1)}px)` : "";
    const away = smooth(clamp01(p / 0.9)); // 0 sharp and close, 1 gone
    copy.style.opacity = away ? (1 - away).toFixed(3) : "";
    copy.style.filter = BLUR * away >= MIN_BLUR && away < 1 ? `blur(${(BLUR * away).toFixed(2)}px)` : "";
    copy.style.transform = away ? `scale(${mix(1, 0.94, away).toFixed(4)})` : "";
    // From here on the copy is background: it lets clicks through to the demo and its tiles hold still.
    hero.classList.toggle("is-receded", p >= 0.45);
    const scale = mix(from, fit, smooth(p));
    const shown = (moving ? scale / from : scale).toFixed(5);
    main.style.scale = moving ? String(from) : "";
    zoom.style.transform = Number(shown) === 1 ? "" : `scale(${shown})`;
    const taller = scale / fit - 1; // while the window is larger, the spot beside each card sits lower
    for (const card of cards) {
      const t = easeOut(clamp01((p - card.span[0]) / (card.span[1] - card.span[0])));
      const x = (stacked ? 0 : card.x) * (1 - t);
      const dy = (stacked ? 28 : card.y) * (1 - t) + card.top * taller;
      const { style } = card.el;
      style.opacity = t < 1 ? Math.min(1, t * 1.5).toFixed(3) : "";
      style.transform = p < 1 ? `translate3d(${x.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${mix(0.92, 1, t).toFixed(4)})` : "";
      style.pointerEvents = t < 0.5 ? "none" : "";
    }
  }

  scrubs.push((y) => {
    if (!on) return;
    const p = progress(y);
    if (p === last) return;
    const moving = last >= 0; // -1 after a layout change, which is drawn at rest straight away
    last = p;
    draw(p, moving);
    clearTimeout(rest);
    if (moving) rest = setTimeout(draw, REST, p, false);
  });

  // Keyboard focus brings its half of the transition back into view: the buttons at the start, the demo at the end.
  hero.addEventListener("focusin", (event) => {
    if (!on || !event.target.matches(":focus-visible")) return;
    const y = landing.scrollTop;
    if (demo.contains(event.target)) {
      if (y < end || y > release) landing.scrollTop = end;
    } else if (y > mix(start, end, 0.15)) {
      landing.scrollTop = start;
    }
  });

  scrubLayout.addEventListener("change", measure);
}

/** Below 768px nothing is pinned: the copy fades a little as it scrolls away. */
function setupHeroFade() {
  const copy = landing.querySelector("[data-lp-copy]");
  let range = 1;
  measureHooks.push(() => { range = Math.max(1, docTop(copy) + copy.offsetHeight - geo.header); });
  scrubs.push((y) => {
    if (scrubLayout.matches) return;
    const p = clamp01(y / range);
    copy.style.opacity = mix(1, 0.15, p).toFixed(3);
    copy.style.transform = p ? `translate3d(0, ${(-56 * p).toFixed(1)}px, 0) scale(${mix(1, 0.96, p).toFixed(4)})` : "";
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
  // Below 768px the flanking cards sit in a grid under the demo and simply pop in.
  if (!scrubLayout.matches) {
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

// The four How it Works cards (slide in, inner cascade, live loop) are choreographed in landing.js,
// which owns the shelfai:lp-step event, so nothing here animates the panels.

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
  // Windows reports reduced motion whenever its animations are off, so this one is not behind that switch.
  setupHeroScrub();
  if (!reduceMotion.matches) {
    setupCurtains();
    setupHeroFade();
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
  resize.observe(landing.querySelector("[data-lp-demo-main]")); // its height decides the hero's fit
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

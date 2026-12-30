"use strict";
// Landing page behaviour: the vector shelf demo, typed headline and scroll-lit quote markup,
// step tabs, the tech marquee, in-page scrolling and the mobile menu. Everything is scoped to
// #landing; the dashboard (app.js) is untouched by this file. Motion lives in motion-entry.js.

(function () {
  const landing = document.getElementById("landing");
  if (!landing) return;

  const i18n = window.ShelfAILandingI18n || { t: (key) => key, lang: "en" };
  const t = (key, vars) => i18n.t(key, vars);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const SVG_NS = "http://www.w3.org/2000/svg";

  const BRANDS = {
    Nestle: { label: "Nestlé", color: "#D64545" },
    "Kellogg's": { label: "Kellogg's", color: "#2F6FED" },
    Post: { label: "Post", color: "#E08A00" },
  };

  /*
   * Hero shelf: an illustration, not a photo. Each product is drawn from this list and the
   * detection boxes, chip counts and Share of Shelf panel are all computed from the same list,
   * so the numbers on screen always match the boxes shown. Names come from the model's SKU
   * catalog; confidences are illustrative and labelled as such under the demo.
   */
  const SHELF_TOPS = [330, 640];
  const PRODUCTS = [
    { brand: "Nestle", product: "Milo", lines: ["Milo"], conf: 0.88, row: 0, x: 120, w: 150, h: 232, fill: "#6B3A25", bits: ["#3B1D10"] },
    { brand: "Nestle", product: "Koko Krunch", lines: ["Koko", "Krunch"], conf: 0.77, row: 0, x: 286, w: 140, h: 218, fill: "#9A3F22", bits: ["#4A230F"] },
    { brand: "Kellogg's", product: "Froot Loops", lines: ["Froot", "Loops"], conf: 0.94, row: 0, x: 442, w: 150, h: 236, fill: "#2F6FED", bits: ["#FF6B6B", "#FFD166", "#4ADE80"] },
    { brand: "Kellogg's", product: "Froot Loops", lines: ["Froot", "Loops"], conf: 0.91, row: 0, x: 608, w: 150, h: 236, fill: "#2F6FED", bits: ["#FF6B6B", "#FFD166", "#4ADE80"] },
    { brand: "Post", product: "Fruity Pebbles", lines: ["Fruity", "Pebbles"], conf: 0.83, row: 0, x: 774, w: 140, h: 210, fill: "#EE9B12", bits: ["#F472B6", "#60A5FA", "#FACC15"] },
    { brand: "Post", product: "Honey Bunches of Oats", lines: ["Honey", "Bunches"], conf: 0.74, row: 0, x: 930, w: 150, h: 226, fill: "#D99A2B", bits: ["#F6D58A"] },
    { brand: "Kellogg's", product: "Corn Flakes Original", lines: ["Corn", "Flakes"], conf: 0.89, row: 1, x: 130, w: 150, h: 240, fill: "#C8263E", bits: ["#F2B544"] },
    { brand: "Kellogg's", product: "Corn Flakes Original", lines: ["Corn", "Flakes"], conf: 0.86, row: 1, x: 296, w: 150, h: 240, fill: "#C8263E", bits: ["#F2B544"] },
    { brand: "Kellogg's", product: "Coco Pops", lines: ["Coco", "Pops"], conf: 0.81, row: 1, x: 462, w: 140, h: 214, fill: "#2552D0", bits: ["#4A230F"] },
    { brand: "Nestle", product: "Cheerios 4 Whole Grains", lines: ["Cheerios"], conf: 0.72, row: 1, x: 618, w: 140, h: 226, fill: "#C4462B", bits: ["#E8B04B"] },
    { brand: "Nestle", product: "Golden Grahams", lines: ["Golden", "Grahams"], conf: 0.66, row: 1, x: 774, w: 140, h: 212, fill: "#A6582A", bits: ["#E3A048"] },
    { brand: "Post", product: "Cocoa Pebbles", lines: ["Cocoa", "Pebbles"], conf: 0.69, row: 1, x: 930, w: 140, h: 208, fill: "#D8841B", bits: ["#3B1D10"] },
  ].map((p) => {
    const y = SHELF_TOPS[p.row] - p.h;
    return { ...p, y, box: [p.x - 7, y - 7, p.x + p.w + 7, SHELF_TOPS[p.row] + 7] };
  });

  /*
   * Step 3 thumbnail: real predictions from the deployed model (YOLO11s, seed2026_800 best.pt) on the
   * 1200 x 900 sample photo in assets/ (POST /analyze?conf=0.05), the six boxes at conf >= 0.35 that the
   * Step 4 mock is built from. `sku`, `conf` and `norm` (bbox_norm) are the API's own values; they feed the
   * JSON panel and the threshold slider demo. `brand` is the label the mock draws (it drives the box colour).
   */
  const PHOTO_DETECTIONS = [
    { brand: "Kellogg's", sku: "froot_loops", conf: 0.9219, box: [501.94, 100.81, 745.33, 451.21], norm: [0.418283, 0.112011, 0.621108, 0.501344] },
    { brand: "Kellogg's", sku: "froot_loops", conf: 0.923, box: [758.15, 58.65, 1022.37, 449.35], norm: [0.631792, 0.065167, 0.851975, 0.499278] },
    { brand: "Nestle", sku: "milo", conf: 0.4834, box: [241.16, 141.32, 506.22, 462.5], norm: [0.200967, 0.157022, 0.42185, 0.513889] },
    { brand: "Kellogg's", sku: "corn_flakes", conf: 0.6623, box: [389.87, 496.9, 621.42, 842.95], norm: [0.324892, 0.552111, 0.51785, 0.936611] },
    { brand: "Kellogg's", sku: "corn_flakes", conf: 0.4661, box: [625.31, 485.66, 841.57, 812.75], norm: [0.521092, 0.539622, 0.701308, 0.903056] },
    { brand: "Nestle", sku: "quaker_rolled_oats", conf: 0.4055, box: [0.09, 598.68, 44.23, 893.16], norm: [0.000075, 0.6652, 0.036858, 0.9924] },
  ];

  const state = { brand: "all", mode: "boxes", active: null };

  const $ = (selector, root = landing) => root.querySelector(selector);
  const $$ = (selector, root = landing) => [...root.querySelectorAll(selector)];
  const pct = (value) => `${Math.round(value * 100)}%`;
  const share = (value) => `${value === 0 || value === 100 ? value : value.toFixed(1)}`;
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };

  /* ---------- Vector shelf ---------- */

  function drawProduct(p) {
    const g = svg("g", { class: "lp-prod", "data-brand": p.brand, transform: `translate(${p.x} ${p.y})` });
    const face = p.w - 12; // width of the front face; the last 12 units are the shaded side
    const cx = face / 2;
    g.append(svg("rect", { width: p.w, height: p.h, rx: 7, fill: p.fill }));
    g.append(svg("path", { d: `M${face} 0H${p.w - 7}a7 7 0 0 1 7 7V${p.h - 7}a7 7 0 0 1-7 7H${face}Z`, fill: "#000", "fill-opacity": 0.16 }));
    g.append(svg("rect", { x: 8, y: 7, width: face - 16, height: 3, rx: 1.5, fill: "#fff", "fill-opacity": 0.35 }));
    g.append(svg("rect", { x: 14, y: 22, width: face - 28, height: 28, rx: 14, fill: "#fff", "fill-opacity": 0.95 }));
    const brand = svg("text", { x: cx, y: 37, "text-anchor": "middle", "dominant-baseline": "middle", class: "lp-prod-brand", fill: p.fill });
    brand.textContent = BRANDS[p.brand].label;
    g.append(brand);
    p.lines.forEach((line, i) => {
      const text = svg("text", { x: cx, y: 82 + i * 22, "text-anchor": "middle", class: "lp-prod-name", fill: "#fff" });
      text.textContent = line;
      g.append(text);
    });
    const by = p.h - 46;
    g.append(svg("path", { d: `M${cx - 40} ${by}H${cx + 40}A40 30 0 0 1 ${cx - 40} ${by}Z`, fill: "#fff", "fill-opacity": 0.94 }));
    [[-22, -7, 8], [-5, -11, 8.5], [13, -8, 8], [27, -3, 6.5], [-31, -2, 6]].forEach(([dx, dy, r], i) => {
      g.append(svg("circle", { cx: cx + dx, cy: by + dy, r, fill: p.bits[i % p.bits.length] }));
    });
    g.append(svg("ellipse", { cx, cy: by, rx: 40, ry: 5, fill: "#fff" }));
    return g;
  }

  const productLayer = $("#lp-shelf-products");
  const productNodes = PRODUCTS.map(drawProduct);
  productLayer.replaceChildren(...productNodes);

  /* ---------- Live demo: filters, boxes and Share of Shelf ---------- */

  const boxLayer = $("#lp-boxes");
  const readout = $("#lp-readout");

  function summary(list = PRODUCTS) {
    const counts = { Nestle: 0, "Kellogg's": 0, Post: 0 };
    for (const d of list) counts[d.brand] += 1;
    const total = list.length;
    const avg = total ? list.reduce((sum, d) => sum + d.conf, 0) / total : null;
    return { counts, total, avg };
  }

  function describe(d, key) {
    return t(key, { brand: BRANDS[d.brand].label, product: d.product, score: pct(d.conf) });
  }

  function renderReadout() {
    const d = state.active === null ? null : PRODUCTS[state.active];
    if (!d) {
      readout.textContent = t("demo.hint");
      return;
    }
    const dot = document.createElement("span");
    dot.className = "lp-readout-dot";
    dot.style.background = BRANDS[d.brand].color;
    readout.replaceChildren(dot, describe(d, "demo.readout"));
  }

  function setActive(index) {
    state.active = index;
    $$(".lp-box", boxLayer).forEach((node, i) => {
      node.classList.toggle("is-active", i === index);
      node.classList.toggle("is-muted", index !== null && i !== index);
    });
    renderReadout();
  }

  function renderBoxes() {
    const scores = state.mode === "scores";
    const nodes = PRODUCTS.map((d, index) => {
      const [x1, y1, x2, y2] = d.box;
      const group = svg("g", { class: "lp-box", "data-brand": d.brand });
      group.style.setProperty("--c", BRANDS[d.brand].color);
      if (state.brand !== "all" && d.brand !== state.brand) group.classList.add("is-dim");
      const rect = svg("rect", {
        x: x1, y: y1, width: x2 - x1, height: y2 - y1, rx: 9,
        tabindex: 0, role: "button", "aria-label": describe(d, "demo.boxAria"),
      });
      rect.addEventListener("pointerenter", () => setActive(index));
      rect.addEventListener("focus", () => setActive(index));
      rect.addEventListener("click", () => setActive(index));
      group.append(rect);
      if (scores) {
        const label = pct(d.conf);
        const width = 26 + label.length * 15;
        const tagX = Math.min(Math.max(x1, 4), 1196 - width);
        const tag = svg("g", { class: "lp-tag", "aria-hidden": "true" });
        tag.append(svg("rect", { x: tagX, y: y1 - 38, width, height: 32, rx: 8 }));
        const text = svg("text", { x: tagX + width / 2, y: y1 - 21 });
        text.textContent = label;
        tag.append(text);
        group.append(tag);
      }
      return group;
    });
    boxLayer.replaceChildren(...nodes);
    productNodes.forEach((node, i) => node.classList.toggle("is-dim", state.brand !== "all" && PRODUCTS[i].brand !== state.brand));
    state.active = null;
    renderReadout();
    document.dispatchEvent(new CustomEvent("shelfai:lp-boxes", { detail: { layer: boxLayer } }));
  }

  function renderSummary() {
    const all = summary();
    const focus = state.brand === "all" ? null : state.brand;
    const picked = focus ? summary(PRODUCTS.filter((d) => d.brand === focus)) : all;

    $("[data-count='all']").textContent = all.total;
    for (const brand of Object.keys(BRANDS)) {
      $(`[data-count="${brand}"]`).textContent = all.counts[brand];
      const row = $(`#lp-sos-rows [data-brand="${brand}"]`);
      const value = all.total ? (all.counts[brand] / all.total) * 100 : 0;
      row.querySelector(".lp-sos-pct").textContent = `${share(value)}%`;
      row.querySelector(".lp-sos-bar i").style.transform = `scaleX(${value / 100})`;
      row.classList.toggle("is-dim", Boolean(focus) && focus !== brand);
      row.classList.toggle("is-focus", focus === brand);
    }

    // Share of Shelf panel follows the brand filter: whole shelf, or one brand's facings and share.
    $("#lp-sos-total").textContent = picked.total;
    const label = $("#lp-sos-label");
    const avgLine = $("#lp-sos-avg");
    if (focus) {
      label.textContent = t("sos.brandFacings", { brand: BRANDS[focus].label });
      avgLine.textContent = t("sos.share", { n: share((all.counts[focus] / all.total) * 100) });
    } else {
      label.textContent = t("sos.total");
      avgLine.textContent = t("sos.avg", { n: Math.round(all.avg * 100) });
    }
    const status = $("#lp-sos-status");
    const high = picked.avg !== null && picked.avg >= 0.6;
    status.dataset.i18n = high ? "sos.high" : "sos.review";
    status.textContent = t(status.dataset.i18n);
    status.classList.toggle("lp-status-good", high);
    status.classList.toggle("lp-status-warn", !high);

    // Live analysis card: whole-shelf status.
    $("#lp-live-facings").textContent = all.total;
    $("#lp-live-brands").textContent = t("tele.sosVal", { n: Object.values(all.counts).filter(Boolean).length });
    $("#lp-live-avg").textContent = t("tele.checkVal", { n: Math.round(all.avg * 100) });
  }

  function renderDemo() {
    renderBoxes();
    renderSummary();
  }

  for (const chip of $$(".lp-chip")) {
    chip.addEventListener("click", () => {
      state.brand = chip.dataset.brand;
      for (const other of $$(".lp-chip")) other.setAttribute("aria-pressed", String(other === chip));
      renderDemo();
    });
  }
  for (const button of $$(".lp-seg [data-mode]")) {
    button.addEventListener("click", () => {
      state.mode = button.dataset.mode;
      for (const other of $$(".lp-seg [data-mode]")) other.setAttribute("aria-pressed", String(other === button));
      renderBoxes();
    });
  }
  boxLayer.addEventListener("pointerleave", () => setActive(null));
  boxLayer.addEventListener("focusout", (event) => { if (!boxLayer.contains(event.relatedTarget)) setActive(null); });

  // Step 3 thumbnail on the real photo.
  const miniLayer = $(".lp-mini-boxes");
  if (miniLayer) {
    miniLayer.replaceChildren(...PHOTO_DETECTIONS.map((d) => {
      const [x1, y1, x2, y2] = d.box;
      const rect = svg("rect", { x: x1, y: y1, width: x2 - x1, height: y2 - y1, rx: 6 });
      rect.style.setProperty("--c", BRANDS[d.brand].color);
      return rect;
    }));
  }

  /* ---------- Typed headline and scroll-lit quote (markup only; motion-entry.js animates) ---------- */

  function renderTitle() {
    const host = $("[data-lp-type]");
    if (!host) return;
    const chars = [...t("hero.titleB")].map((ch) => {
      const span = document.createElement("span");
      span.className = "lp-ch";
      span.textContent = ch;
      return span;
    });
    const caret = document.createElement("span");
    caret.className = "lp-caret";
    host.replaceChildren(...chars, caret);
    document.dispatchEvent(new CustomEvent("shelfai:lp-title", { detail: { host } }));
  }

  // Chinese is lit character by character, with closing punctuation kept on the character before it.
  function tokens(text) {
    if (i18n.lang !== "zh") return text.split(/\s+/).filter(Boolean);
    const out = [];
    for (const ch of text) {
      if (out.length && /[，。、；：！？）」』]/.test(ch)) out[out.length - 1] += ch;
      else out.push(ch);
    }
    return out;
  }

  function renderWords() {
    for (const host of $$("[data-lp-words]")) {
      const list = tokens(t(host.dataset.lpWords));
      const nodes = [];
      list.forEach((token, i) => {
        const span = document.createElement("span");
        span.className = "lp-word";
        span.textContent = (i === 0 ? "\u201C" : "") + token + (i === list.length - 1 ? "\u201D" : "");
        nodes.push(span);
        if (i18n.lang !== "zh" && i < list.length - 1) nodes.push(document.createTextNode(" "));
      });
      host.replaceChildren(...nodes);
    }
    document.dispatchEvent(new CustomEvent("shelfai:lp-words"));
  }

  /* ---------- Tech stack marquee: a hidden duplicate track makes the loop seamless ---------- */

  const marquee = $("[data-lp-marquee]");
  if (marquee) {
    const track = $(".lp-marquee-track", marquee);
    const clone = track.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.after(clone);
    marquee.classList.add("is-ready");
  }

  /* ---------- How it works: steps driven by scroll (wide screens) and by clicks ----------
   * On wide screens with motion allowed, the split pins under the navbar inside a runway three
   * screens tall and each quarter of the runway's travel selects one step. A click selects the
   * step and smooth-scrolls #landing to the middle of that step's quarter, so scroll and clicks
   * always agree. Below 768px wide the steps are plain tabs. Reduced motion keeps the walkthrough
   * (scrolling is the user's own motion) and only drops the slides and the smooth click-scroll.
   * The section carries data-hiw-mode="scroll" or "tabs" so the active mode is easy to check. Either way the blue rail runs from the top of step 01 down to the
   * scroll position, or to the bottom of the selected step. */

  const how = document.getElementById("lp-how");
  const runway = $(".lp-how-runway");
  const split = $(".lp-split");
  const stepList = $(".lp-steps");
  const tabs = $$(".lp-step");
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));
  const titles = tabs.map((tab) => tab.querySelector(".lp-step-title"));
  const rail = $(".lp-step-rail");
  const stepBar = $(".lp-step-bar");
  const navbar = $(".lp-header");
  const wideLayout = matchMedia("(min-width: 768px)");
  const runwayGeo = { start: 0, travel: 1 };
  let currentStep = 0;
  let scrolly = false;
  let lock = null; // set while a click's smooth scroll is under way, so passing steps are not selected
  let railFrame = 0;

  function selectStep(index, focus = false) {
    const previous = currentStep === index ? null : panels[currentStep];
    const direction = index >= currentStep ? 1 : -1;
    // Where the card being left sits inside the stage, read before the panels are hidden (see leave()).
    let box = null;
    if (previous && !previous.hidden) {
      const at = previous.getBoundingClientRect();
      const stage = previous.parentElement.getBoundingClientRect();
      box = { left: at.left - stage.left, top: at.top - stage.top, width: at.width };
    }
    currentStep = index;
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    requestRail();
    if (focus) tabs[index].focus({ preventScroll: scrolly });
    document.dispatchEvent(new CustomEvent("shelfai:lp-step", { detail: { panel: panels[index], previous, direction, box } }));
    syncDemos();
  }

  function refreshHow() {
    // Measure only while the landing is actually displayed. Not landing.hidden: the boot rule in
    // landing.css shows #landing before app.js routes, while it still carries the hidden attribute.
    if (!landing.clientHeight) return;
    // Width alone decides: short laptop screens (e.g. 1280x620 at 125% to 150% scaling) and Windows
    // with animations off (prefers-reduced-motion) get the walkthrough too; landing.css shrinks the
    // stage padding and the camera preview to fit short screens.
    const want = wideLayout.matches;
    if (want !== scrolly) {
      scrolly = want;
      lock = null;
      how.classList.toggle("is-scrolly", want);
    }
    how.dataset.hiwMode = scrolly ? "scroll" : "tabs";
    if (scrolly) {
      // The split's top border tucks under the navbar's bottom border, so the seam is one line.
      const top = navbar.offsetHeight - 1;
      how.style.setProperty("--lp-how-vh", `${landing.clientHeight}px`);
      how.style.setProperty("--lp-how-top", `${top}px`);
      // Pinned bands are drawn away from their place in the page, so use flow positions.
      runwayGeo.start = flowTop(how) + runway.offsetTop - top;
      runwayGeo.travel = Math.max(1, runway.offsetHeight - split.offsetHeight);
    } else {
      how.style.removeProperty("--lp-how-vh");
      how.style.removeProperty("--lp-how-top");
    }
    requestRail();
  }

  function walkthroughProgress() {
    return Math.min(1, Math.max(0, (landing.scrollTop - runwayGeo.start) / runwayGeo.travel));
  }

  function requestRail() {
    if (!railFrame) railFrame = requestAnimationFrame(renderRail);
  }

  function renderRail() {
    railFrame = 0;
    if (!landing.clientHeight) return;
    let progress = null;
    if (scrolly) {
      progress = walkthroughProgress();
      if (lock && (Math.abs(landing.scrollTop - lock.top) < 2 || performance.now() > lock.until)) lock = null;
      if (!lock) {
        const index = Math.min(tabs.length - 1, Math.floor(progress * tabs.length));
        if (index !== currentStep) selectStep(index);
      }
    }
    // Read every step's box first, then write the rail once.
    const tops = tabs.map((tab) => tab.offsetTop);
    const heights = tabs.map((tab) => tab.offsetHeight);
    const last = tabs.length - 1;
    const first = tops[0];
    const length = Math.max(1, tops[last] + heights[last] - first);
    let tip;
    if (progress === null) {
      tip = tops[currentStep] + heights[currentStep];
    } else {
      // Each quarter of the travel walks the tip across one step, measured where the steps settle
      // with only the active one open: steps 01 to 03 to the end of their title row (the next step
      // starts there once the description closes), step 04 to its bottom with the description open.
      // So the tip only ever moves down while scrolling down, even while descriptions slide.
      // A closed step is its title row plus the same padding above and below; that stays put while
      // a description slides, unlike the step's box.
      const rows = titles.map((title, i) => 2 * (title.offsetTop - tops[i]) + title.offsetHeight);
      const at = progress * tabs.length;
      const step = Math.min(last, Math.floor(at));
      const from = first + rows.slice(0, step).reduce((sum, row) => sum + row, 0);
      const to = step === last ? tops[last] + heights[last] : from + rows[step];
      tip = from + (at - step) * (to - from);
    }
    rail.style.top = `${first}px`;
    rail.style.height = `${length}px`;
    stepBar.style.transform = `scaleY(${Math.min(1, Math.max(0, (tip - first) / length)).toFixed(4)})`;
  }

  function goToStep(index, focus = false) {
    selectStep(index, focus);
    if (!scrolly) return;
    const top = Math.round(runwayGeo.start + (runwayGeo.travel * (index + 0.5)) / tabs.length);
    if (Math.abs(landing.scrollTop - top) < 2) return;
    lock = { top, until: performance.now() + 1500 };
    landing.scrollTo({ top, behavior: reduceMotion.matches ? "auto" : "smooth" });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => goToStep(index));
    tab.addEventListener("keydown", (event) => {
      const last = tabs.length - 1;
      const next = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1, ArrowLeft: index - 1, Home: 0, End: last }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      goToStep(next < 0 ? last : next > last ? 0 : next, true);
    });
  });

  // One passive listener on the #landing scroll container (never window), batched to one frame.
  landing.addEventListener("scroll", requestRail, { passive: true });
  landing.addEventListener("scrollend", () => { lock = null; requestRail(); });
  for (const type of ["wheel", "touchstart"]) landing.addEventListener(type, () => { lock = null; }, { passive: true });
  // Step boxes change size while a description opens or closes, and when the language changes.
  const stepResize = new ResizeObserver(requestRail);
  for (const tab of tabs) stepResize.observe(tab);
  // Re-measure the runway whenever any band of the page changes height (late images, fonts, the
  // hero demo, a language switch), so its start never goes stale. Unchanged values change nothing.
  const flowResize = new ResizeObserver(() => refreshHow());
  for (const block of landing.children) flowResize.observe(block);
  wideLayout.addEventListener("change", refreshHow);

  /* ---------- How it works: living previews inside the four step cards ----------
   * Each card plays one short loop that matches what the step does: aisle picker (1), viewfinder (2),
   * detection scan with the JSON panel and threshold slider (3), Share of Shelf draw and brand filter (4).
   * Only the selected step runs, and only while the stage is on screen, the tab is visible and the landing
   * is displayed; everything else is cancelled and the card returns to its static markup.
   * Motion is Web Animations (transform, opacity and a few paint-only properties on small elements), so
   * styles.css's reduced-motion kill switch for CSS animations does not touch it. Under prefers-reduced-motion
   * the loops are softened (about 40% of the travel, 1.5x slower, a lighter scan), never switched off.
   * The demos only move things that already exist in the markup; every visible label stays under data-i18n.
   */

  const live = new Set(); // running Animation objects
  const timers = new Set(); // pending timeouts
  const inlined = new Map(); // element -> inline style keys to clear when a demo stops
  const demoState = { step: -1, token: 0, frame: 0, visible: false, shown: !document.hidden };
  const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
  const soft = () => reduceMotion.matches;
  const amp = () => (soft() ? 0.4 : 1);
  const ms = (n) => n * (soft() ? 1.5 : 1);
  const tint = (percent) => `color-mix(in srgb, var(--lp-primary) ${percent}%, transparent)`;

  function later(fn, delay) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, delay);
    timers.add(id);
  }

  function play(el, keyframes, options) {
    const animation = el.animate(keyframes, options);
    live.add(animation);
    animation.addEventListener("finish", () => live.delete(animation));
    return animation;
  }

  function setStyle(el, styles) {
    const keys = inlined.get(el) || new Set();
    for (const key of Object.keys(styles)) keys.add(key);
    inlined.set(el, keys);
    Object.assign(el.style, styles);
  }

  // Set the end state inline, then animate from the old state to it. Stopping a demo clears the inline state.
  function tween(el, to, duration, { delay = 0, from, easing = EASE } = {}) {
    const computed = getComputedStyle(el);
    const start = {};
    for (const key of Object.keys(to)) start[key] = from && key in from ? from[key] : computed[key];
    setStyle(el, to);
    return play(el, [start, to], { duration: ms(duration), delay: ms(delay), easing, fill: "backwards" });
  }

  function glideValue(from, to, duration, onValue, onDone) {
    const t0 = performance.now();
    const total = ms(duration);
    const token = demoState.token;
    const frame = (now) => {
      if (token !== demoState.token) return;
      const p = Math.min(1, (now - t0) / total);
      onValue(from + (to - from) * (p < 0.5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2));
      if (p < 1) demoState.frame = requestAnimationFrame(frame);
      else if (onDone) onDone();
    };
    demoState.frame = requestAnimationFrame(frame);
  }

  /* Step 1: Ctrl K, field focus, and a blue indicator that glides through the three aisles. */

  const aisleList = $(".lp-options");
  const aisleBox = $(".lp-options-box");
  const aisleItems = aisleList ? $$("li", aisleList) : [];
  const aisleIndicator = $(".lp-opt-ind");

  function placeIndicator() {
    const current = aisleItems.find((li) => li.getAttribute("aria-current") === "true") || aisleItems[0];
    if (!current || !aisleIndicator || !current.offsetHeight) return;
    aisleIndicator.style.setProperty("--y", `${current.offsetTop}px`);
    aisleIndicator.style.setProperty("--h", `${current.offsetHeight}px`);
    aisleBox.classList.add("has-ind");
  }
  if (aisleBox) {
    // Re-place when the card appears, the language changes (rows can wrap) or the width changes.
    new ResizeObserver(placeIndicator).observe(aisleBox);
    for (const li of aisleItems) new ResizeObserver(placeIndicator).observe(li);
  }

  function runStore(token) {
    const root = panels[0];
    const press = $(".lp-kbd", root);
    const inputs = $$(".lp-field-value", root);
    let at = Math.max(0, aisleItems.findIndex((li) => li.getAttribute("aria-current") === "true"));
    let turn = 0;
    const tick = () => {
      if (token !== demoState.token) return;
      // A soft key press on the Ctrl K pill.
      play(press, [
        { transform: "scale(1)" },
        { transform: `scale(${1 - 0.08 * amp()})`, backgroundColor: tint(16), borderColor: tint(55), offset: 0.38 },
        { transform: "scale(1)" },
      ], { duration: ms(300), easing: "ease-out" });
      // One field takes a turn at the focus glow.
      const input = inputs[turn++ % inputs.length];
      later(() => play(input, [
        { boxShadow: `0 0 0 0 ${tint(0)}` },
        { boxShadow: `0 0 0 3px ${tint(soft() ? 14 : 22)}`, borderColor: tint(70), offset: 0.22 },
        { boxShadow: `0 0 0 3px ${tint(soft() ? 14 : 22)}`, borderColor: tint(70), offset: 0.6 },
        { boxShadow: `0 0 0 0 ${tint(0)}` },
      ], { duration: ms(1300), easing: "ease-in-out" }), ms(140));
      // Then the aisle indicator slides to the next row, and back to the first after the last.
      later(() => {
        if (token !== demoState.token) return;
        const next = (at + 1) % aisleItems.length;
        const from = { y: aisleItems[at].offsetTop, h: aisleItems[at].offsetHeight };
        const to = { y: aisleItems[next].offsetTop, h: aisleItems[next].offsetHeight };
        aisleItems[at].removeAttribute("aria-current");
        aisleItems[next].setAttribute("aria-current", "true");
        aisleIndicator.style.setProperty("--y", `${to.y}px`);
        aisleIndicator.style.setProperty("--h", `${to.h}px`);
        play(aisleIndicator, [
          { transform: `translateY(${from.y}px)`, height: `${from.h}px` },
          { transform: `translateY(${to.y}px)`, height: `${to.h}px` },
        ], { duration: ms(520), easing: EASE });
        at = next;
      }, ms(520));
      later(tick, ms(2500));
    };
    tick();
  }

  function resetStore() {
    aisleItems.forEach((li, i) => (i === 0 ? li.setAttribute("aria-current", "true") : li.removeAttribute("aria-current")));
    placeIndicator();
  }

  /* Step 2: one 4.2 s camera cycle: the brackets breathe, snap in on focus, the shutter presses and flashes. */

  function runCapture() {
    const root = panels[1];
    const A = amp();
    const cycle = ms(4200);
    const forever = { duration: cycle, iterations: Infinity };
    const dirs = [[1, 1], [-1, 1], [1, -1], [-1, -1]]; // each bracket's way toward the centre
    $$(".lp-corner", root).forEach((corner, i) => {
      const [dx, dy] = dirs[i];
      const at = (px) => `translate(${dx * px * A}px, ${dy * px * A}px)`;
      play(corner, [
        { transform: at(0), offset: 0, easing: "ease-in-out" },
        { transform: at(-3), offset: 0.2, easing: "ease-in-out" },
        { transform: at(0), offset: 0.4 },
        { transform: at(0), offset: 0.44, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
        { transform: at(8), offset: 0.5, easing: "ease-out" },
        { transform: at(5), offset: 0.58 },
        { transform: at(5), offset: 0.84, easing: "ease-in-out" },
        { transform: at(0), offset: 1 },
      ], forever);
    });
    const press = 0.66;
    play($(".lp-shutter", root), [
      { transform: "scale(1)", offset: 0 },
      { transform: "scale(1)", offset: press, easing: "ease-out" },
      { transform: `scale(${1 - 0.12 * A})`, boxShadow: "inset 0 0 0 7px #fff", offset: press + 0.03, easing: EASE },
      { transform: `scale(${1 + 0.04 * A})`, offset: press + 0.075 },
      { transform: "scale(1)", offset: press + 0.11 },
      { transform: "scale(1)", offset: 1 },
    ], forever);
    play($(".lp-flash", root), [
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: press + 0.02, easing: "ease-out" },
      { opacity: soft() ? 0.25 : 0.5, offset: press + 0.035, easing: "ease-out" },
      { opacity: 0, offset: press + 0.12 },
      { opacity: 0, offset: 1 },
    ], forever);
    play($(".lp-viewfinder img", root), [
      { transform: "scale(1)", offset: 0 },
      { transform: "scale(1)", offset: press + 0.02, easing: "ease-out" },
      { transform: `scale(${1 + 0.014 * A})`, offset: press + 0.04, easing: "ease-in-out" },
      { transform: "scale(1)", offset: press + 0.14 },
      { transform: "scale(1)", offset: 1 },
    ], forever);
    play($(".lp-queue-dot", root), [
      { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(180, 83, 9, 0.45)" },
      { transform: `scale(${1 + 0.2 * A})`, boxShadow: "0 0 0 7px rgba(180, 83, 9, 0)", offset: 0.7 },
      { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(180, 83, 9, 0)" },
    ], { duration: ms(1800), iterations: Infinity, easing: "ease-out" });
  }

  /* Step 3: a light scan, boxes popping in behind it, then three boxes in turn with the matching JSON,
   * then the threshold slider gliding up and back so the lower-confidence boxes drop out and return. */

  const FILL = (percent) => `color-mix(in srgb, var(--c) ${percent}%, transparent)`;
  const JSON_FIELDS = [
    ["sku", (d) => d.sku], ["brand", (d) => (d.brand === "Nestle" ? "Nestle" : d.brand)], ["conf", (d) => String(d.conf)],
    ["x1", (d) => d.norm[0].toFixed(6)], ["y1", (d) => d.norm[1].toFixed(6)], ["x2", (d) => d.norm[2].toFixed(6)], ["y2", (d) => d.norm[3].toFixed(6)],
  ];
  const REST_THRESHOLD = 35;

  function runDetect(token) {
    const root = panels[2];
    const rects = $$(".lp-mini-boxes rect", root);
    const scan = $(".lp-scan", root);
    const trackFill = $(".lp-range-track i", root);
    const readout = $(".lp-range-val", root);
    const slots = Object.fromEntries($$("[data-f]", root).map((node) => [node.dataset.f, node]));
    const A = amp();
    const hidden = rects.map(() => false);

    const showJson = (index, animate) => {
      JSON_FIELDS.forEach(([name, read], i) => {
        const node = slots[name];
        const text = read(PHOTO_DETECTIONS[index]);
        if (!node || node.textContent === text) return;
        node.textContent = text;
        if (animate) {
          play(node, [
            { opacity: 0.25, transform: `translateY(${3 * A}px)`, backgroundColor: "rgba(174, 187, 214, 0.35)" },
            { opacity: 1, transform: "translateY(0)", backgroundColor: "rgba(174, 187, 214, 0)" },
          ], { duration: ms(560), delay: ms(i * 35), easing: EASE, fill: "backwards" });
        }
      });
    };
    const setThreshold = (value) => {
      setStyle(trackFill, { width: `${((value - 5) / 90) * 100}%` });
      readout.textContent = `${Math.round(value)}%`;
      rects.forEach((rect, i) => {
        const off = PHOTO_DETECTIONS[i].conf * 100 < value;
        if (off === hidden[i]) return;
        hidden[i] = off;
        tween(rect, { opacity: off ? "0.14" : "1", transform: off ? `scale(${1 - 0.05 * A})` : "scale(1)" }, 260);
      });
    };
    const focus = (index) => rects.forEach((rect, i) => {
      const on = index === i;
      tween(rect, index === null
        ? { opacity: "1", strokeWidth: "2px", fill: FILL(8) }
        : { opacity: on ? "1" : "0.38", strokeWidth: on ? "3.5px" : "2px", fill: FILL(on ? 24 : 8) }, 320);
    });

    const cycle = () => {
      if (token !== demoState.token) return;
      showJson(1, false);
      setThreshold(REST_THRESHOLD);
      rects.forEach((rect) => setStyle(rect, { opacity: "0", transform: `scale(${1 - 0.07 * A})`, strokeWidth: "2px", fill: FILL(8) }));
      play(scan, [
        { transform: "translateX(-100%)", opacity: 0 },
        { opacity: soft() ? 0.6 : 1, offset: 0.15 },
        { opacity: soft() ? 0.6 : 1, offset: 0.85 },
        { transform: "translateX(300%)", opacity: 0 },
      ], { duration: ms(1300), easing: "cubic-bezier(0.45, 0, 0.25, 1)" });
      // Boxes pop in as the scan front passes their centre.
      rects.forEach((rect, i) => {
        const [x1, , x2] = PHOTO_DETECTIONS[i].box;
        tween(rect, { opacity: "1", transform: "scale(1)" }, 360, {
          delay: 140 + ((x1 + x2) / 2 / 1200) * 900,
          from: { opacity: "0", transform: `scale(${1 - 0.07 * A})` },
        });
      });
      const order = [1, 2, 3]; // Froot Loops (Kellogg's), Milo (Nestle), Corn Flakes (Kellogg's)
      order.forEach((index, k) => later(() => { focus(index); showJson(index, true); }, ms(1900 + k * 1500)));
      later(() => {
        focus(null);
        glideValue(REST_THRESHOLD, 70, 1800, setThreshold, () => later(() => {
          glideValue(70, REST_THRESHOLD, 1800, setThreshold, () => later(cycle, ms(900)));
        }, ms(700)));
      }, ms(1900 + order.length * 1500));
    };
    cycle();
  }

  function resetDetect() {
    const root = panels[2];
    const readout = $(".lp-range-val", root);
    if (readout) readout.textContent = `${REST_THRESHOLD}%`;
    const slots = Object.fromEntries($$("[data-f]", root).map((node) => [node.dataset.f, node]));
    for (const [name, read] of JSON_FIELDS) if (slots[name]) slots[name].textContent = read(PHOTO_DETECTIONS[1]);
  }

  /* Step 4: draw the two arcs with stroke-dashoffset while the centre counts 0 to 6, then highlight
   * Kellogg's and Nestle in turn (row and arc together) while the Needs review badge pulses. */

  function runReview(token) {
    const root = panels[3];
    const A = amp();
    const [arcK, arcN] = $$(".lp-arc", root);
    const number = $(".lp-donut-num", root);
    const rows = $$(".lp-legend li", root);
    const badge = $(".lp-mock-head .lp-status", root);

    setStyle(arcK, { strokeDashoffset: "66.67px" });
    setStyle(arcN, { strokeDashoffset: "33.33px" });
    number.textContent = "0";
    const draw = "cubic-bezier(0.65, 0, 0.35, 1)";
    tween(arcK, { strokeDashoffset: "0px" }, 900, { delay: 150, easing: draw, from: { strokeDashoffset: "66.67px" } });
    tween(arcN, { strokeDashoffset: "0px" }, 520, { delay: 1000, easing: draw, from: { strokeDashoffset: "33.33px" } });
    later(() => {
      glideValue(0, 6, 1500, (v) => { number.textContent = String(Math.round(v)); }, () => { number.textContent = "6"; });
    }, ms(150));

    play(badge, [
      { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(217, 119, 6, 0.45)" },
      { transform: `scale(${1 + 0.06 * A})`, boxShadow: "0 0 0 8px rgba(217, 119, 6, 0)", offset: 0.4 },
      { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(217, 119, 6, 0)" },
    ], { duration: ms(2400), delay: ms(1700), iterations: Infinity, easing: "ease-out" });

    const focus = (index) => {
      tween(arcK, { strokeWidth: `${16 + (index === 0 ? 3 * A : 0)}px`, opacity: index === 1 ? "0.3" : "1" }, 360);
      tween(arcN, { strokeWidth: `${16 + (index === 1 ? 3 * A : 0)}px`, opacity: index === 0 ? "0.3" : "1" }, 360);
      rows.forEach((row, i) => {
        const on = index === i;
        tween(row, { opacity: index < 0 || on ? "1" : "0.45", transform: on ? `translateX(${4 * A}px)` : "translateX(0px)" }, 320);
        const swatch = $("i", row);
        tween(swatch, { transform: on ? `scale(${1 + 0.3 * A})` : "scale(1)" }, 320);
      });
    };
    const loop = () => {
      if (token !== demoState.token) return;
      focus(0);
      later(() => focus(1), ms(1700));
      later(() => focus(-1), ms(3400));
      later(loop, ms(4800));
    };
    later(loop, ms(1800));
  }

  function resetReview() {
    const number = $(".lp-donut-num", panels[3]);
    if (number) number.textContent = "6";
  }

  /* Entrance choreography, played every time a step becomes the active, visible one (first scroll into the
   * section, a tab click, scrolling on to the next step, coming back to an earlier one):
   *   Stage 1 (0 to 750 ms): the white card slides in from above onto a clean canvas, its contents held at opacity 0.
   *   Stage 2 (750 to 1430 ms): the contents cascade in, each from its own direction.
   *   Stage 3 (1430 ms on): the step's live loop starts from its clean first frame.
   * The card moves with `transform`. Inner pieces move with the individual `translate` and `scale` properties, so
   * they never fight the loops, which use `transform`. Everything runs through play()/later(), so stopDemo()
   * clears all three stages at once when the step changes mid-way. Under reduced motion the stages are skipped:
   * the card is simply there and the softened loop starts at once. */

  const CARD_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
  const STAGE2_AT = 750;
  const STAGE3_AT = STAGE2_AT + 680;
  const leaving = new Map(); // panel -> its exit Animation

  function cascade(el, at, { x = 0, y = 0, scale, origin, plain } = {}) {
    if (!el) return;
    const options = { delay: STAGE2_AT + at, easing: EASE, fill: "backwards" };
    const moves = {};
    // `plain` is for an element that already rests on its own `translate` (the Zoom pill's centring).
    if (x || y) {
      if (plain) moves.transform = `translate(${x}px, ${y}px)`;
      else moves.translate = `${x}px ${y}px`;
    }
    if (scale !== undefined) moves.scale = String(scale);
    if (origin) setStyle(el, { transformOrigin: origin });
    // One keyframe at offset 0 (a lone keyframe would default to offset 1): it animates from here to the resting style.
    if (Object.keys(moves).length) play(el, [{ ...moves, offset: 0 }], { duration: 460, ...options });
    play(el, [{ opacity: 0, offset: 0 }], { duration: 420, ...options });
  }

  // What each step brings in, with the delays after Stage 2 begins.
  const CASCADE = [
    (root) => {
      const head = $(".lp-mock-head", root);
      for (const part of [$("svg", head), $("b", head)]) cascade(part, 0, { x: -16 });
      cascade($(".lp-kbd", head), 60, { x: 16 });
      const name = $(".lp-mock-store > .lp-field", root);
      const [code, region] = $$(".lp-field-row > .lp-field", root);
      cascade(name, 120, { y: 12 });
      cascade(code, 190, { y: 12 });
      cascade(region, 260, { y: 12 });
      cascade($(".lp-mock-store > .lp-field:last-child", root), 320, { y: 12 });
      aisleItems.forEach((li, i) => cascade(li, 360 + i * 70, { y: 10 }));
      cascade(aisleIndicator, 520, { scale: "0 1", origin: "0 50%" });
    },
    (root) => {
      cascade($(".lp-viewfinder", root), 0, { scale: 0.92 });
      $$(".lp-corner", root).forEach((corner, i) => cascade(corner, 140, { x: i % 2 ? 14 : -14 }));
      cascade($(".lp-vf-zoom", root), 210, { y: 8, plain: true });
      const [gallery, flash] = $$(".lp-capture-controls .lp-mini-chip", root);
      cascade(gallery, 280, { x: -14 });
      cascade(flash, 280, { x: 14 });
      cascade($(".lp-shutter", root), 320, { scale: 0.78 });
      cascade($(".lp-queue", root), 400, { y: 10 });
      cascade($(".lp-mock-note", root), 480, { y: 10 });
    },
    (root) => {
      cascade($(".lp-mini-canvas", root), 0, { x: -24 });
      cascade($(".lp-code", root), 90, { x: 24 });
      cascade($(".lp-code pre", root), 240, { y: 10 });
      cascade($(".lp-range", root), 380, { y: 10 });
      // The boxes wait for the scan beam that starts in Stage 3.
      for (const rect of $$(".lp-mini-boxes rect", root)) setStyle(rect, { opacity: "0" });
    },
    (root) => {
      const head = $(".lp-mock-head", root);
      for (const part of [$("svg", head), $("b", head)]) cascade(part, 0, { x: -16 });
      cascade($(".lp-status", head), 80, { scale: 0.7 });
      cascade($(".lp-donut", root), 140, { scale: 0.88 });
      $$(".lp-legend li", root).forEach((row, i) => cascade(row, 180 + i * 85, { x: 16 }));
      cascade($(".lp-review-note", root), 420, { y: 10 });
      cascade($(".lp-mini-chip-wide", root), 500, { y: 10 });
      // The donut starts empty with the centre at 0; Stage 3 draws it.
      const [arcK, arcN] = $$(".lp-arc", root);
      setStyle(arcK, { strokeDashoffset: "66.67px" });
      setStyle(arcN, { strokeDashoffset: "33.33px" });
      $(".lp-donut-num", root).textContent = "0";
    },
  ];

  function enter(step, token) {
    if (soft()) {
      RUN[step](token);
      return;
    }
    const root = panels[step];
    const card = $(".lp-mock", root);
    setStyle(card, { willChange: "transform, opacity" });
    play(card, [{ opacity: 0, transform: "translateY(-44px)", offset: 0 }], { duration: 750, easing: CARD_EASE, fill: "backwards" });
    CASCADE[step](root);
    how.dataset.hiwStage = "1";
    later(() => { how.dataset.hiwStage = "2"; }, STAGE2_AT);
    later(() => {
      how.dataset.hiwStage = "3";
      setStyle(card, { willChange: "" });
      RUN[step](token);
    }, STAGE3_AT);
  }

  // The card being left drops 32 px and fades while the next one comes in. It is taken out of the flow and
  // pinned where it was, so the stage takes the new step's height at once (no second jump when the exit ends),
  // and it takes no clicks.
  function clearLeaving(panel) {
    panel.classList.remove("is-leaving");
    panel.removeAttribute("aria-hidden");
    panel.style.left = panel.style.top = panel.style.width = "";
  }

  function leave(panel, box) {
    const card = $(".lp-mock", panel);
    const now = getComputedStyle(card);
    const from = { opacity: now.opacity, transform: now.transform === "none" ? "translateY(0px)" : now.transform };
    if (box) Object.assign(panel.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px` });
    panel.hidden = false;
    panel.classList.add("is-leaving");
    panel.setAttribute("aria-hidden", "true");
    const exit = card.animate([from, { opacity: 0, transform: "translateY(32px)" }], { duration: 240, easing: "ease-in", fill: "forwards" });
    leaving.set(panel, exit);
    exit.addEventListener("finish", () => {
      exit.cancel();
      leaving.delete(panel);
      clearLeaving(panel);
      const tab = tabs[panels.indexOf(panel)];
      panel.hidden = !tab || tab.getAttribute("aria-selected") !== "true";
    });
  }

  document.addEventListener("shelfai:lp-step", (event) => {
    const { panel, previous, box } = event.detail;
    const exit = leaving.get(panel);
    if (exit) { // coming straight back to a card that is still leaving
      exit.cancel();
      leaving.delete(panel);
      clearLeaving(panel);
    }
    // Runs before syncDemos() stops the old loop, so a card caught mid-entrance leaves from where it is.
    if (previous && previous !== panel && demoState.visible && demoState.shown && !soft() && !landing.hidden) leave(previous, box);
  });

  /* Start, stop and the visibility guard. */

  const RUN = [runStore, runCapture, runDetect, runReview];
  const RESET = [resetStore, null, resetDetect, resetReview];

  function stopDemo() {
    const step = demoState.step;
    demoState.token += 1;
    cancelAnimationFrame(demoState.frame);
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const animation of live) animation.cancel();
    live.clear();
    for (const [el, keys] of inlined) for (const key of keys) el.style[key] = "";
    inlined.clear();
    if (step >= 0 && RESET[step]) RESET[step]();
    how.dataset.hiwDemo = "off";
    delete how.dataset.hiwStage;
  }

  function syncDemos() {
    const want = demoState.visible && demoState.shown && landing.clientHeight > 0 ? currentStep : -1;
    if (want === demoState.step) return;
    if (demoState.step >= 0) stopDemo();
    demoState.step = want;
    if (want >= 0) {
      how.dataset.hiwDemo = String(want + 1);
      enter(want, demoState.token);
    }
  }

  how.dataset.hiwDemo = "off";
  const stageEl = $(".lp-stage");
  if (stageEl && "IntersectionObserver" in window) {
    // Starts once a fifth of the stage is on screen and runs until it has left completely, so the card is
    // not reset and replayed while its edge is still in view.
    new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry.isIntersecting) demoState.visible = false;
      else if (entry.intersectionRatio >= 0.2) demoState.visible = true;
      how.classList.add("hiw-choreo"); // from here on the CSS may hold the card back until its entrance
      syncDemos();
    }, { threshold: [0, 0.2] }).observe(stageEl);
  }
  document.addEventListener("visibilitychange", () => {
    demoState.shown = !document.hidden;
    syncDemos();
  });
  document.addEventListener("shelfai:route", () => requestAnimationFrame(syncDemos));
  // Switching the system setting while the page is open restarts the loop at the matching strength.
  reduceMotion.addEventListener("change", () => {
    const step = demoState.step;
    if (step < 0) return;
    stopDemo();
    demoState.step = -1;
    syncDemos();
  });

  /* ---------- In-page scrolling inside the #landing scroll container ---------- */

  const header = $(".lp-header");
  const menu = $("#lp-menu");
  const menuButton = $(".lp-menu-btn");

  function setMenu(open) {
    menu.hidden = !open;
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.dataset.i18nAria = open ? "nav.menuClose" : "nav.menuOpen";
    menuButton.setAttribute("aria-label", t(menuButton.dataset.i18nAria));
    header.classList.toggle("is-open", open);
  }

  // Sections can be pinned (sticky curtains), so their on-screen position is not their place in
  // the page. Sum the heights of the blocks before the target instead.
  function flowTop(target) {
    let top = 0;
    for (const block of landing.children) {
      top += parseFloat(getComputedStyle(block).marginTop) || 0; // curtain overlap on narrow screens
      if (block === target) return top;
      top += block.offsetHeight;
    }
    return top;
  }

  function scrollToSection(id) {
    const target = document.getElementById(id);
    if (!target || target.parentElement !== landing) return;
    const top = flowTop(target) - header.offsetHeight + 1;
    landing.scrollTo({ top, behavior: reduceMotion.matches ? "auto" : "smooth" });
    const heading = target.querySelector("h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  for (const link of $$("[data-lp-scroll]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      setMenu(false);
      scrollToSection(link.dataset.lpScroll);
    });
  }
  for (const link of $$("[data-lp-top]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      setMenu(false);
      landing.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
    });
  }

  menuButton.addEventListener("click", () => setMenu(menu.hidden));
  landing.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      setMenu(false);
      menuButton.focus();
    }
  });
  matchMedia("(min-width: 900px)").addEventListener("change", (event) => { if (event.matches) setMenu(false); });

  /* ---------- Lifecycle ---------- */

  document.addEventListener("shelfai:route", (event) => {
    setMenu(false);
    if (event.detail.view === "landing") requestAnimationFrame(refreshHow);
  });
  document.addEventListener("shelfai:lang", () => {
    renderTitle();
    renderWords();
    renderDemo();
    setMenu(!menu.hidden);
    requestAnimationFrame(refreshHow);
  });
  addEventListener("resize", refreshHow);
  if (document.fonts) document.fonts.ready.then(refreshHow);

  renderTitle();
  renderWords();
  renderDemo();
  selectStep(0);
  refreshHow();
})();

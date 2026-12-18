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
   * repository sample photo IMG_6422.jpg, scaled to the 1200 x 900 copy in assets/. Conf >= 0.35.
   */
  const PHOTO_DETECTIONS = [
    { brand: "Kellogg's", box: [502.9, 94.8, 745.5, 455.1] },
    { brand: "Kellogg's", box: [760.9, 57.9, 1022.4, 450.1] },
    { brand: "Nestle", box: [238.2, 131.2, 504.4, 462.8] },
    { brand: "Kellogg's", box: [396.4, 497.1, 620.0, 843.5] },
    { brand: "Kellogg's", box: [627.2, 486.0, 841.0, 811.8] },
    { brand: "Nestle", box: [0.2, 629.1, 42.9, 899.6] },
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
    currentStep = index;
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    requestRail();
    if (focus) tabs[index].focus({ preventScroll: scrolly });
    document.dispatchEvent(new CustomEvent("shelfai:lp-step", { detail: { panel: panels[index], previous, direction } }));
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

  // Where the navbar's "How it works" link lands: the start of the walkthrough, step 01.
  function howLandingTop() {
    return scrolly ? runwayGeo.start : null;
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
    const top = id === "lp-how" && howLandingTop() !== null ? howLandingTop() : flowTop(target) - header.offsetHeight + 1;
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

"use strict";

const $ = (id) => document.getElementById(id);
const COLORS = ["#D64545", "#2F6FED", "#E08A00", "#64748b"];
const OTHER_COLORS = { quaker: "#0F766E", "general mills": "#7C3AED", "nature valley": "#4D7C0F", "lotus's": "#BE185D" };
const STORE_KEY = "shelfai.audits";
const QUEUE_KEY = "shelfai.queue";
const SETTINGS_KEY = "shelfai.settings";

const settings = {
  stores: [{ name: "My store", code: "", region: "My region" }],
  store: 0, route: null, theme: "", flash: false, camera: "",
  ...load(SETTINGS_KEY, {}),
};
const store = () => settings.stores[settings.store] || settings.stores[0];
let audits = load(STORE_KEY, []).map((a) => ({ ...a, aisle: a.aisle || a.location, store: a.store || store().name }));
let queue = load(QUEUE_KEY, []);
let current = audits[0] || null;
let onlyBrand = null;
let onlySku = null;
let activeBoxIndex = null;
let chartType = "donut";
let reviewOnly = false;
let stream = null;

/** Tell the rest of the page (the assistant) what happened. */
const emit = (name, detail) => document.dispatchEvent(new CustomEvent(`shelfai:${name}`, { detail }));

/** Create an element; strings are always added as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function svgEl(tag, attrs, text = "") {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.textContent = text;
  return node;
}

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
function saveAudits() {
  audits = audits.slice(0, 20);
  while (!save(STORE_KEY, audits)) {
    if (audits.length <= 1) return toast("Could not save this audit: browser storage is full.");
    audits.pop();
  }
}
const saveSettings = () => save(SETTINGS_KEY, settings);

function toast(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($("toast").hidden = true), 6000);
}

/* ---------- Image + backend ---------- */

async function toJpeg(source, maxSide = 1600) {
  const bitmap = await createImageBitmap(source, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = el("canvas", { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

async function requestAnalysis(photo, conf) {
  const form = new FormData();
  form.append("file", await (await fetch(photo)).blob(), "shelf.jpg");
  const query = conf === undefined ? "" : `?conf=${conf}`;
  const response = await fetch(`analyze${query}`, { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.message || `Server error ${response.status}`), { status: response.status });
  delete data.annotated_image;
  return data;
}

async function busy(task) {
  if (!$("busy").hidden) return;
  $("busy").hidden = false;
  $("toast").hidden = true;
  try {
    await task();
  } catch (error) {
    toast(error instanceof TypeError ? "Cannot reach the server. Is the backend running?" : error.message);
  } finally {
    $("busy").hidden = true;
  }
}

function addAudit(item, data) {
  const audit = { ...item, data };
  audits.push(audit);
  audits.sort((a, b) => b.id - a.id);
  saveAudits();
  return audit;
}

function clearFilters() {
  onlyBrand = null;
  onlySku = null;
  activeBoxIndex = null;
}

function analyze(source) {
  return busy(async () => {
    let photo;
    try { photo = await toJpeg(source); } catch { throw new Error("That file could not be read as a photo."); }
    const item = { id: Date.now(), store: store().name, aisle: $("location").value, photo };
    let data;
    try {
      data = await requestAnalysis(photo);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      queue.push(item);
      if (!save(QUEUE_KEY, queue)) {
        queue.pop();
        throw new Error("Server unreachable and storage is full. Keep the photo and try again.");
      }
      serverUp = false;
      renderSync();
      emit("queue-change", { pending: queue.length, uploaded: 0, added: true });
      throw new Error("Server unreachable. The photo is saved and will upload later.");
    }
    serverUp = true;
    analysisUp = true;
    current = addAudit(item, data);
    clearFilters();
    if (location.hash === "#analysis") render();
    else location.hash = "analysis";
    emit("scan-complete", { audit: current });
  });
}

/* ---------- Upload queue ---------- */

let syncing = false;
let serverUp = true;
let analysisUp = true; // false while the server answers but its model or analytics engine does not work

function renderSync() {
  const n = queue.length;
  const captures = `${n} capture${n === 1 ? "" : "s"}`;
  const [kind, text] = syncing ? ["warn", `Uploading ${n}…`]
    : !serverUp ? ["danger", "Offline"]
    : !analysisUp ? ["danger", "Analysis unavailable"]
    : n ? ["warn", `${n} waiting`] : ["success", "Backend Ready"];
  $("sync").className = `status ${kind}`;
  $("sync").textContent = text;
  $("banner").hidden = !n;
  $("banner-text").textContent = syncing ? `${captures} uploading…` : `${captures} waiting to upload`;
  $("retry").disabled = syncing;
  $("k-queue").textContent = n;
}

async function flushQueue() {
  if (syncing || !queue.length) return;
  syncing = true;
  let uploaded = 0;
  renderSync();
  while (queue.length) {
    const item = queue[0];
    try {
      addAudit(item, await requestAnalysis(item.photo));
      uploaded += 1;
      serverUp = true;
      analysisUp = true;
    } catch (error) {
      if (error instanceof TypeError) { serverUp = false; break; }
      if (error.status >= 500) {
        // The server failed, not the photo: keep it, and let the next photo go first on the next try.
        serverUp = true;
        analysisUp = false;
        queue.push(queue.shift());
        save(QUEUE_KEY, queue);
        break;
      }
      toast(`A queued photo was rejected: ${error.message}`);
    }
    queue.shift();
    save(QUEUE_KEY, queue);
  }
  syncing = false;
  current = current || audits[0] || null;
  renderSync();
  if (!$("home").hidden) renderHome();
  emit("queue-change", { pending: queue.length, uploaded });
}

/* ---------- Home ---------- */

function ago(time) {
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

function auditTime(time) {
  const date = new Date(time);
  const today = date.toDateString() === new Date().toDateString();
  return `${today ? "Today" : date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

function renderStore() {
  const { name, code, region } = store();
  $("region").textContent = region;
  $("store-name").textContent = name;
  $("store-code").textContent = code ? `#${code}` : "";
  $("store-btn-name").textContent = code ? `${name} #${code}` : name;
  const { stores } = todayKpis(audits);
  $("route").textContent = settings.route ? `${stores} of ${settings.route} stores` : `${stores} store${stores === 1 ? "" : "s"} today`;
  $("k-stores").textContent = settings.route ? `${stores} / ${settings.route}` : stores;
}

function renderHome() {
  renderStore();
  renderSync();
  const kpis = todayKpis(audits);
  $("k-sos").textContent = kpis.avgSos === null ? "–" : `${kpis.avgSos}%`;
  $("k-review").textContent = kpis.review;
  $("review-filter").classList.toggle("has-review", kpis.review > 0);
  $("last-capture").textContent = audits.length ? `Last capture ${ago(audits[0].id)}` : "No captures yet";
  $("device").textContent = "";
  $("flash-pref").setAttribute("aria-pressed", settings.flash);
  $("flash-pref").textContent = settings.flash ? "Flash on" : "Flash off";
  $("recent-count").textContent = reviewOnly ? "Needs review" : audits.length ? `${audits.length} saved` : "";

  $("recent").replaceChildren(...audits.filter((audit) => !reviewOnly || (new Date(audit.id).toDateString() === new Date().toDateString() && auditStatus(audit.data)[0] !== "success")).slice(0, 6).map((audit) => {
    const top = topBrand(audit.data);
    const delta = sosDelta(audit, audits);
    const [kind] = auditStatus(audit.data);
    const confidence = avgConfidence(audit.data);
    const confidenceLabel = confidence === null ? "No products" : `${kind === "success" ? "High" : "Low"} · ${Math.round(confidence * 100)}%`;
    const trend = delta === null ? "—" : delta > 0 ? `▲ ${delta} pts` : delta < 0 ? `▼ ${-delta} pts` : "0 pts";
    const lowConfidence = kind !== "success";
    const card = el("a", { className: "card audit", href: "#analysis" },
      el("img", { src: audit.photo, alt: "" }),
      el("span", { className: "audit-identity" }, el("b", {}, auditTime(audit.id))),
      el("span", { className: "audit-cell audit-share" },
        el("span", {}, top ? `${top.brand} ${Math.round(top.sos_percentage)}%` : "—"),
        el("span", { className: "share-track", role: "presentation" }, el("span", { className: "share-fill" }))),
      el("span", { className: "audit-cell" }, String(audit.data.summary.total_facings)),
      el("span", { className: `pill audit-confidence ${kind}` }, confidenceLabel),
      el("span", { className: `audit-cell audit-delta ${lowConfidence ? "uncertain" : delta > 0 ? "success" : delta < 0 ? "danger" : ""}`, title: lowConfidence ? "Low-confidence audit, change may be unreliable" : "Leader SOS compared with the previous audit of this aisle" },
        ...(lowConfidence ? [el("span", { className: "delta-warning", title: "Low confidence, change may be unreliable", ariaLabel: "Low confidence, change may be unreliable" }, "!")] : []), trend));
    card.querySelector(".share-fill").style.width = `${Math.max(0, Math.min(100, top?.sos_percentage || 0))}%`;
    card.style.setProperty("--brand", top ? brandColor(top.brand) : "#94a3b8");
    card.onclick = () => { current = audit; clearFilters(); };
    return card;
  }));
  if (!audits.length) {
    $("recent").append(el("p", { className: "card muted" }, "No audits yet. Capture or upload a shelf photo to see results here."));
  }
  if (reviewOnly && !$("recent").children.length) $("recent").append(el("p", { className: "card muted" }, "No audits need review."));
}

async function checkHealth() {
  let health = null;
  try { health = await (await fetch("health")).json(); } catch { /* server unreachable */ }
  serverUp = Boolean(health);
  analysisUp = Boolean(health?.model_loaded) && health.status !== "degraded";
  const info = health?.model_info;
  $("model").textContent = health?.model_loaded && info
    ? `${info.model_variant} · ${info.num_classes} SKUs · default ≥${Math.round(info.conf * 100)}%`
    : "Model offline";
  renderSync();
}

/* ---------- Store dialog ---------- */

function openStore() {
  if ($("store-dialog").open) return;
  $("store-list").replaceChildren(...settings.stores.map((s) => el("option", { value: s.name })));
  $("f-name").value = store().name;
  $("f-code").value = store().code;
  $("f-region").value = store().region;
  $("f-route").value = settings.route || "";
  $("store-dialog").returnValue = "";
  $("store-dialog").showModal();
  $("f-name").select();
}
$("f-name").oninput = () => {
  const known = settings.stores.find((s) => s.name === $("f-name").value);
  $("f-code").value = known ? known.code : "";
  if (known) $("f-region").value = known.region;
};
$("store-dialog").onclose = () => {
  const name = $("f-name").value.trim();
  if ($("store-dialog").returnValue !== "save" || !name) return;
  const entry = { name, code: $("f-code").value.trim(), region: $("f-region").value.trim() || "My region" };
  const index = settings.stores.findIndex((s) => s.name === name);
  settings.store = index < 0 ? settings.stores.length : index;
  settings.stores[settings.store] = entry;
  settings.route = Number($("f-route").value) || null;
  saveSettings();
  renderStore();
};

/* ---------- Analysis ---------- */

function brandColor(brand) {
  const name = brand.toLowerCase();
  if (name.includes("nestle") || name.includes("nestlé")) return COLORS[0];
  if (name.includes("kellogg")) return COLORS[1];
  if (name.includes("post")) return COLORS[2];
  return OTHER_COLORS[name] || COLORS[3];
}

function visibleDetections() {
  return current.data.detections.filter((d) => {
    if (onlySku && d.sku_key !== onlySku) return false;
    if (onlyBrand && d.brand !== onlyBrand) return false;
    return true;
  });
}

function highlightSku(skuKey) {
  for (const rect of $("boxes").querySelectorAll("rect[data-sku]")) {
    rect.classList.toggle("sku-hover", Boolean(skuKey) && rect.dataset.sku === skuKey);
  }
}

function showBoxReadout(detection) {
  const hint = $("hint");
  if (!detection) {
    hint.textContent = "Tap any box to inspect SKU & confidence";
    return;
  }
  const dot = el("span", { className: "readout-dot", ariaHidden: "true" });
  dot.style.backgroundColor = brandColor(detection.brand);
  hint.replaceChildren(dot, `${detection.brand} ${detection.product_name} · ${Math.round(detection.confidence * 100)}% confidence`);
}

function drawBoxes() {
  const { data } = current;
  const svg = $("boxes");
  svg.setAttribute("viewBox", `0 0 ${data.image_width} ${data.image_height}`);
  svg.replaceChildren();
  const showScores = $("t-scores").getAttribute("aria-pressed") === "true";
  const imageScale = data.image_width / Math.max($("stage").clientWidth || $("photo").clientWidth || data.image_width, 1);

  data.detections.forEach((d, idx) => {
    if (onlySku && d.sku_key !== onlySku) return;
    if (onlyBrand && d.brand !== onlyBrand) return;
    const { x1, y1, x2, y2 } = d.bbox;
    const score = `${Math.round(d.confidence * 100)}%`;
    const rect = svgEl("rect", {
      x: x1, y: y1, width: x2 - x1, height: y2 - y1,
      stroke: brandColor(d.brand),
      class: activeBoxIndex === idx || onlySku === d.sku_key ? "active" : "",
      tabindex: 0, role: "button",
      "aria-label": `${d.brand} ${d.product_name}, ${score}`,
    });
    rect.dataset.sku = d.sku_key;
    rect.style.setProperty("--box-color", brandColor(d.brand));
    const inspect = () => {
      activeBoxIndex = idx;
      showBoxReadout(d);
      for (const node of svg.querySelectorAll("rect[data-sku]")) {
        node.classList.toggle("active", node === rect);
        node.classList.toggle("dimmed", node !== rect);
      }
    };
    rect.onclick = inspect;
    rect.onmouseenter = inspect;
    rect.onfocus = inspect;
    rect.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inspect(); } };
    svg.append(rect);
    if (showScores && (x2 - x1) / imageScale >= 52 && (y2 - y1) / imageScale >= 30) {
      const pillWidth = 40 * imageScale;
      const pillHeight = 18 * imageScale;
      const pill = svgEl("g", { class: "score-pill", "aria-hidden": "true" });
      pill.append(svgEl("rect", { x: x1, y: y1, width: pillWidth, height: pillHeight, rx: 4 * imageScale }));
      pill.append(svgEl("text", { x: x1 + pillWidth / 2, y: y1 + pillHeight / 2, "font-size": 11 * imageScale }, score));
      svg.append(pill);
    }
  });
}

function drawPie() {
  const svg = $("pie");
  svg.replaceChildren();
  // The ring's outer edge is OUTER (46) in a 100-unit box: 4 units of air on every side, so no clipping.
  // A pie is a ring that is thick enough to reach the centre, so both share the same outer edge.
  const OUTER = 46;
  // A pie is one thick stroke that fills the circle from the centre out: radius = half the stroke (never 0,
  // because a zero-radius circle has no path to draw).
  const width = chartType === "pie" ? OUTER : 15;
  const radius = OUTER - width / 2;
  const labels = [];
  const seams = [];
  const slices = current.data.brand_distribution.filter((b) => b.sos_percentage > 0);
  // Shares are rounded to 2 decimals, so they can add up to 99.99: rescale so the last slice ends exactly at 12 o'clock.
  const total = slices.reduce((sum, b) => sum + b.sos_percentage, 0) || 100;
  const point = (percent, r) => {
    const angle = (percent / 100) * 2 * Math.PI;
    return { x: 50 + r * Math.sin(angle), y: 50 - r * Math.cos(angle) };
  };
  let start = 0;

  if (!current.data.brand_distribution.length) {
    svg.append(svgEl("circle", { cx: 50, cy: 50, r: OUTER - 7.5, fill: "none", stroke: "var(--border)", "stroke-width": 15 }));
  } else {
    for (const b of slices) {
      const share = (b.sos_percentage / total) * 100;
      const dimmed = onlyBrand && onlyBrand !== b.brand ? "opacity:0.25" : "";
      const look = {
        fill: "none", stroke: brandColor(b.brand), "stroke-width": width, class: "pie-slice",
        "data-start": start, "data-share": share, "data-radius": radius, style: `stroke-linecap:butt;${dimmed}`,
      };
      // Each slice is a real arc. (A dashed circle that ends exactly where it began gets its two ends joined by
      // the browser, which draws a small spike at 12 o'clock.)
      if (slices.length === 1) {
        svg.append(svgEl("circle", { cx: 50, cy: 50, r: radius, ...look }));
      } else {
        const a = point(start, radius);
        const z = point(start + share, radius);
        svg.append(svgEl("path", { d: `M${a.x} ${a.y}A${radius} ${radius} 0 ${share > 50 ? 1 : 0} 1 ${z.x} ${z.y}`, ...look }));
        // One separator line of the same width at every slice boundary, including 12 o'clock.
        const from = chartType === "pie" ? { x: 50, y: 50 } : point(start, radius - width / 2 - 1);
        const to = point(start, OUTER + 1);
        seams.push(svgEl("line", { x1: from.x, y1: from.y, x2: to.x, y2: to.y, class: "pie-seam" }));
      }
      if (chartType === "pie" && share >= 10) {
        const middle = ((start + share / 2) / 100) * 2 * Math.PI;
        labels.push(svgEl("text", { x: 50 + 30 * Math.sin(middle), y: 50 - 30 * Math.cos(middle) }, `${Math.round(share)}%`));
      }
      start += share;
    }
  }
  svg.append(...seams, ...labels);

  const center = $("pie-center");
  center.hidden = chartType === "pie";
  if (onlyBrand) {
    const selected = current.data.brand_distribution.find((b) => b.brand === onlyBrand);
    $("pie-total").textContent = selected ? `${Math.round(selected.sos_percentage)}%` : "0%";
    setPieLabel(selected ? selected.brand : "facings");
  } else {
    const leader = topBrand(current.data);
    $("pie-total").textContent = leader ? `${Math.round(leader.sos_percentage)}%` : "0%";
    leader ? setPieLabel(leader.brand, "leads") : setPieLabel("leader SOS");
  }
}

/** The brand and the word "leads" are separate lines, so a long name wraps inside the hole instead of crossing the ring. */
function setPieLabel(name, suffix = "") {
  const label = $("pie-label");
  label.replaceChildren(el("span", { className: "pie-brand" }, name));
  if (suffix) label.append(" ", el("span", { className: "pie-suffix" }, suffix));
}

function updateConfidence(nextConf) {
  const audit = current;
  if (!audit) return;
  let ok = false; // stays false when the server fails, or when another photo is still being analyzed
  busy(async () => {
    audit.data = await requestAnalysis(audit.photo, nextConf);
    clearFilters();
    saveAudits();
    ok = true;
  }).then(render).then(() => emit("threshold-change", { ok }));
}

function render() {
  $("empty").hidden = Boolean(current);
  $("result").hidden = !current;
  $("report").hidden = !current;
  $("audit-badge").hidden = !current;
  $("where").textContent = current ? `${current.store} · ${current.aisle}` : "";
  if (!current) return;

  const { data, photo } = current;
  const brands = data.brand_distribution;
  if ($("photo").src !== photo) $("photo").src = photo;

  const [statusKind, statusLabel] = auditStatus(data);
  $("audit-badge").className = `pill ${statusKind}`;
  $("audit-badge").textContent = statusLabel;

  const shown = visibleDetections();
  const filterPill = $("filter-pill");
  if (onlySku) {
    const skuEntry = data.sku_counts.find((s) => s.sku_key === onlySku);
    filterPill.hidden = false;
    $("filter-text").textContent = `${skuEntry ? skuEntry.product_name : onlySku} (${shown.length})`;
  } else if (onlyBrand) {
    filterPill.hidden = false;
    $("filter-text").textContent = `${onlyBrand} (${shown.length})`;
  } else {
    filterPill.hidden = true;
  }

  showBoxReadout(activeBoxIndex === null ? null : data.detections[activeBoxIndex]);
  if (!shown.length) $("hint").textContent = data.detections.length ? "No boxes match the current filter" : "No products detected at this threshold";

  const conf = Math.round(data.summary.confidence_threshold_used * 100);
  $("conf").value = conf;
  fillSlider();
  $("conf-out").textContent = `${conf}%`;
  for (const preset of document.querySelectorAll(".preset")) {
    preset.setAttribute("aria-pressed", String(Number(preset.dataset.conf) === conf));
  }

  $("zero-hint").hidden = !(data.detections.length === 0 && conf > 50);
  if (!$("zero-hint").hidden) {
    $("zero-text").textContent = `No detections at ≥ ${conf}%. Lower threshold to scan this shelf.`;
  }

  $("s-facings").textContent = data.summary.total_facings;
  $("s-skus").textContent = data.summary.unique_skus_detected;
  const top = topBrand(data);
  $("s-top").textContent = top ? `${Math.round(top.sos_percentage * 10) / 10}%` : "–";
  $("s-top").style.color = top ? (brandColor(top.brand) === COLORS[0] ? "#b53030" : brandColor(top.brand) === COLORS[2] ? "#8a5100" : brandColor(top.brand)) : "";
  const meanConf = avgConfidence(data);
  $("s-conf").textContent = meanConf === null ? "–" : `${Math.round(meanConf * 100)}%`;

  const modelName = data.model ? `${data.model.model_variant} (${data.model.num_classes} SKUs)` : "YOLO";
  const timing = data.processing_time_ms ? ` · ${data.processing_time_ms} ms` : "";
  $("note").textContent = `Model: ${modelName}${timing} · Analytics: ${data.analytics_source}. Verify counts against the shelf photo.`;

  $("legend-all").setAttribute("aria-pressed", String(!onlyBrand && !onlySku));
  $("legend-all-count").textContent = `${data.summary.total_facings} facings`;

  $("legend").replaceChildren(...brands.map((b) => {
    const button = el("button", { ariaPressed: String(onlyBrand === b.brand && !onlySku) },
      el("span", { className: "dot" }), el("span", {}, b.brand),
      el("small", {}, `${b.facing_count} ${b.facing_count === 1 ? "facing" : "facings"}`), el("span", { className: "pct num" }, `${b.sos_percentage}%`));
    button.dataset.brand = b.brand;
    button.style.setProperty("--c", brandColor(b.brand));
    button.onclick = () => {
      onlySku = null;
      activeBoxIndex = null;
      onlyBrand = onlyBrand === b.brand ? null : b.brand;
      render();
    };
    return el("li", {}, button);
  }));

  $("brands").replaceChildren(...brands.map((b) => {
    const skus = data.sku_counts.filter((s) => s.brand === b.brand);
    const shouldOpen = !onlyBrand || onlyBrand === b.brand;
    const card = el("details", { className: "card", open: shouldOpen },
      el("summary", {},
        el("span", { className: "dot" }),
        el("span", { className: "grow" }, el("b", {}, b.brand), el("small", {}, `${b.facing_count} facings · ${skus.length} SKU${skus.length === 1 ? "" : "s"}`)),
        el("span", { className: "pct num" }, `${b.sos_percentage}%`)),
      el("ul", {}, ...skus.map((s) => {
        const skuBtn = el("button", {
          type: "button",
          className: "sku-row",
          ariaPressed: String(onlySku === s.sku_key),
        },
          el("span", { className: "sku-name" }, `${s.product_name} × ${s.count}`),
          el("small", { className: "num" }, `${Math.round(s.avg_confidence * 100)}% conf`));
        skuBtn.dataset.sku = s.sku_key;
        skuBtn.style.setProperty("--c", brandColor(b.brand));
        skuBtn.onmouseenter = () => highlightSku(s.sku_key);
        skuBtn.onmouseleave = () => highlightSku(null);
        skuBtn.onfocus = () => highlightSku(s.sku_key);
        skuBtn.onblur = () => highlightSku(null);
        skuBtn.onclick = () => {
          onlyBrand = null;
          activeBoxIndex = null;
          onlySku = onlySku === s.sku_key ? null : s.sku_key;
          render();
        };
        return el("li", {}, skuBtn);
      })));
    card.style.setProperty("--c", brandColor(b.brand));
    card.classList.toggle("selected-brand", onlyBrand === b.brand);
    return card;
  }));

  if (!brands.length) {
    $("brands").append(el("p", { className: "card muted" }, "No SKUs detected at this confidence threshold."));
  }

  drawPie();
  drawBoxes();
  emit("results-drawn");
}

/* ---------- Scan (camera) ---------- */

function stopCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  $("flash").disabled = true;
  $("flash").setAttribute("aria-pressed", "false");
}

async function startCamera() {
  const note = $("camera-note");
  note.hidden = true;
  if (!window.isSecureContext) {
    // Browsers only allow live video on HTTPS or localhost, e.g. not on a phone using http://<laptop-ip>.
    note.textContent = "Live preview needs a secure (HTTPS) connection. You can still scan: tap the round camera button to take a photo, or Gallery to choose one.";
    note.hidden = false;
    return;
  }
  try {
    const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } } });
    if (location.hash !== "#scan" || stream) return media.getTracks().forEach((track) => track.stop());
    stream = media;
    $("video").srcObject = media;
    const track = media.getVideoTracks()[0];
    settings.camera = track.label;
    saveSettings();
    $("flash").disabled = !track.getCapabilities?.().torch;
    if (settings.flash && !$("flash").disabled) $("flash").click();
  } catch {
    note.textContent = "Live camera preview is unavailable here. Use Gallery or the shutter button to pick a photo.";
    note.hidden = false;
  }
}

$("shutter").onclick = () => {
  const video = $("video");
  if (!stream || !video.videoWidth) return $("camera").click();
  const zoom = $("zoom").getAttribute("aria-pressed") === "true" ? 2 : 1;
  const w = video.videoWidth / zoom, h = video.videoHeight / zoom;
  const canvas = el("canvas", { width: w, height: h });
  canvas.getContext("2d").drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, w, h);
  canvas.toBlob(analyze, "image/jpeg", 0.92);
};

$("zoom").onclick = () => {
  const zoomed = $("zoom").getAttribute("aria-pressed") !== "true";
  $("zoom").setAttribute("aria-pressed", zoomed);
  $("zoom").querySelector("span").textContent = zoomed ? "Zoom Out" : "Zoom In";
  $("video").parentElement.classList.toggle("zoomed", zoomed);
};

$("flash").onclick = async () => {
  const on = $("flash").getAttribute("aria-pressed") !== "true";
  try {
    await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] });
    $("flash").setAttribute("aria-pressed", on);
    settings.flash = on;
    saveSettings();
  } catch {
    toast("This camera does not support the flash.");
  }
};

/* ---------- Events + routing ---------- */

for (const button of document.querySelectorAll("[data-pick]")) button.onclick = () => $(button.dataset.pick).click();
for (const input of [$("gallery"), $("camera")]) {
  input.onchange = () => {
    if (input.files[0]) analyze(input.files[0]);
    input.value = "";
  };
}

const dropzone = $("dropzone");
dropzone.ondragover = (event) => {
  event.preventDefault();
  dropzone.classList.add("drag");
};
dropzone.ondragleave = () => dropzone.classList.remove("drag");
dropzone.ondrop = (event) => {
  event.preventDefault();
  dropzone.classList.remove("drag");
  const file = event.dataTransfer?.files?.[0];
  if (file) analyze(file);
};

for (const toggle of [$("t-boxes"), $("t-scores")]) {
  toggle.onclick = () => {
    $("t-boxes").setAttribute("aria-pressed", String(toggle.id === "t-boxes"));
    $("t-scores").setAttribute("aria-pressed", String(toggle.id === "t-scores"));
    drawBoxes();
  };
}
$("photo").onload = () => { if (current) drawBoxes(); };
addEventListener("resize", () => { if (current && !$("result").hidden) drawBoxes(); });
for (const button of document.querySelectorAll("[data-chart]")) {
  button.onclick = () => {
    chartType = button.dataset.chart;
    for (const other of document.querySelectorAll("[data-chart]")) other.setAttribute("aria-pressed", other === button);
    drawPie();
    emit("results-drawn");
  };
}

$("filter-pill").onclick = () => { clearFilters(); render(); };
$("legend-all").onclick = () => { clearFilters(); render(); };
$("reset-conf").onclick = () => updateConfidence(0.5);
for (const preset of document.querySelectorAll(".preset")) {
  preset.onclick = () => updateConfidence(Number(preset.dataset.conf) / 100);
}

/** The coloured part of the slider's track ends at the thumb (dashboard-polish.css). */
function fillSlider() {
  const { value, min, max } = $("conf");
  $("conf").style.setProperty("--fill", `${((value - min) / (max - min)) * 100}%`);
}
$("conf").oninput = () => {
  $("conf-out").textContent = `${$("conf").value}%`;
  fillSlider();
};
$("conf").onchange = () => updateConfidence($("conf").value / 100);
$("report").onclick = () => {
  document.querySelectorAll("#brands details").forEach((d) => (d.open = true));
  print();
};

/** What the assistant may read. It changes things only through the page's own buttons. */
window.ShelfAIApp = {
  get audit() { return current; },
  get chart() { return chartType; },
  get brand() { return onlyBrand; },
  get sku() { return onlySku; },
  get queued() { return queue.length; },
  get busy() { return !$("busy").hidden; },
};

const LANDING_HASHES = ["", "#", "#landing"];
function route() {
  const view = LANDING_HASHES.includes(location.hash) ? "landing"
    : ["#scan", "#analysis"].includes(location.hash) ? location.hash.slice(1) : "home";
  for (const main of document.querySelectorAll("main")) main.hidden = main.id !== view;
  for (const link of document.querySelectorAll("nav a")) {
    link.toggleAttribute("aria-current", false);
    if (link.hash === `#${view}`) link.setAttribute("aria-current", "page");
  }
  document.body.dataset.view = view;
  delete document.documentElement.dataset.boot;
  stopCamera();
  if (view === "landing") {
    // The landing page is static marketing content: skip dashboard rendering and API calls.
    document.dispatchEvent(new CustomEvent("shelfai:route", { detail: { view } }));
    return;
  }
  if (view === "scan") startCamera();
  if (view === "home") renderHome();
  else renderStore();
  checkHealth().then(flushQueue);
  if (view === "analysis") render();
  document.dispatchEvent(new CustomEvent("shelfai:route", { detail: { view } }));
}
for (const button of document.querySelectorAll("[data-store]")) button.onclick = openStore;
$("retry").onclick = flushQueue;
$("flash-pref").onclick = () => {
  settings.flash = !settings.flash;
  saveSettings();
  renderHome();
};
$("review-filter").onclick = () => {
  reviewOnly = !reviewOnly;
  $("review-filter").setAttribute("aria-pressed", String(reviewOnly));
  renderHome();
};
function applyTheme() {
  document.documentElement.style.colorScheme = "light";
}
$("theme").onclick = () => {
  const dark = settings.theme ? settings.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  settings.theme = dark ? "light" : "dark";
  saveSettings();
  applyTheme();
};
addEventListener("keydown", (event) => {
  if (document.body.dataset.view === "landing") return; // dashboard shortcuts only
  const modified = event.ctrlKey || event.metaKey;
  if (modified && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openStore();
  } else if (event.key.toLowerCase() === "c" && !modified && !event.altKey
    && !$("store-dialog").open && !event.target.closest("input, select, textarea")) {
    location.hash = "scan";
  }
});
addEventListener("online", flushQueue);
setInterval(() => queue.length && checkHealth().then(flushQueue), 30000);
applyTheme();
addEventListener("hashchange", route);
route();

/* ShelfAI assistant: the round button in the corner and its chat panel.
 *
 *  - Answers come from chatbot-knowledge.js, in the page: no server, no API key.
 *  - What the model can detect comes from chatbot-skus.js, speech from chatbot-voice.js.
 *  - Commands ("only Kellogg's", "threshold 70") go to chatbot-actions.js, which presses the app's own buttons.
 *    chatbot-nudges.js shows the bubble above the head. Both use window.ShelfAIChat, at the end of this file.
 *  - The face is the "How it Works" robot's head as a 3D object that turns to the cursor. data-mood on it picks the
 *    expression (idle, listening, hearing, thinking, happy, curious); chatbot.css holds the materials and expressions.
 *  - The conversation is kept as topics, not text, so the EN / 中文 switch redraws all of it. A question typed in
 *    Chinese is answered in Chinese whichever language the page is in.
 *  - It never changes the app's state itself; its buttons use the app's own links and controls.
 */
(() => {
  "use strict";

  const brain = window.ShelfAIKnowledge;
  const catalog = window.ShelfAISkus;
  const copilot = window.ShelfAICopilot;
  const voice = window.ShelfAIVoice;
  const i18n = window.ShelfAILandingI18n;
  if (!brain || !catalog || !copilot || !i18n) return;

  const TEXT = {
    en: {
      open: "Ask ShelfAI", title: "ShelfAI Assistant", online: "Online · Cereal Audit Helper", offline: "Works offline · Cereal Audit Helper", thinking: "Thinking...", hearing: "Listening...", mic: "Speak", micStop: "Stop listening",
      reset: "Clear the chat", close: "Close the chat", placeholder: "Ask about shelves, scans or SOS", send: "Send", log: "Conversation", typing: "ShelfAI is typing", topics: "Suggestions",
      go: { scan: "Open Scanner", home: "Open Dashboard", analysis: "View Analysis", how: "View How it Works", stack: "View Tech Stack", store: "Change Store", result: "View result" },
    },
    zh: {
      open: "问问 ShelfAI", title: "ShelfAI 助手", online: "在线 · 麦片巡检助手", offline: "离线可用 · 麦片巡检助手", thinking: "正在思考...", hearing: "正在聆听...", mic: "语音输入", micStop: "停止聆听",
      reset: "清空对话", close: "关闭对话", placeholder: "问问货架、扫描或占有率", send: "发送", log: "对话内容", typing: "ShelfAI 正在输入", topics: "推荐",
      go: { scan: "打开扫描", home: "打开仪表盘", analysis: "查看分析", how: "查看工作原理", stack: "查看技术栈", store: "切换门店", result: "查看结果" },
    },
  };
  const t = () => TEXT[i18n.lang];
  const narrow = matchMedia("(max-width: 640px), (max-height: 480px)");
  const touch = matchMedia("(pointer: coarse)");

  /** Create an element. Strings are added as text, never as HTML. */
  function make(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }
  function icon(markup) {
    const holder = make("span", "sc-icon");
    holder.setAttribute("aria-hidden", "true");
    holder.innerHTML = `<svg viewBox="0 0 24 24">${markup}</svg>`; // fixed markup from this file only
    return holder;
  }
  function button(className, ...children) {
    const node = make("button", className, ...children);
    node.type = "button";
    return node;
  }

  /* ---------- Build ---------- */

  /* The robot's head is a real 3D object made of CSS planes, in units of --u (set in chatbot.css), with x to the
   * right, y down, z towards the viewer and 0,0,0 in the middle of the head. */
  const unit = (n) => `calc(var(--u) * ${Math.round(n * 100) / 100})`;
  const at = (x, y, z) => `translate3d(${unit(x)}, ${unit(y)}, ${unit(z)})`;

  function plane(className, width, height, transform, ...children) {
    const node = make("span", className, ...children);
    Object.assign(node.style, { width: unit(width), height: unit(height), margin: `${unit(-height / 2)} 0 0 ${unit(-width / 2)}`, transform });
    return node;
  }

  /** A box in one material. The edges that run front to back are rounded by `radius`, in `steps` flat strips per corner.
   *  Each plane is shaded for a light above and to the left; `front: false` leaves the front open. */
  function box(material, { w, h, d, x = 0, y = 0, z = 0, radius = 0, steps = 2, front = true }) {
    const SHADOW = { body: "180 189 216", ear: "190 52 104", led: "27 36 64" }[material];
    const strength = material === "led" ? 0.4 : 1;
    const paint = (node, shade, fall = 0) => {
      const [near, far] = [shade * strength, Math.min(1, shade + fall) * strength];
      node.style.backgroundImage = `linear-gradient(90deg, rgb(${SHADOW} / ${near.toFixed(2)}), rgb(${SHADOW} / ${far.toFixed(2)}))`;
      return node;
    };
    const name = `sc-plane sc-${material}`;
    const side = (angle, length, px, py) => paint(
      plane(name, d + 0.4, length + 0.5, `${at(x + px, y + py, z)} rotateZ(${angle}deg) rotateY(90deg)`),
      0.5 + 0.5 * (0.35 * Math.cos(angle * Math.PI / 180) + 0.8 * Math.sin(angle * Math.PI / 180)), 0.18);
    const planes = [
      side(0, h - 2 * radius, w / 2, 0), side(180, h - 2 * radius, -w / 2, 0),
      side(90, w - 2 * radius, 0, h / 2), side(270, w - 2 * radius, 0, -h / 2),
      paint(plane(name, w, h, `${at(x, y, z - d / 2)} rotateY(180deg)`), 0.7),
    ];
    if (front) planes.push(paint(plane(name, w, h, at(x, y, z + d / 2)), 0.05));
    planes.slice(4).forEach((node) => { node.style.borderRadius = unit(radius); });
    const half = Math.PI / 4 / steps;
    for (let i = 0; radius && i < 4 * steps; i++) {
      const angle = half * (2 * i + 1);
      const [cx, cy] = [Math.sign(Math.cos(angle)) * (w / 2 - radius), Math.sign(Math.sin(angle)) * (h / 2 - radius)];
      const reach = radius * Math.cos(half);
      planes.push(side(angle * 180 / Math.PI, 2 * radius * Math.sin(half), cx + reach * Math.cos(angle), cy + reach * Math.sin(angle)));
    }
    return planes;
  }

  function face() {
    const features = icon("").firstChild;
    features.setAttribute("viewBox", "-22 -15 44 30");
    features.innerHTML = `<g class="sc-cheeks"><ellipse cx="-14.8" cy="4.5" rx="3.2" ry="2.1"/><ellipse cx="14.8" cy="4.5" rx="3.2" ry="2.1"/></g>
      <path class="sc-joy" d="M-13-1q4-6.5 8 0M5-1q4-6.5 8 0M-4.5 5.5q4.5 5 9 0"/>
      <g class="sc-eyes"><rect/><rect/><path class="sc-mouth" d="M-3 7.4h6"/></g>`;
    const look = plane("sc-look", 44, 30, "", features);
    const sheen = make("i");
    const skull = make("span", "sc-skull",
      ...box("body", { w: 56, h: 42, d: 38, radius: 10, steps: 4, front: false }),
      ...box("ear", { w: 7, h: 19, d: 18, x: -31, radius: 2 }),
      ...box("ear", { w: 7, h: 19, d: 18, x: 31, radius: 2 }),
      ...box("body", { w: 4, h: 7, d: 4, y: -24 }),
      plane("sc-bloom", 12, 5, at(0, -30, 0)),
      ...box("led", { w: 14, h: 6.5, d: 10, y: -30, radius: 2 }),
      // The front is a frame with a hole. The visor lies 4 units behind it and is wider than the hole, so nothing shows past its edge. The features float in between, the glass is on top.
      plane("sc-visor", 53, 39, at(0, 0, 15)),
      look,
      plane("sc-frame", 56.6, 42.6, at(0, 0, 19.1)),
      plane("sc-glass", 44.4, 30.4, at(0, 0, 18.9), sheen));
    const node = make("span", "sc-face", make("i", "sc-shadow"), make("span", "sc-float", make("span", "sc-pose", skull)));
    node.setAttribute("aria-hidden", "true");
    node.dataset.mood = "idle";
    return { node, skull, look, sheen };
  }

  const avatarFace = face();
  const avatar = avatarFace.node;
  const title = make("span", "sc-title");
  title.id = "sc-title";
  const status = make("span", "sc-status");
  const resetButton = button("sc-tool", icon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'));
  const closeButton = button("sc-tool", icon('<path d="M18 6 6 18M6 6l12 12"/>'));
  const log = make("div", "sc-log");
  log.setAttribute("role", "log");
  log.tabIndex = 0;
  const topicsLabel = make("span");
  const topicsToggle = button("sc-topics-toggle", topicsLabel, icon('<path d="m6 9 6 6 6-6"/>'));
  topicsToggle.setAttribute("aria-controls", "sc-topics");
  const topics = make("div", "sc-chips");
  topics.id = "sc-topics";
  const input = make("input", "sc-input");
  Object.assign(input, { type: "text", autocomplete: "off", maxLength: 300, enterKeyHint: "send" });
  const sendButton = button("sc-send", icon('<path d="M12 19V5M5 12l7-7 7 7"/>'));
  sendButton.type = "submit";
  const micButton = button("sc-mic", icon('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4"/>'));
  const form = make("form", "sc-form", input, ...(voice?.supported ? [micButton] : []), sendButton);
  const panel = make("section", "sc-panel",
    make("div", "sc-head", avatar, make("div", "sc-heading", title, status), resetButton, closeButton),
    log, make("div", "sc-foot", topicsToggle, topics, form));
  panel.id = "sc-panel";
  panel.tabIndex = -1;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "sc-title");
  panel.inert = true;

  const launcherFace = face();
  const tooltip = make("span", "sc-tooltip");
  tooltip.setAttribute("aria-hidden", "true"); // the button has the same words as its label
  const launcher = button("sc-launcher", launcherFace.node, icon('<path d="m6 9 6 6 6-6"/>'), make("i", "sc-dot"), tooltip);
  launcher.setAttribute("aria-controls", "sc-panel");
  launcher.setAttribute("aria-expanded", "false");
  const root = make("div", "sc", panel, launcher);
  document.body.append(root);

  /* ---------- State ---------- */

  let messages = []; // { from: "user", chip, intent or text } or { from: "bot", id, extra, lang } or { from: "bot", reply }
  let open = false;
  let showTopics = true;
  let working = false; // thinking, or carrying out a command
  let hearing = null; // the speech recognition that is running, see startVoice()
  let answerTimer = 0;
  let moodTimer = 0;

  function mood(name, revertAfter = 0) {
    clearTimeout(moodTimer);
    avatar.dataset.mood = name;
    if (revertAfter) moodTimer = setTimeout(rest, revertAfter);
  }
  const rest = () => mood(hearing ? "hearing" : input.value.trim() ? "listening" : "idle");

  function renderStatus() {
    micButton.disabled = working;
    status.textContent = hearing ? t().hearing : working ? t().thinking : navigator.onLine === false ? t().offline : t().online;
  }

  /* ---------- Drawing messages ---------- */

  /** **bold** becomes <b>; everything stays text. */
  function rich(tag, text) {
    const node = make(tag);
    text.split("**").forEach((part, i) => { if (part) node.append(i % 2 ? make("b", "", part) : part); });
    return node;
  }

  /** A suggestion: a question by its id, or a command such as { type: "summary" }. */
  function chip(item, lang) {
    const command = typeof item === "object";
    const node = button("sc-chip", command ? copilot.label(item, lang) : brain.CHIPS[item][lang]);
    node.addEventListener("click", () => ask(command ? { intent: item } : { chip: item, lang }));
    return node;
  }

  /** A button inside an answer: a place to go, a question, or a command. A place that comes first is the main one. */
  function action(item, lang, first) {
    const command = typeof item === "object";
    const place = TEXT[lang].go[item];
    const node = button(`sc-action${place && first ? " is-primary" : ""}`, command ? copilot.label(item, lang) : place || brain.CHIPS[item][lang]);
    node.addEventListener("click", () => {
      if (command && item.now) {
        add({ from: "bot", reply: { id: "printing" } });
        copilot.printReport(ui);
      } else if (command) ask({ intent: item });
      else if (place) go(item);
      else ask({ chip: item, lang });
    });
    return node;
  }

  const CHECK = '<path d="m5 12.5 4.5 4.5L19 7.5"/>';

  /** navigator.clipboard needs HTTPS or localhost; the old way also works on a phone opening http://<laptop-ip>. */
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = make("textarea", "sc-copy-area", text);
      area.readOnly = true;
      const back = document.activeElement;
      root.append(area);
      area.select();
      let done = false;
      try { done = document.execCommand("copy"); } catch { /* not supported */ }
      area.remove();
      back?.focus({ preventScroll: true });
      return done;
    }
  }

  /* Cards follow the dashboard: each has a sync(), called whenever the results are drawn again. */
  const synced = new Map();
  function syncCards() {
    for (const [card, sync] of synced) card.isConnected ? sync() : synced.delete(card);
  }

  /** The live summary. Its bars press the brand rows of the dashboard, for as long as it shows the result that is open there. */
  function summaryCard(words) {
    const { scan } = words;
    const app = window.ShelfAIApp;
    const fact = (name, value) => make("div", "", make("dt", "", name), make("dd", "sc-num", value));

    const press = async (intent) => {
      if (working || app.busy) return;
      stopVoice();
      const { reply } = await copilot.run({ ...intent, anywhere: true }, ui);
      if (!reply.ok) return;
      mood("happy", 1800);
      card.scrollIntoView({ block: "nearest" });
    };
    const bars = scan.rows.map((row) => {
      const share = `${(Math.round(row.share * 10) / 10).toFixed(1)}%`;
      const bar = button("sc-bar", make("span", "", row.name), make("span", "sc-num", words.unit(row.facings)), make("b", "sc-num", share), make("i"));
      bar.style.setProperty("--c", row.color);
      bar.style.setProperty("--w", Math.min(1, row.share / 100));
      bar.addEventListener("click", () => press(bar.ariaPressed === "true" ? { type: "filter", all: true } : { type: "filter", brand: row.name }));
      return bar;
    });

    const label = make("span", "", words.copy);
    const copyButton = button("sc-action sc-copy", label);
    copyButton.setAttribute("aria-live", "polite");
    let timer = 0;
    copyButton.addEventListener("click", async () => {
      const done = await copy(words.text);
      clearTimeout(timer);
      copyButton.classList.toggle("is-copied", done);
      copyButton.replaceChildren(...(done ? [icon(CHECK)] : []), done ? words.copied : words.failed);
      timer = setTimeout(() => { copyButton.classList.remove("is-copied"); copyButton.replaceChildren(label); }, 2000);
    });
    let quick = null; // what the second button does now
    const quickButton = button("sc-action");
    quickButton.addEventListener("click", () => (quick.type === "summary" ? ask({ intent: quick }) : press(quick)));
    const note = make("p", "sc-tip");

    const card = make("div", "sc-summary",
      make("div", "sc-summary-head", make("p", "", make("b", "", scan.store), scan.aisle), make("p", `sc-verdict${scan.flagged ? " is-review" : ""}`, words.status)),
      make("dl", "", fact(words.facings, String(scan.facings)), fact(words.threshold, `${scan.threshold}%`), fact(words.confidence, words.confidenceValue)));
    if (bars.length) card.append(make("ul", "sc-bars", ...bars.map((bar) => make("li", "", bar))));
    if (words.tip) card.append(make("p", "sc-tip", words.tip));
    card.append(note, make("div", "sc-actions", copyButton, quickButton));

    const sync = () => {
      const now = copilot.snapshot();
      const current = now?.id === scan.id && now.threshold === scan.threshold;
      const filtered = current && Boolean(app.brand || app.sku);
      bars.forEach((bar, i) => {
        bar.disabled = !current;
        bar.ariaPressed = String(current && app.brand === scan.rows[i].name && !app.sku);
      });
      card.classList.toggle("is-filtered", filtered && !app.sku);
      note.textContent = current ? words.hint : words.old;
      note.hidden = !bars.length || filtered;
      quick = !current ? { type: "summary" } : filtered ? { type: "filter", all: true } : { type: "chart", to: app.chart === "pie" ? "donut" : "pie" };
      quickButton.textContent = copilot.label(quick, i18n.lang, true);
      quickButton.hidden = !now || (!bars.length && current);
    };
    synced.set(card, sync);
    sync();
    return card;
  }

  /** What the model knows: SKU names per brand, with a count on those in the open scan. */
  function skuCard({ groups, folded, whole, unit, shelf }) {
    const marks = []; // [node, SKU keys it counts]
    const mark = (keys) => {
      const node = make("em", "sc-shelf sc-num");
      marks.push([node, keys]);
      return node;
    };
    const card = make("div", "sc-skus", ...groups.map(({ brand, total, skus }) => {
      const head = [make("i", "sc-swatch"), make("b", "", brand), make("span", "sc-num", unit(whole ? total : skus.length))];
      const list = make("ul", "", ...skus.map((sku) => make("li", "", sku.name, mark([sku.key]))));
      const group = folded
        ? make("details", "", make("summary", "", ...head, mark(skus.map((sku) => sku.key)), icon('<path d="m6 9 6 6 6-6"/>')), list)
        : make("div", "", make("p", "", ...head), list);
      if (folded) group.name = "sc-skus"; // one open at a time
      group.style.setProperty("--c", brandColor(brand)); // app.js
      return group;
    }));
    const sync = () => {
      const products = copilot.snapshot()?.products || [];
      for (const [node, keys] of marks) {
        const count = products.filter((product) => keys.includes(product.key)).reduce((sum, product) => sum + product.count, 0);
        node.textContent = count ? shelf(count) : "";
        node.hidden = !count;
      }
    };
    synced.set(card, sync);
    sync();
    return card;
  }

  function rows(list, count) {
    return make("ul", "sc-rows", ...list.map((row) => {
      const item = make("li", "", make("span", "", row.name), make("span", "sc-num", count(row)), make("b", "sc-num", `${row.share}%`), make("i"));
      item.style.setProperty("--c", row.color);
      item.style.setProperty("--w", Math.min(1, row.share / 100));
      return item;
    }));
  }

  function drawMessage(message) {
    if (message.from === "user") {
      return make("div", "sc-msg sc-user", message.intent ? copilot.label(message.intent, i18n.lang) : message.chip ? brain.CHIPS[message.chip][message.lang || i18n.lang] : message.text);
    }
    const lang = message.lang || i18n.lang;
    const answer = message.reply ? copilot.describe(message.reply, lang) : brain.reply(message.id, lang, message.extra);
    const bubble = make("div", "sc-msg sc-bot");
    bubble.lang = lang === "zh" ? "zh-Hans" : "en";
    if (answer.done) bubble.append(make("p", "sc-done", icon(CHECK), make("span", "", answer.done)));
    bubble.append(...answer.p.map((line) => rich("p", line)));
    if (answer.summary) {
      bubble.classList.add("is-wide");
      bubble.append(summaryCard(answer.summary));
    }
    if (answer.skus) {
      bubble.classList.add("is-wide");
      bubble.append(skuCard(answer.skus));
    }
    if (answer.list.length) bubble.append(make("ul", "", ...answer.list.map((line) => rich("li", line))));
    if (answer.rows.length) bubble.append(rows(answer.rows.slice(0, 5), (row) => `${row.facings}`));
    if (answer.after) bubble.append(rich("p", answer.after));
    // The chat covers the whole page on a phone, and the chart's card on a desktop: offer a way to see what changed.
    const covered = narrow.matches ? ["chart", "filter", "threshold"] : ["chart"];
    const actions = message.reply?.ok && covered.includes(message.reply.id) ? ["result", ...answer.actions] : answer.actions;
    if (actions.length) bubble.append(make("div", "sc-actions", ...actions.map((item, i) => action(item, lang, i === 0))));
    const group = make("div", "sc-group", bubble);
    if (answer.chips.length) group.append(make("div", "sc-chips", ...answer.chips.map((item) => chip(item, lang))));
    return group;
  }

  function add(message) {
    messages.push(message);
    const node = drawMessage(message);
    node.classList.add("is-new");
    log.append(node);
    // A long answer is read from its top, so stop there instead of at the end.
    const last = node.offsetTop - 12;
    log.scrollTop = message.from === "bot" ? Math.min(last, log.scrollHeight) : log.scrollHeight;
  }

  /** Commands first when there is a scan to use them on, questions about ShelfAI otherwise. */
  function suggestions() {
    const { view } = document.body.dataset;
    if (view === "landing" || !window.ShelfAIApp?.audit) return brain.WELCOME;
    const second = view === "analysis" ? { type: "chart", to: window.ShelfAIApp.chart === "pie" ? "donut" : "pie" } : "sos";
    return [{ type: "summary" }, second, "skus", "review", "photo"];
  }

  function renderTopics() {
    topicsToggle.setAttribute("aria-expanded", String(showTopics));
    topics.hidden = !showTopics;
    topics.replaceChildren(...suggestions().map((item) => chip(item, i18n.lang)));
  }

  /** Everything that depends on the language, including the conversation so far. */
  function render() {
    const words = t();
    root.lang = i18n.lang === "zh" ? "zh-Hans" : "en";
    launcher.setAttribute("aria-label", words.open);
    tooltip.textContent = words.open;
    title.textContent = words.title;
    for (const [node, text] of [[resetButton, words.reset], [closeButton, words.close], [sendButton, words.send]]) {
      node.setAttribute("aria-label", text);
      node.title = text;
    }
    log.setAttribute("aria-label", words.log);
    renderMic();
    input.setAttribute("aria-label", words.placeholder);
    topicsLabel.textContent = words.topics;
    const typing = log.querySelector(".sc-typing");
    const { scrollTop } = log;
    log.replaceChildren(...messages.map(drawMessage), ...(typing ? [typing] : []));
    log.scrollTop = scrollTop;
    renderStatus();
    renderTopics();
  }

  /* ---------- Asking ---------- */

  const ui = { go: (name) => go(name), close: () => setOpen(false), lang: () => i18n.lang, setLang: (lang) => i18n.setLang(lang) };

  /** Works out the answer to a question, or carries out a command. */
  async function answer({ id, text, intent }) {
    if (!intent) {
      const topic = id || brain.find(text).id;
      const about = ["skus", "product", "brand"].includes(topic);
      const asked = id === "skus" ? { all: true } : text && catalog.search(text, { sure: about });
      // "Do you support PDF export?" names no cereal: a topic that knows the answer goes first.
      if (asked && (about || topic === "fallback" || !asked.missing || asked.keys || asked.brands)) intent = { type: "skus", ...asked };
      else if (topic === "results" || about) intent = { type: "summary" };
      else return { message: { id: topic, extra: topic === "review" ? copilot.snapshot() : undefined } };
    }
    const { reply, after } = await copilot.run(intent, ui);
    return { message: { reply }, after };
  }

  function ask({ chip: id, text, lang, intent }) {
    if (working) return; // one at a time; what is typed stays in the box
    stopVoice();
    if (text) {
      intent = copilot.parse(text, copilot.snapshot());
      input.value = "";
    }
    const pinned = text && brain.isChinese(text) ? "zh" : lang && lang !== i18n.lang ? lang : undefined;
    showTopics = false;
    renderTopics();
    add(id ? { from: "user", chip: id, lang: pinned } : text ? { from: "user", text } : { from: "user", intent });

    const typing = make("div", "sc-msg sc-bot sc-typing", make("i"), make("i"), make("i"));
    typing.setAttribute("aria-label", t().typing);
    log.append(typing);
    log.scrollTop = log.scrollHeight;
    mood("thinking");
    working = true;
    const mine = answerTimer = setTimeout(async () => {
      let result;
      try {
        result = await answer({ id, text, intent });
      } catch (error) {
        console.error(error);
        result = { message: { id: "fallback" } };
      }
      if (mine !== answerTimer) return; // the chat was cleared meanwhile
      working = false;
      log.querySelector(".sc-typing")?.remove();
      const { message, after } = result;
      // Commands answer in the page's language, questions in the language they were asked in.
      add({ from: "bot", ...message, lang: message.reply && message.reply.id !== "skus" ? undefined : pinned });
      renderStatus();
      renderTopics();
      if (message.id === "fallback" || (message.reply && !message.reply.ok)) mood("curious", 2600);
      else mood("happy", 1800);
      if (after) setTimeout(after, narrow.matches ? 700 : 250);
    }, 450 + Math.random() * 250);
    renderStatus();
  }

  /* ---------- Speaking ---------- */

  function renderMic() {
    const words = t();
    root.classList.toggle("is-hearing", Boolean(hearing));
    micButton.setAttribute("aria-label", hearing ? words.micStop : words.mic);
    micButton.title = hearing ? words.micStop : words.mic;
    input.placeholder = hearing ? words.hearing : words.placeholder;
    renderStatus();
  }

  function endVoice() {
    hearing = null;
    renderMic();
    rest();
  }

  /** Words appear in the box as they are heard; the finished sentence is sent like a typed one. */
  function startVoice() {
    const typed = input.value;
    input.value = "";
    hearing = {
      typed,
      session: voice.listen({
        lang: i18n.lang,
        onText(text) {
          input.value = text.slice(0, input.maxLength);
          input.scrollLeft = input.scrollWidth;
        },
        onDone(text) {
          endVoice();
          ask({ text: text.slice(0, input.maxLength) });
        },
        onFail(why) {
          input.value = typed;
          endVoice();
          // The same problem twice in a row is said once, in the newest place.
          if (messages.at(-1).id === "voice" && messages.at(-1).extra) {
            messages.pop();
            log.lastElementChild.remove();
          }
          add({ from: "bot", id: "voice", extra: why });
          mood("curious", 2600);
        },
      }),
    };
    renderMic();
    rest();
  }

  /** Throws away what was heard and puts back what was in the box before. */
  function stopVoice() {
    if (!hearing) return;
    const { session, typed } = hearing;
    session.abort();
    input.value = typed;
    endVoice();
  }

  micButton.addEventListener("click", () => {
    if (!hearing) return startVoice();
    const { session, typed } = hearing;
    session.stop(); // sends what was heard so far, if anything
    if (!hearing) return;
    input.value = typed;
    endVoice();
  });

  function reset() {
    stopVoice();
    clearTimeout(answerTimer);
    answerTimer = 0;
    working = false;
    messages = [{ from: "bot", id: "welcome" }];
    showTopics = true;
    input.value = "";
    log.replaceChildren();
    render();
    log.scrollTop = 0;
    mood("idle");
  }

  /* ---------- Buttons inside answers ---------- */

  /** Runs `then` in that view, once it has been drawn. */
  function inView(view, then) {
    if (document.body.dataset.view === view) return then();
    document.addEventListener("shelfai:route", then, { once: true });
    location.hash = view;
  }
  function section(id) {
    const jump = () => document.querySelector(`#landing [data-lp-scroll="${id}"]`)?.click();
    if (document.body.dataset.view === "landing") return jump();
    inView("landing", () => requestAnimationFrame(() => requestAnimationFrame(jump)));
  }

  function go(name) {
    if (name === "result") return setOpen(false);
    if (narrow.matches || name === "store" || name === "aisle") setOpen(false, false);
    const SECTIONS = { how: "lp-how", stack: "lp-stack", why: "lp-why", problem: "lp-problem" };
    if (SECTIONS[name]) section(SECTIONS[name]);
    else if (name === "store") {
      const { view } = document.body.dataset;
      inView(view === "landing" ? "home" : view, () => document.querySelector("[data-store]").click());
    } else if (name === "aisle") {
      inView("home", () => {
        const aisle = document.getElementById("location");
        aisle.scrollIntoView({ block: "center" });
        aisle.focus({ focusVisible: true });
        try { aisle.showPicker(); } catch { /* the browser wants a direct click for this: the focus ring shows where */ }
      });
    } else location.hash = name;
  }

  /* ---------- Open and close ---------- */

  function setOpen(next, returnFocus = true) {
    if (next === open) return;
    if (!next) stopVoice();
    open = next;
    root.classList.toggle("is-open", open);
    panel.inert = !open;
    launcher.setAttribute("aria-expanded", String(open));
    if (open) {
      rest();
      renderTopics();
      document.dispatchEvent(new CustomEvent("shelfai:chat-open"));
      fitKeyboard();
      // On a touch screen focusing the box would open the keyboard over the suggestions, so focus the panel.
      (touch.matches ? panel : input).focus({ preventScroll: true });
    } else if (returnFocus) launcher.focus({ preventScroll: true });
    wake(); // the head now showing catches up with the cursor
  }

  /* ---------- Looking at the cursor ---------- */

  /* The head turns on a spring and the eyes get there first. The loop runs only while something still has to move. */
  const TURN = { yaw: 28, pitch: 22, eyeX: 4, eyeY: 3 };
  const REST = { yaw: -10, pitch: 6 };
  const STILL = { yaw: -14, pitch: 8 }; // touch screens and reduced motion: no tracking
  const still = matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)");
  const bots = [{ ...launcherFace, range: 1 }, { ...avatarFace, range: 18 / 28 }];
  let cursor = null;
  let frame = 0;
  let lastFrame = 0;

  function pose(bot, { yaw, pitch }, eyeX = yaw / TURN.yaw * TURN.eyeX, eyeY = -pitch / TURN.pitch * TURN.eyeY) {
    Object.assign(bot, { yaw, pitch, eyeX, eyeY });
    bot.skull.style.transform = `rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg)`;
    bot.look.style.transform = at(eyeX, eyeY, 18);
    bot.sheen.style.transform = `translateX(${unit(-yaw / 2.2)}) rotate(24deg)`;
  }

  /** Where a head wants to look: turns quickly for a near cursor and levels off towards the limit for a far one. */
  function aim(bot) {
    if (!cursor) return { ...REST, eyeX: REST.yaw / TURN.yaw * TURN.eyeX, eyeY: -REST.pitch / TURN.pitch * TURN.eyeY };
    const { left, top, width, height } = bot.node.getBoundingClientRect();
    const [dx, dy] = [cursor.x - left - width / 2, cursor.y - top - height / 2];
    const [h, v] = [dx / Math.hypot(dx, 240), dy / Math.hypot(dy, 240)];
    return { yaw: h * TURN.yaw * bot.range, pitch: -v * TURN.pitch * bot.range, eyeX: h * TURN.eyeX, eyeY: v * TURN.eyeY };
  }

  function step(now) {
    const dt = Math.min(0.034, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    const bot = bots[open ? 1 : 0]; // the other one is hidden
    const goal = aim(bot);
    let moving = false;
    const next = {};
    for (const axis of ["yaw", "pitch"]) {
      const speed = `${axis}Speed`;
      bot[speed] = (bot[speed] || 0) + ((goal[axis] - bot[axis]) * 130 - (bot[speed] || 0) * 19) * dt;
      next[axis] = bot[axis] + bot[speed] * dt;
      if (Math.abs(goal[axis] - next[axis]) > 0.05 || Math.abs(bot[speed]) > 0.3) moving = true;
    }
    const ease = 1 - Math.exp(-14 * dt);
    const [eyeX, eyeY] = ["eyeX", "eyeY"].map((axis) => bot[axis] + (goal[axis] - bot[axis]) * ease);
    if (moving) pose(bot, next, eyeX, eyeY);
    else {
      pose(bot, goal, goal.eyeX, goal.eyeY);
      bot.yawSpeed = bot.pitchSpeed = 0;
    }
    frame = moving ? requestAnimationFrame(step) : 0;
  }

  function wake() {
    if (frame || still.matches) return;
    lastFrame = performance.now();
    frame = requestAnimationFrame(step);
  }

  /* Blinks come from a timer, not a CSS loop, so the page is idle in between. */
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  function blink() {
    const { node } = bots[open ? 1 : 0];
    if (!calm.matches && !document.hidden) {
      node.classList.add("is-blinking");
      setTimeout(() => node.classList.remove("is-blinking"), 110);
    }
    setTimeout(blink, 2400 + Math.random() * 3600);
  }
  setTimeout(blink, 2000);

  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    cursor = null;
    bots.forEach((bot) => pose(bot, still.matches ? STILL : REST));
  }

  addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    cursor = { x: event.clientX, y: event.clientY };
    wake();
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { cursor = null; wake(); });
  still.addEventListener("change", settle);
  settle();

  /** Phones: keep the sheet above the on-screen keyboard. */
  function fitKeyboard() {
    const view = window.visualViewport;
    if (!view || !open) return;
    root.style.setProperty("--sc-view", `${Math.round(view.height)}px`);
    root.style.setProperty("--sc-lift", `${Math.max(0, Math.round(innerHeight - view.height - view.offsetTop))}px`);
  }

  launcher.addEventListener("click", () => setOpen(!open));
  closeButton.addEventListener("click", () => setOpen(false));
  resetButton.addEventListener("click", () => { reset(); if (!touch.matches) input.focus(); });
  topicsToggle.addEventListener("click", () => { showTopics = !showTopics; renderTopics(); });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (hearing) return micButton.click(); // Enter or Send while speaking: that was the whole sentence
    if (text) ask({ text });
  });
  input.addEventListener("input", () => {
    if (hearing) { // typing takes over from speaking
      const text = input.value;
      stopVoice();
      input.value = text;
    }
    if (!working) rest();
  });
  root.addEventListener("keydown", (event) => {
    // Enter that confirms a pinyin candidate must not send the half-typed question.
    if (event.key === "Enter" && (event.isComposing || event.keyCode === 229)) event.preventDefault();
    // The dashboard opens the camera on "c": not while the focus is in the chat.
    if (!event.ctrlKey && !event.metaKey && event.key !== "Escape") event.stopPropagation();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open && !event.isComposing && !document.querySelector("dialog[open]")) setOpen(false);
  });
  window.visualViewport?.addEventListener("resize", fitKeyboard);
  window.visualViewport?.addEventListener("scroll", fitKeyboard);
  addEventListener("online", renderStatus);
  addEventListener("offline", renderStatus);
  document.addEventListener("shelfai:lang", () => { stopVoice(); render(); });
  document.addEventListener("shelfai:route", renderTopics);
  document.addEventListener("shelfai:results-drawn", () => { renderTopics(); syncCards(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopVoice(); });

  /** For chatbot-nudges.js. */
  window.ShelfAIChat = {
    root, launcher, face: launcherFace.node,
    isOpen: () => open,
    /** Opens the chat with a command already running, or with something the robot says first. */
    openWith({ intent, reply }) {
      setOpen(true);
      if (working) return;
      if (intent) return ask({ intent });
      showTopics = false;
      renderTopics();
      add({ from: "bot", reply });
    },
  };

  reset();
})();

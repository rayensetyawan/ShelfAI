/* The ShelfAI robot's nudges: one small bubble above its head when something in the app is worth a look.
 *
 *  - It listens to the events app.js sends (shelfai:scan-complete, threshold-change, queue-change, route): no polling.
 *  - One bubble at a time. A scan is announced once; the other nudges also wait out a cooldown.
 *  - Never while the chat or a dialog is open, on the overview page, where the robot is hidden, or in print.
 */
(() => {
  "use strict";

  const chat = window.ShelfAIChat;
  const copilot = window.ShelfAICopilot;
  const i18n = window.ShelfAILandingI18n;
  if (!chat || !copilot || !i18n) return;

  const SHOW_FOR = 8000;
  const COOLDOWN = 45000; // for everything except a new scan
  const HINT_AFTER = 12000;
  const HINT_KEY = "shelfai.hint"; // sessionStorage: shown once per visit

  const share = (scan) => `${Math.round(scan.rows[0].share * 10) / 10}%`;
  const WORDS = {
    en: {
      close: "Dismiss",
      review: (x) => [`Avg confidence is **${x.scan.confidence}%** (Needs review).`, "Check tips or adjust threshold?"],
      empty: (x) => [`No products found at **${x.scan.threshold}%**.`, "Try a lower threshold?"],
      ready: (x) => [`Scan ready. **${x.scan.rows[0].name}** leads with ${share(x.scan)} of ${x.scan.facings} ${x.scan.facings === 1 ? "facing" : "facings"}.`, "Summarize?"],
      queue: (x) => [`**${x.pending} offline ${x.pending === 1 ? "capture" : "captures"}** waiting.`, "Review or retry?"],
      hint: () => ["Tip: I can filter brands, toggle Pie/Donut, or summarize scans.", "Show me"],
    },
    zh: {
      close: "关闭提示",
      review: (x) => [`平均置信度为 **${x.scan.confidence}%**（需要复核）。`, "查看技巧或调整阈值？"],
      empty: (x) => [`**${x.scan.threshold}%** 阈值下没有识别到商品。`, "试试调低阈值？"],
      ready: (x) => [`扫描完成。共 ${x.scan.facings} 个排面，**${x.scan.rows[0].name}** 以 ${share(x.scan)} 领先。`, "要总结吗？"],
      queue: (x) => [`有 **${x.pending} 张离线照片**等待上传。`, "查看或重试？"],
      hint: () => ["小提示：我可以筛选品牌、切换饼图和环形图，或总结扫描。", "看看怎么用"],
    },
  };
  /* What the robot's head does (data-mood in chatbot.css), first and then for the rest of the nudge. */
  const MOOD = { review: ["alert"], empty: ["alert"], ready: ["happy", "ready"] };

  /* ---------- The bubble ---------- */

  const make = (tag, className, ...children) => {
    const node = document.createElement(tag);
    node.className = className;
    node.append(...children);
    return node;
  };
  const text = make("span", "sc-nudge-text");
  text.setAttribute("role", "status");
  const more = make("span", "sc-nudge-more");
  const openButton = make("button", "sc-nudge-open", text, more);
  const closeButton = make("button", "sc-nudge-close");
  openButton.type = closeButton.type = "button";
  closeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const bubble = make("div", "sc-nudge", openButton, closeButton);
  bubble.inert = true;
  chat.root.append(bubble);

  let active = null; // { kind, scan or pending }
  let timer = 0;
  let endsIn = 0;
  let startedAt = 0;
  let moodTimer = 0;
  let lastShown = -Infinity;
  const announced = new Set();

  function write() {
    const [line, ask] = WORDS[i18n.lang][active.kind](active);
    text.replaceChildren(...line.split("**").map((part, i) => (i % 2 ? make("b", "", part) : part)));
    more.textContent = ask;
    closeButton.setAttribute("aria-label", WORDS[i18n.lang].close);
    closeButton.title = WORDS[i18n.lang].close;
  }

  const canShow = () => !chat.isOpen() && document.body.dataset.view !== "landing"
    && !document.querySelector("dialog[open]") && chat.launcher.getClientRects().length > 0;

  function show(nudge) {
    if (!canShow()) return false;
    active = nudge;
    lastShown = performance.now();
    write();
    bubble.inert = false;
    chat.root.dataset.nudge = nudge.kind;
    clearTimeout(moodTimer);
    const [first, then] = MOOD[nudge.kind] || ["idle"];
    chat.face.dataset.mood = first;
    if (then) moodTimer = setTimeout(() => { chat.face.dataset.mood = then; }, 2600);
    endsIn = SHOW_FOR;
    clearTimeout(timer);
    timer = 0;
    resume();
    return true;
  }

  function dismiss() {
    if (!active) return;
    if (bubble.contains(document.activeElement)) chat.launcher.focus({ preventScroll: true });
    active = null;
    clearTimeout(timer);
    clearTimeout(moodTimer);
    timer = 0;
    bubble.inert = true;
    delete chat.root.dataset.nudge;
    chat.face.dataset.mood = "idle";
  }

  /* The countdown stops while someone is reading it: pointer over it, keyboard focus in it, or the tab in the background. */
  const reading = () => bubble.matches(":hover") || bubble.contains(document.activeElement) || document.hidden;
  function pause() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    endsIn = Math.max(1500, endsIn - (performance.now() - startedAt));
  }
  function resume() {
    if (!active || timer || reading()) return;
    startedAt = performance.now();
    timer = setTimeout(dismiss, endsIn);
  }
  bubble.addEventListener("pointerenter", pause);
  bubble.addEventListener("pointerleave", resume);
  bubble.addEventListener("focusin", pause);
  bubble.addEventListener("focusout", () => setTimeout(resume));
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : resume()));

  closeButton.addEventListener("click", dismiss);
  bubble.addEventListener("keydown", (event) => { if (event.key === "Escape") dismiss(); });
  openButton.addEventListener("click", () => {
    const { kind, scan, pending } = active;
    dismiss();
    if (kind === "ready") chat.openWith({ intent: { type: "summary" } });
    else if (kind === "queue") chat.openWith({ reply: { id: "queue", pending } });
    else if (kind === "hint") chat.openWith({ reply: { id: "commands", scan: copilot.snapshot() } });
    else chat.openWith({ reply: { id: "lowConfidence", scan } });
  });

  /* ---------- When ---------- */

  const cooledDown = () => !active && performance.now() - lastShown > COOLDOWN;
  let scanTimer = 0;
  let hintTimer = 0;
  let lookAtQueue = false; // set on arriving at the dashboard or coming back online, used by the next upload attempt
  let queueTold = 0;
  let chatOpened = false;
  let scanTold = false;

  document.addEventListener("shelfai:scan-complete", ({ detail }) => {
    const { id } = detail.audit;
    if (announced.has(id)) return;
    announced.add(id);
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => { // once the results have been drawn
      const scan = copilot.snapshot();
      if (!scan || scan.id !== id) return;
      if (show({ kind: !scan.facings ? "empty" : scan.flagged ? "review" : "ready", scan })) scanTold = true;
    }, 900);
  });
  // The numbers in the bubble are out of date now. Moving the slider never starts a nudge.
  document.addEventListener("shelfai:threshold-change", () => { if (active?.scan) dismiss(); });

  // app.js tries to upload the queue on arrival and on reconnecting, then sends this: what is left could not be sent.
  document.addEventListener("shelfai:queue-change", ({ detail: { pending, uploaded, added } }) => {
    if (active?.kind === "queue" && (!pending || uploaded)) dismiss();
    if (pending < queueTold) queueTold = pending;
    if (added) return; // the app has just said that this photo was saved
    if (!pending || !lookAtQueue || document.body.dataset.view !== "home" || pending <= queueTold || !cooledDown()) return;
    lookAtQueue = false;
    if (show({ kind: "queue", pending })) queueTold = pending;
  });
  addEventListener("online", () => { lookAtQueue = true; queueTold = 0; }, true);

  function hintSeen() {
    try { return sessionStorage.getItem(HINT_KEY); } catch { return true; }
  }
  function planHint(view) {
    clearTimeout(hintTimer);
    if (!["home", "analysis"].includes(view) || chatOpened || scanTold || hintSeen()) return;
    hintTimer = setTimeout(() => {
      if (chatOpened || scanTold || !cooledDown() || document.hidden || !show({ kind: "hint" })) return;
      try { sessionStorage.setItem(HINT_KEY, "1"); } catch { /* storage unavailable */ }
    }, HINT_AFTER);
  }

  function arrive(view) {
    dismiss();
    if (view === "home") lookAtQueue = true;
    planHint(view);
  }
  document.addEventListener("shelfai:route", (event) => arrive(event.detail.view));
  document.addEventListener("shelfai:chat-open", () => { chatOpened = true; dismiss(); });
  document.addEventListener("shelfai:lang", () => { if (active) write(); });
  addEventListener("beforeprint", dismiss);
  arrive(document.body.dataset.view); // app.js has already sent the first route event
})();

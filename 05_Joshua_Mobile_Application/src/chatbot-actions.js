/* The ShelfAI assistant's copilot: turns "only Kellogg's" or "threshold 70" into the same clicks a person would make.
 *
 *    parse(text, scan)          -> an intent such as { type: "chart", to: "pie" }, or null when it is a question
 *    run(intent, ui)            -> does it, and resolves to { reply, after }
 *    describe(reply, lang)      -> that reply in words, in "en" or "zh" (same shape as ShelfAIKnowledge.reply)
 *    label(intent, lang, short) -> the words on a button for that intent
 *
 * Every action goes through the dashboard's own buttons and slider, so app.js stays the only owner of the state.
 * What is open is read from window.ShelfAIApp (app.js). Commands are understood in English, Chinese and Indonesian.
 */
(() => {
  "use strict";

  const catalog = typeof module !== "undefined" ? require("./chatbot-skus.js") : window.ShelfAISkus;
  const { clean, typo, BRANDS } = catalog;

  /* ---------- Understanding ---------- */

  const POLITE = /^(hey|hi|hello|halo|ok|okay|please|pls|robot|shelfai|can|could|would|will|you|i|id|want|need|like|to|lets|let|us|me|tolong|coba|bisa|bisakah|mohon|kak|aku|saya|mau|ingin)\s+/;
  const POLITE_ZH = /^\s*(请问|请|麻烦你?|帮我|帮忙|我想要?|我要|你?可以|你?能不能|你?能)\s*/;
  const QUESTION = /^(how|what|whats|why|when|where|who|which|does|do|did|is|are|was|should|explain|tell|define|bagaimana|gimana|apa|apakah|kenapa|mengapa|berapa|kapan|siapa)\b/;
  const QUESTION_ZH = /什么|怎么|怎样|如何|为何|多少|哪|几个|是否|区别/;
  const NEGATIVE = /\b(dont|not|never|wont|cant|cannot|doesnt|isnt|jangan|tidak|gak)\b|不要|(?<![识类分个区级特])别/;

  const GO = /\b(open|go|goto|show|view|take|navigate|launch|start|see|switch|visit|jump|back|buka|ke|lihat|tampilkan|mulai|pergi)\b|打开|去|前往|转到|查看|进入|开始|显示|回到|跳转|切换/;
  const CHANGE = /\b(switch|change|swap|select|choose|pick|open|ganti|ubah|pindah|pilih|buka)\b|切换|更换|换|选择|打开/;
  const NARROW = /\b(filter|only|isolate|just|focus|saring|hanya|cuma|fokus)\b|只看|仅看|只显示|仅显示|筛选|过滤/;
  const SHOW = /\b(show|see|view|highlight|switch|tampilkan|lihat|ganti)\b|显示|看|突出/;

  const NAMES_ZH = { 雀巢: "nestle", 家乐氏: "kelloggs", 宝氏: "post", 桂格: "quaker", 通用磨坊: "general mills", 天然山谷: "nature valley", 美禄: "milo" };

  /** Does the sentence name this? Every word must be there in order; long words may have a typo. */
  function names(words, name) {
    const parts = clean(name).replace(/ (original|cereal)$/, "").split(" ");
    return words.some((_, i) => parts.every((part, j) => words[i + j] === part || (part.length >= 5 && (words[i + j] || "").length >= 5 && typo(words[i + j], part))));
  }

  /** Which brands and products of the open scan the sentence names. `known` is one that exists, but not in this scan. */
  function findNames(words, scan) {
    const brands = (scan?.rows || []).map((row) => row.name).filter((name) => names(words, name));
    const products = (scan?.products || []).filter((product) => names(words, product.name))
      .filter((product) => !brands.length || brands.includes(product.brand))
      .sort((a, b) => b.name.length - a.name.length || b.count - a.count);
    const known = Object.keys(BRANDS).find((name) => names(words, name))
      || Object.values(BRANDS).flat().sort((a, b) => b.length - a.length).find((name) => names(words, name));
    return { brands, product: products[0], known };
  }

  /** Speech may arrive as "百分之七十": turn Chinese numbers up to 99 into digits. */
  function digits(text) {
    const value = (char) => "零一二三四五六七八九".indexOf(char.replace("两", "二"));
    return text.replace(/百分之/g, "").replace(/([一二三四五六七八九两])?十([一二三四五六七八九])?/g, (_, tens, ones) => (tens ? value(tens) : 1) * 10 + (ones ? value(ones) : 0));
  }

  function parseThreshold(raw, text) {
    if (!/\b(threshold|ambang|slider)\b|[阈域预]值/.test(text) && !(/\bconfidence\b|置信度/.test(text) && /\b(set|raise|increase|lower|decrease|reduce)\b|调|设|提高|降低/.test(text))) return null;
    const up = /\b(raise|increase|higher|up|stricter|naik|naikkan|tinggikan)\b|提高|调高|升高|增加|调大/.test(text);
    const down = /\b(lower|decrease|reduce|down|looser|turun|turunkan|rendahkan)\b|降低|调低|减小|减少|调小/.test(text);
    const number = digits(raw.normalize("NFKC")).match(/(?<![\d.])(-?\d+(?:[.,]\d+)?)\s*(%?)/);
    if (number) {
      let value = Number(number[1].replace(",", "."));
      if (/[.,]/.test(number[1]) && value > 0 && value <= 1 && !number[2]) value *= 100; // 0.7 means 70%
      const step = up || down ? /\b(by|sebesar)\b/.test(text) || (/阈值|置信度/.test(text) && !/[到至为成]/.test(text)) : false;
      return step ? { type: "threshold", by: up ? value : -value } : { type: "threshold", to: value };
    }
    if (/\b(reset|default|normal|kembalikan)\b|atur ulang|重置|恢复|默认/.test(text)) return { type: "threshold", to: 50, reset: true };
    if (up !== down) return { type: "threshold", by: up ? 10 : -10 };
    return null;
  }

  function parseFilter(text, words, scan) {
    if (/\bskus\b|\b43\b/.test(text) && !NARROW.test(text)) return null;
    if (/\b(reset|clear|remove|hapus|atur ulang)\b.*\b(filters?|brands?|merek)\b|(清除|重置|取消|去掉).*(筛选|过滤)/.test(text)
      || /\b(all|every|semua)\b.*\b(brands?|merek|boxes|products?|produk)\b|(所有|全部).*(品牌|商品)/.test(text)
      || /^(show|tampilkan) (all|everything|semua)$|^显示(全部|所有)$/.test(text)) return { type: "filter", all: true };
    const narrow = NARROW.test(text);
    if (!narrow && catalog.search(text)) return null; // "show Kellogg's SKUs" asks what the model knows
    if ((!narrow && !SHOW.test(text)) || /\b(sos|share|compare|vs)\b|占|比较|对比/.test(text)) return null;
    const { brands, product, known } = findNames(words, scan);
    if (brands.length > 1) return { type: "filter", several: true };
    if (product) return { type: "filter", sku: product.key };
    if (brands.length) return { type: "filter", brand: brands[0] };
    if (known) return { type: "filter", missing: known };
    if (!narrow) return null;
    const rest = text.replace(NARROW, " ").replace(/\b(show|by|the|to|for|on|a|an|one|brands?|merek|boxes|box|my|scan)\b|品牌|一个|的/g, " ").trim();
    return rest && rest.split(" ").length <= 3 ? { type: "filter", missing: rest } : null;
  }

  function parsePlace(text) {
    const PLACES = [
      ["how", /\b(how (it|shelfai|this) works?|cara kerja)\b|工作原理/, false],
      ["stack", /\b(tech stack|technology|teknologi)\b|技术栈/, true],
      ["why", /\bwhy shelfai\b|为什么选/, false],
      ["problem", /\bproblem (section|page)\b/, false],
      ["analysis", /\b(analytics?|analysis|analisis)\b|分析/, true],
      ["home", /\b(dashboard|dasbor|audits|shelf audits)\b|仪表盘|巡检列表/, true],
      ["scan", /\b(scanner|camera|kamera|pemindai|scanning|pindai)\b|扫描|相机|摄像头/, false],
      ["landing", /\b(overview|landing( page)?|home ?page|beranda)\b|概览|首页/, true],
    ];
    if (/^(start|begin|new|mulai|scan)( a)?( new)? (scan|shelf|bay|photo)$/.test(text)) return { type: "go", to: "scan" };
    const found = PLACES.find(([, words, alone]) => words.test(text) && (GO.test(text) || (alone && text.split(" ").length <= 2 && text.length <= 16)));
    return found ? { type: "go", to: found[0] } : null;
  }

  function parse(raw, scan) {
    // "只看Kellogg's" has no spaces: put one between the two scripts.
    let text = clean(raw.normalize("NFKC").replace(/([\u3400-\u9fff])(?=[A-Za-z0-9])|([A-Za-z0-9%])(?=[\u3400-\u9fff])/g, "$1$2 "));
    const asked = POLITE_ZH.test(text);
    while (POLITE.test(text)) text = text.replace(POLITE, "");
    while (POLITE_ZH.test(text)) text = text.replace(POLITE_ZH, "");
    if (!text || NEGATIVE.test(text) || QUESTION.test(text) || QUESTION_ZH.test(text) || (/吗/.test(text) && !asked)) return null;
    let plain = text;
    for (const [zh, name] of Object.entries(NAMES_ZH)) plain = plain.replace(zh, ` ${name} `);
    const words = plain.split(/\s+/).filter(Boolean);
    const short = text.split(" ").length <= 4;

    const chinese = /\b(chinese|mandarin|tionghoa|cina)\b|中文|汉语|华语/.test(text);
    const english = /\b(english|inggris)\b|英文|英语/.test(text);
    if (chinese !== english && (short || CHANGE.test(text))) return { type: "language", to: chinese ? "zh" : "en" };
    if (CHANGE.test(text) && /\b(bahasa )?indonesian?\b|印尼/.test(text)) return { type: "language", to: "id" };
    if (CHANGE.test(text) && /\b(language|bahasa)\b|语言/.test(text)) return { type: "language", to: "other" };

    if (/\b(print|cetak)\b|打印/.test(text) || (/\b(export|ekspor|download|unduh|save|simpan)\b|导出|下载|保存/.test(text) && /\b(report|laporan|pdf|audit)\b|报告/.test(text))) return { type: "print" };
    if (/\b(summary|summari[sz]e|ringkas|ringkasan|rangkum|rangkuman)\b|总结|概括|汇总|摘要/.test(text) || /\b((current|scan|audit|latest) results?|hasil (scan|audit|pindai))\b|(当前|扫描|巡检)结果/.test(text)) return { type: "summary" };
    if (/\b(retry|resend|coba lagi|unggah ulang)\b|重试|重新上传/.test(text)) return { type: "retry" };

    const threshold = parseThreshold(raw, text);
    if (threshold) return threshold;

    const pie = /\b(pie|lingkaran)\b|饼图|饼状图/.test(text);
    const donut = /\b(donut|doughnut|donat)\b|环形图|环状图|圆环/.test(text);
    if (pie !== donut && (short || CHANGE.test(text) || SHOW.test(text))) return { type: "chart", to: pie ? "pie" : "donut" };
    if (!pie && !donut && CHANGE.test(text) && /\b(chart|graph|grafik|diagram)\b|图表/.test(text)) return { type: "chart", to: "other" };

    if (CHANGE.test(text) && /\b(aisle|lorong)\b|通道/.test(text)) return { type: "go", to: "aisle" };
    if (CHANGE.test(text) && /\b(stores?|toko)\b|门店|换店/.test(text)) return { type: "go", to: "store" };

    return parseFilter(text, words, scan) || parsePlace(text);
  }

  /* ---------- Doing ---------- */

  const $ = (id) => document.getElementById(id);
  const app = () => window.ShelfAIApp;

  /** The open scan as plain numbers, or null. A copy, so a summary in the chat does not change later. */
  function snapshot() {
    const audit = app()?.audit;
    if (!audit) return null;
    const { summary, brand_distribution: brands, sku_counts: skus } = audit.data;
    const confidence = avgConfidence(audit.data); // logic.js
    return {
      id: audit.id,
      store: audit.store,
      aisle: audit.aisle,
      facings: summary.total_facings,
      skus: summary.unique_skus_detected,
      threshold: Math.round(summary.confidence_threshold_used * 100),
      flagged: auditStatus(audit.data)[0] !== "success", // logic.js
      // Same rounding as the dashboard, except that 59.6% must not read as "60%, under 60%".
      confidence: confidence < 0.6 && confidence >= 0.595 ? Math.floor(confidence * 1000) / 10 : Math.round(confidence * 100),
      rows: [...brands].sort((a, b) => b.sos_percentage - a.sos_percentage)
        .map((b) => ({ name: b.brand, share: b.sos_percentage, facings: b.facing_count, color: brandColor(b.brand) })), // app.js
      products: skus.map((s) => ({ key: s.sku_key, name: s.product_name, brand: s.brand, count: s.count })),
    };
  }

  /** Resolves with the event's detail. Call it before starting what will send the event. */
  const once = (name) => new Promise((done) => document.addEventListener(name, (event) => done(event.detail), { once: true }));

  async function openView(view) {
    if (document.body.dataset.view === view) return;
    const arrived = once("shelfai:route"); // sent after the view has been drawn
    location.hash = view;
    await arrived;
  }
  const reveal = (node) => node.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  /** A threshold that would help this scan: higher when it is unsure, lower when it found nothing, or null. */
  function betterThreshold(scan) {
    if (!scan.facings) return scan.threshold > 35 ? 35 : null;
    if (scan.threshold < 50) return 50;
    return scan.threshold <= 85 ? Math.ceil((scan.threshold + 10) / 5) * 5 : null;
  }

  const NEEDS_SCAN = ["chart", "filter", "threshold", "print", "summary"];
  const onScan = {
    async chart(intent) {
      const to = intent.to === "other" ? (app().chart === "pie" ? "donut" : "pie") : intent.to;
      const already = app().chart === to;
      const toggle = document.querySelector(`[data-chart="${to}"]`);
      if (!already) toggle.click();
      reveal(toggle.closest(".card"));
      return { id: "chart", ok: true, to, already };
    },

    async filter(intent) {
      const scan = snapshot();
      if (intent.missing || intent.several) return { id: "pick", missing: intent.missing, rows: scan.rows };
      if (intent.all) {
        $("legend-all").click();
        return { id: "filter", ok: true, facings: scan.facings };
      }
      const item = intent.sku ? scan.products.find((p) => p.key === intent.sku) : scan.rows.find((row) => row.name === intent.brand);
      if (!item) return { id: "pick", missing: intent.brand || "", rows: scan.rows }; // a button from an older scan
      // Both are toggles: pressing the one that is already on would switch it off.
      const on = intent.sku ? app().sku === intent.sku : app().brand === intent.brand && !app().sku;
      const buttons = document.querySelectorAll(intent.sku ? "#brands [data-sku]" : "#legend [data-brand]");
      if (!on) [...buttons].find((node) => (intent.sku ? node.dataset.sku === intent.sku : node.dataset.brand === intent.brand)).click();
      reveal($("stage"));
      return { id: "filter", ok: true, name: item.name, facings: intent.sku ? item.count : item.facings, sku: Boolean(intent.sku) };
    },

    async threshold(intent) {
      const before = snapshot();
      const slider = $("conf");
      const wanted = intent.by ? before.threshold + intent.by : intent.to;
      const target = Math.round(Math.min(95, Math.max(5, wanted)) / 5) * 5; // the slider's own range and step
      const limited = !intent.by && target !== wanted;
      if (target === before.threshold) return { id: "threshold", ok: true, already: true, limited, to: target };
      if (app().busy) return { id: "busy" };
      const analysed = once("shelfai:threshold-change");
      slider.value = target;
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      slider.dispatchEvent(new Event("change", { bubbles: true }));
      const { ok } = await analysed;
      const after = snapshot();
      if (!ok) return { id: "offline", threshold: after.threshold };
      return { id: "threshold", ok: true, to: after.threshold, limited, facings: after.facings, was: before.facings, leader: after.rows[0] };
    },

    async print() {
      return { id: "print", scan: snapshot(), only: app().sku ? snapshot().products.find((p) => p.key === app().sku)?.name : app().brand };
    },
    async summary() {
      return { id: "summary", ok: true, scan: snapshot() };
    },
  };

  async function run(intent, ui) {
    if (NEEDS_SCAN.includes(intent.type)) {
      if (!snapshot()) return { reply: { id: "noScan", type: intent.type } };
      if (!["summary", "print"].includes(intent.type)) {
        if (document.body.dataset.view === "landing" && !intent.anywhere) return { reply: { id: "offer", scan: snapshot(), intent: { ...intent, anywhere: true } } };
        await openView("analysis");
      }
      return { reply: await onScan[intent.type](intent) };
    }
    if (intent.type === "skus") return { reply: { id: "skus", ok: !intent.missing, found: intent, scan: snapshot() } };
    if (intent.type === "go") return { reply: { id: "go", ok: true, to: intent.to, empty: intent.to === "analysis" && !snapshot() }, after: () => ui.go(intent.to) };
    if (intent.type === "language") {
      if (intent.to === "id") return { reply: { id: "noLanguage" } };
      const to = intent.to === "other" ? (ui.lang() === "zh" ? "en" : "zh") : intent.to;
      if (to !== ui.lang()) ui.setLang(to);
      return { reply: { id: "language", ok: true, to } };
    }
    if (intent.type === "retry") {
      const before = app()?.queued || 0;
      if (!before) return { reply: { id: "queue", pending: 0 } };
      const finished = once("shelfai:queue-change");
      $("retry").click();
      const { pending } = await finished;
      return { reply: pending < before ? { id: "uploaded", ok: true, count: before - pending, pending } : { id: "queue", pending, failed: true } };
    }
    return { reply: { id: intent.type } };
  }

  /** The dashboard's own Report button, once the chat is out of the way. */
  async function printReport(ui) {
    ui.close();
    await openView("analysis");
    setTimeout(() => $("report").click(), 260); // after the panel's closing transition
  }

  /* ---------- Saying ---------- */

  const percent = (value) => `${Math.round(value * 10) / 10}%`;
  const facingsEn = (n) => `${n} ${n === 1 ? "facing" : "facings"}`;
  const capturesEn = (n) => `${n} offline ${n === 1 ? "capture" : "captures"}`;
  const act = (type, more) => ({ type, ...more });
  const PLACE = {
    en: { how: "How it Works", stack: "Tech Stack", why: "Why ShelfAI", problem: "Problem", analysis: "Analytics", home: "Audits", scan: "Scanner", landing: "Overview", store: "Store Details", aisle: "the aisle picker" },
    zh: { how: "工作原理", stack: "技术栈", why: "为什么选择 ShelfAI", problem: "行业痛点", analysis: "分析页", home: "巡检仪表盘", scan: "扫描页", landing: "概览页", store: "门店设置", aisle: "通道选择" },
  };
  const only = (rows) => rows.slice(0, 4).map((row) => act("filter", { brand: row.name }));

  const SAY = {
    en: {
      noScan: (x) => ({ p: [x.type === "summary" ? "There is no scan to summarize yet." : "I can do that once a scan is open, and none is loaded yet.", "Take or upload one bay photo, then ask me again."], actions: ["scan", "home"] }),
      offer: (x) => ({ p: ["That works on an open scan, and this is the overview page.", `Your last scan is saved: **${x.scan.store}**, ${x.scan.aisle}. Open it and do this now?`], actions: [x.intent, "home"] }),
      chart: (x) => ({ done: x.already ? `Already showing the ${x.to === "pie" ? "Pie" : "Donut"} chart` : `Switched SOS chart to ${x.to === "pie" ? "Pie" : "Donut"}`, chips: [act("chart", { to: x.to === "pie" ? "donut" : "pie" }), act("summary")] }),
      filter: (x) => (x.name
        ? { done: `Filtered to ${x.name} · ${facingsEn(x.facings)}`, p: [x.sku ? "Only this product is boxed on the photo." : ""], chips: [act("filter", { all: true })] }
        : { done: `Showing all brands · ${facingsEn(x.facings)}`, chips: [act("summary")] }),
      pick: (x) => ({ p: [!x.rows.length ? "This scan has no products to filter." : x.missing ? `I can't find **${x.missing}** in this scan. These brands are in it:` : "I can isolate one brand at a time. Which one?"], actions: only(x.rows) }),
      threshold: (x) => ({
        done: x.already ? `Threshold is already ${x.to}%` : `Threshold set to ${x.to}%`,
        p: [x.limited ? "The slider runs from 5% to 95% in steps of 5." : "", x.already ? "" : x.facings ? `Now counting **${facingsEn(x.facings)}** (was ${x.was}). **${x.leader.name}** leads with ${percent(x.leader.share)}.` : "No products pass at this level. Try a lower one."],
        chips: x.already ? [] : x.facings ? [act("summary")] : [act("threshold", { to: 35 })],
      }),
      busy: () => ({ p: ["A photo is still being analyzed. Try again in a moment."] }),
      offline: (x) => ({ p: [`I couldn't reach the server to analyze the photo again, so the threshold is still **${x.threshold}%**.`] }),
      print: (x) => ({ p: [`Ready to print: **${x.scan.store}**, ${x.scan.aisle}, ${facingsEn(x.scan.facings)}.`, x.only ? `The **${x.only}** filter is on, so the photo shows only those boxes.` : ""], actions: [act("print", { now: true }), ...(x.only ? [act("filter", { all: true })] : [])] }),
      printing: () => ({ done: "Opened the print window" }),
      go: (x) => ({ done: `Opened ${PLACE.en[x.to]}`, p: [x.empty ? "No scan is loaded yet, so the page is empty until you add a photo." : ""], actions: x.empty ? ["scan"] : [] }),
      language: () => ({ done: "Switched to English", p: ["The overview page and this chat are now in English."] }),
      noLanguage: () => ({ p: ["I understand simple commands in Indonesian, but I can only answer in English or Chinese."] }),
      queue: (x) => ({ p: [!x.pending ? "Nothing is waiting. Every capture has been uploaded." : x.failed ? `I still can't upload ${x.pending === 1 ? "it" : "them"}. **${capturesEn(x.pending)}** ${x.pending === 1 ? "is" : "are"} safe in this browser, and I retry every 30 seconds.` : `**${capturesEn(x.pending)}** ${x.pending === 1 ? "is" : "are"} saved in this browser and waiting to upload.`], actions: x.pending ? [act("retry"), "home"] : [] }),
      uploaded: (x) => ({ done: `Uploaded ${x.count} ${x.count === 1 ? "capture" : "captures"}`, p: [x.pending ? `${x.pending} still waiting.` : "The results are under Recent store audits."], actions: ["home"] }),
      lowConfidence: (x) => ({
        p: x.scan.facings
          ? [`Average confidence is **${x.scan.confidence}%**, under 60%, so this scan needs review.`, "Check the boxes against the photo. A closer, straighter photo helps most, and a higher threshold keeps only the boxes I'm surer about."]
          : [`I found no products at the ${x.scan.threshold}% threshold.`, "Try a lower threshold, or retake the photo closer and straighter."],
      }),
      commands: (x) => ({ p: ["I can work the dashboard for you. Type a command, or pick one:"], list: x.scan ? [] : ["**only Kellogg's** filters the boxes", "**threshold 70** recounts the shelf", "**switch to pie** changes the chart"], after: x.scan ? "Try \"only Kellogg's\" or \"threshold 70\" too." : "They work as soon as a scan is open.", actions: x.scan ? [act("summary"), act("chart", { to: app().chart === "pie" ? "donut" : "pie" })] : ["scan"] }),
    },
    zh: {
      noScan: (x) => ({ p: [x.type === "summary" ? "还没有可以总结的扫描结果。" : "这个操作需要先打开一次扫描，目前还没有加载。", "先拍摄或上传一张货架照片，再告诉我。"], actions: ["scan", "home"] }),
      offer: (x) => ({ p: ["这个操作需要在打开的扫描上进行，而您现在在概览页。", `您最近的扫描已保存：**${x.scan.store}**，${x.scan.aisle}。现在打开并执行吗？`], actions: [x.intent, "home"] }),
      chart: (x) => ({ done: x.already ? `当前已是${x.to === "pie" ? "饼图" : "环形图"}` : `占有率图表已切换为${x.to === "pie" ? "饼图" : "环形图"}`, chips: [act("chart", { to: x.to === "pie" ? "donut" : "pie" }), act("summary")] }),
      filter: (x) => (x.name
        ? { done: `已筛选 ${x.name} · ${x.facings} 个排面`, p: [x.sku ? "照片上只保留这个商品的检测框。" : ""], chips: [act("filter", { all: true })] }
        : { done: `已显示所有品牌 · ${x.facings} 个排面`, chips: [act("summary")] }),
      pick: (x) => ({ p: [!x.rows.length ? "这次扫描没有可筛选的商品。" : x.missing ? `这次扫描里没有 **${x.missing}**。扫描中的品牌有：` : "一次只能筛选一个品牌，想看哪一个？"], actions: only(x.rows) }),
      threshold: (x) => ({
        done: x.already ? `阈值已经是 ${x.to}%` : `阈值已设为 ${x.to}%`,
        p: [x.limited ? "滑块范围是 5% 到 95%，每格 5%。" : "", x.already ? "" : x.facings ? `现在共计 **${x.facings} 个排面**（之前 ${x.was} 个）。**${x.leader.name}** 以 ${percent(x.leader.share)} 领先。` : "这个阈值下没有商品，可以调低一些。"],
        chips: x.already ? [] : x.facings ? [act("summary")] : [act("threshold", { to: 35 })],
      }),
      busy: () => ({ p: ["照片还在分析中，请稍后再试。"] }),
      offline: (x) => ({ p: [`连不上服务器，无法重新分析照片，阈值仍为 **${x.threshold}%**。`] }),
      print: (x) => ({ p: [`可以打印了：**${x.scan.store}**，${x.scan.aisle}，${x.scan.facings} 个排面。`, x.only ? `当前筛选了 **${x.only}**，照片上只会显示它的检测框。` : ""], actions: [act("print", { now: true }), ...(x.only ? [act("filter", { all: true })] : [])] }),
      printing: () => ({ done: "已打开打印窗口" }),
      go: (x) => ({ done: `已打开${PLACE.zh[x.to]}`, p: [x.empty ? "还没有加载扫描结果，添加照片后这里才会显示内容。" : ""], actions: x.empty ? ["scan"] : [] }),
      language: () => ({ done: "已切换为中文", p: ["概览页和聊天现在使用中文，仪表盘界面仍为英文。"] }),
      noLanguage: () => ({ p: ["我能听懂简单的印尼语指令，但只能用中文或英文回答。"] }),
      queue: (x) => ({ p: [!x.pending ? "没有等待上传的照片，全部已上传。" : x.failed ? `暂时还是无法上传。**${x.pending} 张离线照片**安全保存在这个浏览器里，每 30 秒会自动重试。` : `有 **${x.pending} 张离线照片**保存在这个浏览器里，等待上传。`], actions: x.pending ? [act("retry"), "home"] : [] }),
      uploaded: (x) => ({ done: `已上传 ${x.count} 张照片`, p: [x.pending ? `还有 ${x.pending} 张等待上传。` : "结果在仪表盘的 Recent store audits 中。"], actions: ["home"] }),
      lowConfidence: (x) => ({
        p: x.scan.facings
          ? [`平均置信度为 **${x.scan.confidence}%**，低于 60%，这次扫描需要复核。`, "请对照照片核对检测框。靠近一些、正对货架重拍最有效；调高阈值则只保留我更有把握的检测框。"]
          : [`在 ${x.scan.threshold}% 阈值下没有识别到商品。`, "可以调低阈值，或靠近一些、正对货架重拍。"],
      }),
      commands: (x) => ({ p: ["我可以帮您操作仪表盘。直接输入指令，或选择一个："], list: x.scan ? [] : ["**只看 Kellogg's**：筛选检测框", "**阈值 70**：重新计数", "**切换饼图**：更换图表"], after: x.scan ? "也可以试试“只看 Kellogg's”或“阈值 70”。" : "打开一次扫描后即可使用。", actions: x.scan ? [act("summary"), act("chart", { to: app().chart === "pie" ? "donut" : "pie" })] : ["scan"] }),
    },
  };

  /** `short`: for a button that shares its row. */
  function label(intent, lang, short = false) {
    const zh = lang === "zh";
    if (short && intent.type === "summary") return zh ? "重新总结" : "Summarize again";
    if (short && intent.type === "filter" && intent.all) return zh ? "重置筛选" : "Reset filter";
    if (short && intent.type === "chart") return zh ? `切换${intent.to === "pie" ? "饼图" : "环形图"}` : `Show ${intent.to === "pie" ? "Pie" : "Donut"}`;
    if (intent.type === "summary") return zh ? "总结当前扫描" : "Summarize current scan";
    if (intent.type === "chart") {
      const to = intent.to === "other" ? (app()?.chart === "pie" ? "donut" : "pie") : intent.to;
      return zh ? `切换为${to === "pie" ? "饼图" : "环形图"}` : `Switch to ${to === "pie" ? "Pie" : "Donut"} chart`;
    }
    if (intent.type === "threshold") {
      if (intent.by) return zh ? (intent.by > 0 ? "调高阈值" : "调低阈值") : intent.by > 0 ? "Raise threshold" : "Lower threshold";
      return zh ? `试试 ${intent.to}% 阈值` : `Try ${intent.to}% threshold`;
    }
    if (intent.type === "filter") {
      if (intent.all) return zh ? "显示所有品牌" : "Show all brands";
      const name = intent.sku ? snapshot()?.products.find((p) => p.key === intent.sku)?.name || "SKU" : intent.brand || intent.missing || "";
      return zh ? `只看 ${name}` : `Only ${name}`;
    }
    if (intent.type === "skus") {
      if (intent.brands) return zh ? `${intent.brands[0]} 的 SKU` : `${intent.brands[0]} SKUs`;
      return zh ? `查看全部 ${catalog.TOTAL} 种 SKU` : `List all ${catalog.TOTAL} SKUs`;
    }
    if (intent.type === "print") return zh ? "打印报告" : "Print report";
    if (intent.type === "retry") return zh ? "立即重试" : "Retry now";
    return intent.type;
  }

  function describe(reply, lang) {
    const base = { done: "", p: [], list: [], rows: [], after: "", chips: [], actions: [] };
    if (reply.id === "summary") return { ...base, summary: summary(reply.scan, lang) };
    const said = { ...base, ...SAY[lang][reply.id]?.(reply) };
    if (reply.id === "lowConfidence") {
      const to = betterThreshold(reply.scan);
      said.actions = [...(to ? [act("threshold", { to })] : []), "photo", ...(reply.scan.facings ? [act("summary")] : [])];
    }
    if (reply.id === "skus") Object.assign(said, skus(reply, lang));
    said.p = said.p.filter(Boolean);
    return said;
  }

  /** What the model knows about the products or brands someone asked for, and whether the open scan has them. */
  function skus({ found, scan }, lang) {
    const zh = lang === "zh";
    const groups = catalog.group(found);
    const listed = groups.flatMap((group) => group.skus);
    const seen = (scan?.products || []).filter((product) => listed.some((sku) => sku.key === product.key));
    const count = seen.reduce((sum, product) => sum + product.count, 0);
    const card = { groups, folded: Boolean(found.all), whole: !found.keys, unit: (n) => (zh ? `${n} 种 SKU` : `${n} ${n === 1 ? "SKU" : "SKUs"}`), shelf: (n) => (zh ? `货架上 ×${n}` : `×${n} on shelf`) };
    const p = [];
    if (found.missing) {
      p.push(zh ? `**${found.missing}** 不在模型目前能识别的 ${catalog.TOTAL} 种 SKU 里。它出现在货架上时，我会忽略它，或误认成相似的包装。` : `**${found.missing}** isn't one of the ${catalog.TOTAL} SKUs in the current YOLO11s model yet. On a shelf I would skip it, or mistake it for a similar box.`);
      if (found.keys) return { p: [...p, zh ? "名称相近的有：" : "These are the closest names I do know:"], skus: card };
      return { p: [...p, zh ? "我支持这些品牌：" : "These are the brands I do know:"], chips: Object.keys(BRANDS).map((brand) => act("skus", { brands: [brand] })) };
    }
    if (found.all) p.push(zh ? `YOLO11s 模型认识 **${catalog.TOTAL} 种麦片 SKU**，来自 ${groups.length} 个品牌。点击品牌展开：` : `The YOLO11s model knows **${catalog.TOTAL} cereal SKUs** from ${groups.length} brands. Open a brand to see them:`);
    else if (found.brands) {
      const names = groups.map((group) => `**${group.brand}**`);
      p.push(zh ? `支持，我认识 ${listed.length} 种 ${names.join("、")} SKU。` : `Yes, I know ${listed.length} ${names.join(" and ")} ${listed.length === 1 ? "SKU" : "SKUs"}.`);
    } else p.push(zh ? (listed.length === 1 ? `认识，**${listed[0].name}** 是我学过的商品。` : `认识，有 ${listed.length} 种相符的 SKU。`) : listed.length === 1 ? `Yes, I can detect **${listed[0].name}**.` : `Yes, ${listed.length} SKUs match.`);
    if (scan && !found.all) p.push(count ? (zh ? `当前扫描中有 **${count} 个排面**。` : `The scan you have open has **${facingsEn(count)}**.`) : zh ? "当前打开的扫描里没有。" : "None in the scan you have open.");
    return { p, skus: card, actions: found.keys && seen.length ? seen.slice(0, 3).map((product) => act("filter", { sku: product.key })) : [] };
  }

  /** The summary card's words, and the same as plain text for the clipboard. */
  function summary(scan, lang) {
    const zh = lang === "zh";
    const words = zh
      ? { title: "扫描总结", facings: "总排面", threshold: "阈值", confidence: "平均置信度", pass: "通过", review: "需要复核（低于 60%）", none: "没有识别到商品", copy: "复制总结", copied: "已复制", failed: "无法复制", unit: (n) => `${n} 个排面`, old: "这是较早的结果。再总结一次，即可在这里筛选。", hint: "点击品牌可筛选检测框" }
      : { title: "Scan summary", facings: "Total facings", threshold: "Threshold", confidence: "Avg confidence", pass: "Pass", review: "Needs review (< 60%)", none: "No products found", copy: "Copy summary", copied: "Copied", failed: "Could not copy", unit: facingsEn, old: "These numbers are from an earlier result. Summarize again to filter from here.", hint: "Tap a brand to isolate its boxes" };
    const status = !scan.facings ? words.none : scan.flagged ? words.review : words.pass;
    const tip = !scan.flagged ? "" : scan.facings
      ? (zh ? "建议：靠近一些、正对货架重拍，并对照照片核对检测框。" : "Tip: retake the photo closer and straighter, and check the boxes against it.")
      : (zh ? "建议：调低阈值，或靠近一些重拍。" : "Tip: lower the threshold, or retake the photo closer.");
    const confidence = scan.facings ? `${scan.confidence}%` : "-";
    const colon = zh ? "：" : ": ";
    const when = new Date(scan.id).toLocaleString(zh ? "zh-CN" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    const text = [
      `ShelfAI ${zh ? words.title : "scan summary"}`, `${scan.store}, ${scan.aisle}`, when, "",
      `${words.facings}${colon}${scan.facings}`, `${words.threshold}${colon}${scan.threshold}%`,
      ...scan.rows.map((row) => `${row.name}${colon}${words.unit(row.facings)} (${row.share}%)`),
      `${words.confidence}${colon}${confidence}`, `${zh ? "状态" : "Status"}${colon}${status}`, ...(tip ? [tip] : []),
    ].join("\n");
    return { ...words, scan, status, tip, confidenceValue: confidence, text };
  }

  const api = { parse, run, describe, label, snapshot, printReport };
  if (typeof module !== "undefined") module.exports = api;
  else window.ShelfAICopilot = api;
})();

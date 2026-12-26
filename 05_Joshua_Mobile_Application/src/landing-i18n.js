"use strict";
// Landing page translations (EN + Simplified Chinese). Dashboard views stay in English.
// Elements inside #landing opt in with data-i18n (text), data-i18n-aria (aria-label) and data-i18n-alt (alt).

(function () {
  const STORAGE_KEY = "shelfai.lang";

  const DICT = {
    en: {
      "nav.homeAria": "ShelfAI overview",
      "nav.sectionsAria": "Page sections",
      "nav.problem": "Problem",
      "nav.how": "How it Works",
      "nav.why": "Why ShelfAI",
      "nav.stack": "Tech Stack",
      "nav.langAria": "Language",
      "nav.menuOpen": "Open menu",
      "nav.menuClose": "Close menu",

      "cta.openDashboard": "Open Dashboard",
      "cta.startScanning": "Start Scanning",
      "cta.scanShort": "Scan",
      "cta.tryCamera": "Try Live Camera",

      "hero.badge": "Smart Retail Shelf Intelligence",
      "hero.title": "Audit cereal shelves in seconds.",
      "hero.titleA": "Audit cereal shelves",
      "hero.titleB": "in seconds.",
      "hero.subtitle": "Turn a single front-on aisle photo into verified product facings, brand Share of Shelf, and confidence-scored retail audits.",

      "demo.aria": "Interactive detection demo",
      "demo.aisle": "Aisle 4: Breakfast Cereals",
      "demo.scanCta": "Scan a Shelf",
      "demo.filterAria": "Filter boxes by brand",
      "demo.all": "All",
      "demo.modeAria": "Overlay mode",
      "demo.boxes": "Boxes",
      "demo.scores": "Scores",
      "demo.boxesAria": "Detected products",
      "demo.hint": "Tap a box to inspect SKU and confidence",
      "demo.readout": "{brand} {product}, {score} confidence",
      "demo.boxAria": "{brand} {product}, {score}",
      "demo.source": "Illustrative shelf. Share of Shelf is calculated from the boxes shown.",
      "demo.capturedTitle": "Shelf photo captured",
      "demo.capturedSub": "Demo Store, Aisle 4",

      "tele.title": "Live Shelf Analysis",
      "tele.facings": "Instant facing count",
      "tele.sos": "Auto Share of Shelf",
      "tele.sosVal": "{n} brands",
      "tele.check": "Confidence check",
      "tele.checkVal": "Avg {n}%",

      "sos.title": "Share of Shelf",
      "sos.total": "Total facings",
      "sos.brandFacings": "{brand} facings",
      "sos.share": "{n}% Share of Shelf",
      "sos.review": "Needs review",
      "sos.high": "High confidence",
      "sos.avg": "Avg confidence {n}%",

      "problem.pill": "The Problem",
      "problem.quote": "Manual shelf audits are slow, inconsistent, and invisible by the time spreadsheets reach headquarters.",
      "problem.p1t": "Miscounted facings",
      "problem.p1d": "Counting boxes by hand drifts between auditors, so the same bay returns different numbers.",
      "problem.p2t": "Unverified Share of Shelf",
      "problem.p2d": "SOS lands in spreadsheets with no photo or box-level evidence behind it.",
      "problem.p3t": "Lost field photos",
      "problem.p3d": "Weak signal in store aisles drops uploads before the photo ever reaches a report.",

      "how.eyebrow": "How it works",
      "how.titleA": "From one photo to a verified audit.",
      "how.titleB": "Four steps from aisle to report.",
      "how.tabsAria": "How ShelfAI works",
      "how.s1t": "Set store and cereal aisle",
      "how.s1d": "Choose the region, store code and aisle: Aisle 4 cereals, the endcap promo or oats. Press Ctrl+K to switch stores.",
      "how.s2t": "Capture or upload a bay photo",
      "how.s2d": "Shoot with the rear camera (1920 px ideal, flash and zoom) or drop a JPEG or PNG up to 10 MB. Offline captures queue in localStorage.",
      "how.s3t": "Detect SKUs with YOLO11s",
      "how.s3d": "FastAPI /analyze runs the 43-class cereal detector and returns pixel and normalized boxes plus SKU counts. Tune the threshold from 5% to 95%.",
      "how.s4t": "Review Share of Shelf and print",
      "how.s4d": "Filter boxes by brand, check facing-weighted confidence (under 60% is flagged Needs review), compare SOS with the last audit and print a report.",
      "how.bot1": "Ready to audit",
      "how.bot2": "Capturing bay...",
      "how.bot3": "Scanning SKUs...",
      "how.bot4": "Share of Shelf ready!",
      "how.botAria": "ShelfAI robot: tap for a tip",
      "how.botTip1": "43 cereal SKUs trained!",
      "how.botTip2": "YOLO11s at your service!",
      "how.botTip3": "Try clicking any step above!",
      "how.botTip4": "Offline? Your photos wait in the queue.",
      "how.botTip5": "Under 60% confidence? I flag it for review.",

      "mock.storeTitle": "Store details",
      "mock.storeName": "Store name",
      "mock.storeNameVal": "Demo Store",
      "mock.storeCode": "Store code",
      "mock.region": "Region",
      "mock.regionVal": "Central region",
      "mock.aisle": "Aisle",
      "mock.aisle2": "Aisle 4 Endcap Promo",
      "mock.aisle3": "Aisle 5: Cereals & Oats",
      "mock.switchStore": "Switch store",
      "mock.gallery": "Gallery",
      "mock.flash": "Flash",
      "mock.zoom": "Zoom",
      "mock.shutterAria": "Shutter",
      "mock.queue": "1 capture waiting to upload",
      "mock.retry": "Retry now",
      "mock.fileRule": "JPEG or PNG up to 10 MB",
      "mock.response": "Response, one detection",
      "mock.thresholdRange": "Threshold 5% to 95%",
      "mock.facings": "facings",
      "mock.reviewNote": "Avg confidence 56% is under 60%",
      "mock.report": "Report",
      "mock.chartAria": "Share of Shelf at 35% threshold: Kellogg's 66.7%, Nestlé 33.3%",

      "why.title": "Built for real retail aisles.",
      "why.lead": "Every number on the report traces back to a box on the photo.",
      "why.p1t": "Consistent SOS math",
      "why.p1d": "One formula for every audit: brand facings ÷ total facings × 100, across Nestlé, Kellogg's and Post.",
      "why.p2t": "Offline-resilient capture",
      "why.p2d": "Failed uploads wait in shelfai.queue and retry on reconnect or every 30 seconds.",
      "why.p3t": "Human in the loop",
      "why.p3d": "Move the confidence slider (35, 50 or 75% presets), inspect every box, and see audits under 60% flagged for review.",
      "why.p4t": "Honest benchmarks",
      "why.p4d": "The YOLO11s model is experimental. On 25 validation images: 0.81 SKU F1, 0.82 localization recall, 5.6 pp brand SOS error.",
      "why.m1": "Count facings from one photo",
      "why.m2": "Share of Shelf without spreadsheets",
      "why.m3": "Same SOS math in every store",
      "why.m4": "Keep scanning when the signal drops",
      "why.m5": "Low confidence gets flagged",
      "why.m6": "Report ready before you leave the aisle",

      "stack.titleA": "Built with a lean, transparent stack.",
      "stack.titleB": "Eight tools, each with one job.",
      "stack.fastapi": "REST API (/health, /classes, /detect, /analyze) and static file serving",
      "stack.python": "Inference pipeline and strict payload validation",
      "stack.yolo": "43-class cereal SKU detection at imgsz 800",
      "stack.jsName": "Vanilla JavaScript",
      "stack.js": "Zero-framework SPA router and audit state",
      "stack.html": "Responsive UI, SVG box overlays and print reports",
      "stack.motion": "View transitions and scroll-linked animation",
      "stack.esbuild": "Bundles motion.bundle.js as a fast IIFE",
      "stack.webrtc": "Live rear camera capture and the offline upload queue",

      "final.title": "Audit your next cereal aisle in seconds.",
      "final.sub": "Open the dashboard on a phone or laptop. The FastAPI server does the rest.",

      "footer.desc": "An academic and portfolio project: a breakfast cereal shelf audit system that turns aisle photos into facings and Share of Shelf.",
      "footer.product": "Product",
      "footer.audits": "Audits Dashboard",
      "footer.scanner": "Camera Scanner",
      "footer.analytics": "Analytics View",
      "footer.page": "On this page",
      "footer.brands": "Supported brands",
      "footer.other": "Other cereals",
      "footer.system": "Breakfast Cereal Shelf Audit System",
      "footer.status": "Model status: experimental, not approved for production use.",
    },

    zh: {
      "nav.homeAria": "ShelfAI 概览",
      "nav.sectionsAria": "页面导航",
      "nav.problem": "痛点",
      "nav.how": "工作原理",
      "nav.why": "为何选择 ShelfAI",
      "nav.stack": "技术栈",
      "nav.langAria": "语言",
      "nav.menuOpen": "打开菜单",
      "nav.menuClose": "关闭菜单",

      "cta.openDashboard": "打开仪表盘",
      "cta.startScanning": "开始扫描",
      "cta.scanShort": "扫描",
      "cta.tryCamera": "试用实时相机",

      "hero.badge": "AI 智能零售货架巡检",
      "hero.title": "麦片货架智能巡检，数秒完成。",
      "hero.titleA": "麦片货架智能巡检，",
      "hero.titleB": "数秒完成。",
      "hero.subtitle": "一张正面拍摄的货架照片，即可生成经过核验的商品排面数、品牌货架占有率，以及带置信度评分的零售巡检报告。",

      "demo.aria": "交互式检测演示",
      "demo.aisle": "4 号通道：早餐麦片",
      "demo.scanCta": "扫描货架",
      "demo.filterAria": "按品牌筛选检测框",
      "demo.all": "全部",
      "demo.modeAria": "叠加显示模式",
      "demo.boxes": "检测框",
      "demo.scores": "分数",
      "demo.boxesAria": "检测到的商品",
      "demo.hint": "点击检测框，查看 SKU 与置信度",
      "demo.readout": "{brand} {product}，置信度 {score}",
      "demo.boxAria": "{brand} {product}，{score}",
      "demo.source": "示意货架：货架占有率根据图中的检测框计算。",
      "demo.capturedTitle": "货架照片已拍摄",
      "demo.capturedSub": "演示门店，4 号通道",

      "tele.title": "实时货架分析",
      "tele.facings": "即时排面计数",
      "tele.sos": "自动计算货架占有率",
      "tele.sosVal": "{n} 个品牌",
      "tele.check": "置信度检查",
      "tele.checkVal": "平均 {n}%",

      "sos.title": "货架占有率",
      "sos.total": "总排面数",
      "sos.brandFacings": "{brand} 排面数",
      "sos.share": "货架占有率 {n}%",
      "sos.review": "需要复核",
      "sos.high": "高置信度",
      "sos.avg": "平均置信度 {n}%",

      "problem.pill": "行业痛点",
      "problem.quote": "人工货架巡检速度慢、标准不一，等表格送到总部时，问题早已无从追查。",
      "problem.p1t": "排面计数出错",
      "problem.p1d": "人工数盒子因人而异，同一个货架会得出不同的数字。",
      "problem.p2t": "货架占有率无从核实",
      "problem.p2d": "占有率数据被填进表格，却没有照片或逐框证据支撑。",
      "problem.p3t": "现场照片丢失",
      "problem.p3d": "店内通道信号弱，照片还没进入报告就上传失败了。",

      "how.eyebrow": "工作原理",
      "how.titleA": "从一张照片到一份可核验的巡检。",
      "how.titleB": "从货架到报告，只需四步。",
      "how.tabsAria": "ShelfAI 工作流程",
      "how.s1t": "设置门店与麦片通道",
      "how.s1d": "选择区域、门店编号和通道：4 号麦片通道、端架促销或燕麦区。按 Ctrl+K 快速切换门店。",
      "how.s2t": "拍摄或上传货架照片",
      "how.s2d": "使用后置摄像头拍摄（理想宽度 1920 px，支持闪光灯与变焦），或拖入 10 MB 以内的 JPEG 或 PNG。离线拍摄会自动进入 localStorage 队列。",
      "how.s3t": "YOLO11s 识别 SKU",
      "how.s3d": "FastAPI 的 /analyze 接口运行 43 类麦片检测模型，返回像素坐标与归一化检测框以及 SKU 计数。阈值可在 5% 到 95% 之间调节。",
      "how.s4t": "复核货架占有率并打印",
      "how.s4d": "按品牌筛选检测框，查看按排面加权的置信度（低于 60% 会标记为需要复核），与上次巡检对比占有率，并打印报告。",
      "how.bot1": "准备就绪",
      "how.bot2": "正在拍摄货架...",
      "how.bot3": "正在识别商品...",
      "how.bot4": "货架占比已生成！",
      "how.botAria": "ShelfAI 机器人：点击查看小提示",
      "how.botTip1": "已训练 43 种麦片 SKU！",
      "how.botTip2": "YOLO11s 为您服务！",
      "how.botTip3": "点点上面的步骤试试！",
      "how.botTip4": "没有网络？照片会先排队。",
      "how.botTip5": "置信度低于 60%？我会标记复核。",

      "mock.storeTitle": "门店信息",
      "mock.storeName": "门店名称",
      "mock.storeNameVal": "演示门店",
      "mock.storeCode": "门店编号",
      "mock.region": "区域",
      "mock.regionVal": "中部区域",
      "mock.aisle": "通道",
      "mock.aisle2": "4 号通道端架促销",
      "mock.aisle3": "5 号通道：麦片与燕麦",
      "mock.switchStore": "切换门店",
      "mock.gallery": "相册",
      "mock.flash": "闪光灯",
      "mock.zoom": "变焦",
      "mock.shutterAria": "快门",
      "mock.queue": "1 张照片等待上传",
      "mock.retry": "立即重试",
      "mock.fileRule": "JPEG 或 PNG，最大 10 MB",
      "mock.response": "响应示例（单个检测）",
      "mock.thresholdRange": "阈值 5% 至 95%",
      "mock.facings": "个排面",
      "mock.reviewNote": "平均置信度 56%，低于 60%",
      "mock.report": "报告",
      "mock.chartAria": "阈值 35% 时的货架占有率：Kellogg's 66.7%，Nestlé 33.3%",

      "why.title": "专为真实零售货架打造。",
      "why.lead": "报告中的每个数字，都能追溯到照片上的检测框。",
      "why.p1t": "统一的占有率算法",
      "why.p1d": "所有巡检使用同一公式：品牌排面数 ÷ 总排面数 × 100，覆盖 Nestlé、Kellogg's 与 Post。",
      "why.p2t": "离线也能拍摄",
      "why.p2d": "上传失败的照片会存入 shelfai.queue，在恢复联网时或每 30 秒自动重试。",
      "why.p3t": "人工复核环节",
      "why.p3d": "拖动置信度滑块（35%、50%、75% 预设），逐框检查，平均置信度低于 60% 的巡检会被标记为需要复核。",
      "why.p4t": "如实公开的基准",
      "why.p4d": "YOLO11s 模型仍处于实验阶段。在 25 张验证图片上：SKU F1 为 0.81，定位召回率 0.82，品牌占有率误差 5.6 个百分点。",
      "why.m1": "一张照片数出排面",
      "why.m2": "不填表格也能算占有率",
      "why.m3": "每家门店同一套算法",
      "why.m4": "信号断了照样能拍",
      "why.m5": "低置信度巡检自动标记",
      "why.m6": "不出通道就能看报告",

      "stack.titleA": "精简、透明的技术栈。",
      "stack.titleB": "八个工具，各司其职。",
      "stack.fastapi": "REST API（/health、/classes、/detect、/analyze）与静态文件服务",
      "stack.python": "推理流程与严格的请求数据校验",
      "stack.yolo": "43 类麦片 SKU 检测，输入尺寸 800",
      "stack.jsName": "原生 JavaScript",
      "stack.js": "无框架单页路由与巡检状态管理",
      "stack.html": "响应式界面、SVG 检测框叠加与打印报告",
      "stack.motion": "视图切换与滚动联动动画",
      "stack.esbuild": "将 motion.bundle.js 快速打包为 IIFE",
      "stack.webrtc": "后置摄像头实时拍摄与离线上传队列",

      "final.title": "数秒完成下一条麦片通道的巡检。",
      "final.sub": "在手机或电脑上打开仪表盘，其余交给 FastAPI 服务器。",

      "footer.desc": "学术与作品集项目：一套早餐麦片货架巡检系统，把通道照片转化为排面数与货架占有率。",
      "footer.product": "产品",
      "footer.audits": "巡检仪表盘",
      "footer.scanner": "相机扫描",
      "footer.analytics": "分析视图",
      "footer.page": "本页内容",
      "footer.brands": "支持的品牌",
      "footer.other": "其他麦片",
      "footer.system": "早餐麦片货架巡检系统",
      "footer.status": "模型状态：实验阶段，尚未批准用于生产环境。",
    },
  };

  function readLang() {
    try { return localStorage.getItem(STORAGE_KEY) === "zh" ? "zh" : "en"; } catch { return "en"; }
  }

  let lang = readLang();

  /** Translate a key, filling {placeholders} from vars. Falls back to English, then to the key. */
  function t(key, vars) {
    const text = DICT[lang][key] ?? DICT.en[key] ?? key;
    return vars ? text.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : "")) : text;
  }

  function apply() {
    const root = document.getElementById("landing");
    if (!root) return;
    root.lang = lang === "zh" ? "zh-Hans" : "en";
    root.dataset.lang = lang;
    for (const node of root.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
    for (const node of root.querySelectorAll("[data-i18n-aria]")) node.setAttribute("aria-label", t(node.dataset.i18nAria));
    for (const node of root.querySelectorAll("[data-i18n-alt]")) node.setAttribute("alt", t(node.dataset.i18nAlt));
    for (const button of root.querySelectorAll("[data-lang]")) button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
  }

  function setLang(next) {
    lang = next === "zh" ? "zh" : "en";
    try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* storage unavailable: keep the choice for this visit */ }
    apply();
    document.dispatchEvent(new CustomEvent("shelfai:lang", { detail: { lang } }));
  }

  window.ShelfAILandingI18n = { t, apply, setLang, get lang() { return lang; }, DICT, STORAGE_KEY };

  if (typeof document !== "undefined" && document.getElementById("landing")) {
    for (const button of document.querySelectorAll("#landing [data-lang]")) button.addEventListener("click", () => setLang(button.dataset.lang));
    apply();
  }
})();

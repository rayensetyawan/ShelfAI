/* What the ShelfAI assistant knows, and how it matches a question to an answer.
 *
 * Pure data and functions: no DOM, no network, no API key. chatbot.js draws the chat and calls:
 *    find(question)            -> { id, extra } the best topic, or id "fallback"
 *    reply(id, lang, extra)    -> { p, list, rows, actions, chips } the answer in "en" or "zh"
 * To teach it something new, add one entry to TOPICS. `ask` lists the words that lead to it as "term:weight";
 * English terms also match small typos, Chinese terms match anywhere in the question.
 * The dashboard is in English, so Chinese answers name its buttons in English.
 */
(() => {
  "use strict";

  /* The model's 43 classes, from 02_Ryan_Backend/models/sku_catalog.json. */
  const BRANDS = {
    "Nestlé": ["Milo", "Honey Stars", "Koko Krunch", "Golden Grahams", "Fitness Original", "Cheerios 4 Whole Grains", "Cookie Crisp", "Koko Krunch Strawberry", "Trix", "Gold Honey Flakes", "Gold Corn Flakes", "Koko Krunch Duo", "Corn Flakes", "Nestum Grains and More", "Chocapic", "Nesquik Cereal"],
    "Kellogg's": ["Froot Loops", "Corn Flakes Original", "Coco Pops", "Frosties", "Special K Original", "Rice Krispies", "Coco Chex", "Unicorn Froot Loops", "Corn Flakes Honey Crunch", "Corn Flakes Strawberry", "Special K Red Berries", "Coco Loops", "Crunchy Nut", "Raisin Bran"],
    "Post": ["Fruity Pebbles", "Cocoa Pebbles", "Honey Bunches of Oats with Almonds", "Oreo O's", "Honey Bunches of Oats Honey Roasted"],
    "Quaker": ["Instant Oatmeal", "Rolled Oats", "Quick Cook Oats"],
    "General Mills": ["Cheerios 100% Whole Grain Oats", "Honey Nut Cheerios", "Cinnamon Toast Crunch"],
    "Nature Valley": ["Crunchy Oats n Honey"],
    "Lotus's": ["Corn Flakes"],
  };
  const SKU_TOTAL = Object.values(BRANDS).reduce((sum, list) => sum + list.length, 0);

  const pct = (value) => `${Math.round(value * 10) / 10}%`;

  /* Each topic: ask (terms), en and zh (the answer, or a function of `extra`), actions (buttons under it), chips. */
  const TOPICS = {
    welcome: {
      en: { p: ["Hi, I'm the ShelfAI robot. Ask me about scanning a cereal shelf, reading your results, or how the detection works."] },
      zh: { p: ["您好，我是 ShelfAI 机器人。扫描麦片货架、看懂结果、了解识别原理，都可以问我。"] },
    },
    greet: {
      ask: "hi:3 hello:3 hey:3 halo:3 hai:3 hola:3 yo:3 greetings:3 good_morning:4 good_afternoon:4 good_evening:4 how_are_you:4 你好:3 您好:3 嗨:3 哈喽:3 早上好:3 下午好:3 晚上好:3",
      en: { p: ["Hello! Antenna up and ready to audit. What would you like to know?"] },
      zh: { p: ["您好！天线已就位，随时可以巡检。想了解什么？"] },
      chips: ["sos", "photo", "tech"],
    },
    thanks: {
      ask: "thanks:4 thank:4 thx:4 ty:3 cheers:3 awesome:3 great:2.5 cool:2.5 nice:2.5 terima_kasih:4 makasih:4 谢谢:4 多谢:4 感谢:4 太棒了:3 真棒:3",
      en: { p: ["You're welcome! I'll be down here in the corner if another shelf puzzles you."] },
      zh: { p: ["不客气！我就在右下角，再遇到难懂的货架随时找我。"] },
    },
    bye: {
      ask: "bye:4 goodbye:4 see_you:4 再见:4 拜拜:4",
      en: { p: ["See you in the cereal aisle!"] },
      zh: { p: ["麦片通道见！"] },
    },
    who: {
      ask: "who_are_you:6 your_name:5 are_you_a_robot:6 are_you_human:6 are_you_ai:6 are_you_real:6 chatgpt:5 robot:3 chatbot:3 你是谁:6 你叫什么:6 机器人:3 你是真人:6",
      en: { p: ["I'm the ShelfAI robot, the same one standing beside **How it Works**.", "My answers are written into this page, so I work without a connection. I only know ShelfAI, and I don't make things up."] },
      zh: { p: ["我是 ShelfAI 机器人，就是站在**工作原理**旁边的那一位。", "我的回答都写在页面里，断网也能用。我只懂 ShelfAI，也不会编造答案。"] },
      actions: ["how"],
    },
    help: {
      ask: "help:3.5 what_can_you_do:6 what_can_i_ask:6 what_do_you_know:6 options:3 menu:3 topics:3 帮助:3.5 帮忙:3 你能做什么:6 你会什么:6 可以问什么:6 能问什么:6",
      en: { p: ["I can explain Share of Shelf, review flags, photo tips, the threshold, offline uploads, reports, and the model. I can also read out the scan you have open."] },
      zh: { p: ["我可以讲解货架占有率、复核标记、拍摄技巧、阈值、离线上传、报告和模型，也能读出您当前打开的扫描结果。"] },
      chips: ["sos", "review", "photo", "results"],
    },

    results: {
      ask: "my_result:6 my_scan:6 my_audit:6 my_score:5 my_sos:7 my_share_of_shelf:10 my_photo:4 current_scan:7 current_audit:7 current_result:7 latest_scan:7 last_scan:6 this_scan:6 this_audit:6 latest_result:7 latest_audit:7 summary:4 summarize:4 how_many_facings:6 which_brand:5 top_brand:6 leading_brand:6 leader:4 winning:4 result:3 当前扫描:7 当前结果:7 当前巡检:7 我的结果:7 我的扫描:7 我的巡检:7 最新扫描:7 最近一次:5 扫描结果:6 结果:3.5 有多少排面:6 多少个排面:6 哪个品牌:5 领先:4 总结:4",
      en: (x) => !x ? {
        p: ["There is no scan loaded yet. Take or upload one bay photo, then ask me again and I'll read out the facings and brand shares."],
      } : !x.facings ? {
        p: [`The audit you have open (**${x.store}**, ${x.aisle}) has no products at the ${x.threshold}% threshold.`, "Try a lower threshold such as 35%, or take a closer, straighter photo."],
      } : {
        p: [`Audit open: **${x.store}**, ${x.aisle}.`, `I count **${x.facings} ${x.facings === 1 ? "facing" : "facings"}** across ${x.skus} ${x.skus === 1 ? "SKU" : "SKUs"} at the ${x.threshold}% threshold. **${x.rows[0].name}** leads with ${pct(x.rows[0].share)}.`],
        rows: x.rows,
        after: x.flagged ? `Average confidence is **${x.confidence}%**, under 60%, so please check the boxes before you use these numbers.` : `Average confidence is **${x.confidence}%**, so this audit is not flagged.`,
      },
      zh: (x) => !x ? {
        p: ["还没有加载扫描结果。先拍摄或上传一张货架照片，再来问我，我会读出排面数和各品牌占比。"],
      } : !x.facings ? {
        p: [`当前打开的巡检（**${x.store}**，${x.aisle}）在 ${x.threshold}% 阈值下没有识别到商品。`, "可以把阈值降到 35%，或者靠近一些、正对货架重新拍摄。"],
      } : {
        p: [`当前巡检：**${x.store}**，${x.aisle}。`, `在 ${x.threshold}% 阈值下共有 **${x.facings} 个排面**、${x.skus} 种 SKU。**${x.rows[0].name}** 以 ${pct(x.rows[0].share)} 领先。`],
        rows: x.rows,
        after: x.flagged ? `平均置信度为 **${x.confidence}%**，低于 60%，使用这些数字前请先核对检测框。` : `平均置信度为 **${x.confidence}%**，这次巡检没有被标记。`,
      },
      actions: (x) => (x ? ["analysis"] : ["scan", "home"]),
    },

    sos: {
      ask: "share_of_shelf:6 sos:5 share:2.5 percentage:3 percent:3 calculate:2.5 calculation:2.5 formula:4 facing:3 what_is_a_facing:6 货架占有率:6 货架占比:6 占有率:5 占比:4 排面:3 怎么算:3 如何计算:3 公式:4",
      en: { p: ["Share of Shelf (SOS) is how much of the shelf a brand fills. I count every product front in the photo, called a **facing**, then:", "**brand facings ÷ total facings × 100**", "With 4 Kellogg's and 2 Nestlé facings, Kellogg's holds 66.7% and Nestlé 33.3%. Only products I recognise above the threshold are counted."] },
      zh: { p: ["货架占有率（SOS）表示一个品牌占了多少货架。我会数出照片里每个朝外的商品，也就是**排面**，然后计算：", "**品牌排面数 ÷ 总排面数 × 100**", "例如 4 个 Kellogg's 排面加 2 个 Nestlé 排面，占比就是 66.7% 和 33.3%。只有置信度高于阈值、且我认识的商品才会计入。"] },
      actions: ["how", "analysis"],
    },
    review: {
      ask: "needs_review:7 need_review:7 review:3.5 flag:3.5 low_confidence:6 60:3 warning:3 confidence:2.5 average_confidence:5 weighted:4 why_flagged:5 需要复核:7 复核:4 标记:3 低置信度:6 置信度:2.6 警告:3 加权:4",
      en: (x) => ({
        p: ["I flag an audit when its average confidence is **under 60%**, or when I find no products at all.", "The average is weighted by facings: a SKU with 6 facings counts six times, a SKU with 1 counts once.", "On the analysis page you'll see a **Low confidence** badge, and the dashboard counts today's flagged audits under **Needs review**. Check the boxes on the photo, or retake it closer and straighter."],
        after: x && x.facings ? `The audit you have open averages **${x.confidence}%**, so it is ${x.flagged ? "flagged" : "not flagged"}.` : "",
      }),
      zh: (x) => ({
        p: ["平均置信度**低于 60%**，或者完全没有识别到商品时，我会标记这次巡检。", "平均值按排面加权：有 6 个排面的 SKU 计六次，只有 1 个的计一次。", "分析页会显示 **Low confidence** 标签，仪表盘的 **Needs review** 会统计当天被标记的巡检。请核对照片上的检测框，或靠近一些、正对货架重拍。"],
        after: x && x.facings ? `当前打开的巡检平均置信度为 **${x.confidence}%**，${x.flagged ? "已被标记" : "没有被标记"}。` : "",
      }),
      actions: ["analysis", "home"],
    },
    photo: {
      ask: "photo:3 picture:3 image:2.5 tip:3.5 clear:2.5 blurry:4 blur:4 capture:3 take:1.5 shoot:3 angle:4 lighting:4 light:2.5 dark:2.5 better:2 best:1.5 scan:2 zoom:3 flash:3.5 glare:4 拍摄:3.5 拍照:4 照片:3 技巧:3.5 清晰:3.5 模糊:4 角度:4 光线:4 闪光灯:3.5 变焦:3.5 怎么拍:5 扫描:2",
      en: { p: ["For a photo I can read well:"], list: ["Stand front-on to the bay and hold the camera level.", "Fit the whole bay in the frame, then move close enough to read the boxes.", "Hold still, because blur hides the print I recognise a box by.", "Turn on Flash in a dim aisle and step aside if it glares.", "Uploading instead? Use a JPEG or PNG up to 10 MB."] },
      zh: { p: ["想让我看得清楚，可以这样拍："], list: ["正对货架站立，相机保持水平。", "先把整个货架放进画面，再尽量靠近，让包装清晰可读。", "拿稳手机，画面模糊时我认不出包装。", "光线暗时打开 Flash，反光时换个位置。", "也可以上传 10 MB 以内的 JPEG 或 PNG。"] },
      actions: ["scan"],
    },
    upload: {
      ask: "upload:3.5 file:3 jpeg:4 jpg:4 png:4 heic:4 format:4 size:3 10_mb:4 10mb:4 gallery:3.5 drag:3 drop:3 上传:3.5 文件:3 格式:4 大小:3 相册:3.5",
      en: { p: ["Use **Upload Photo** on the dashboard, drop a file onto the scan card, or tap **Gallery** in the scanner.", "JPEG and PNG work, up to 10 MB."] },
      zh: { p: ["在仪表盘点击 **Upload Photo**，把文件拖到扫描卡片上，或在扫描页点击 **Gallery**。", "支持 10 MB 以内的 JPEG 和 PNG。"] },
      actions: ["home", "scan"],
    },
    camera: {
      ask: "camera:3.5 camera_not_working:8 camera_doesnt_work:8 permission:4 black_screen:6 preview:3 https:4 rear:3 1920:3 live:2 相机:3.5 摄像头:3.5 权限:4 黑屏:5 打不开:4 预览:3",
      en: { p: ["The scanner opens the rear camera and asks for 1920 px video, with 2x zoom, and flash where the phone supports it.", "If the preview stays empty, allow camera access in your browser. Live preview also needs HTTPS or localhost. Without it, the round shutter button or **Gallery** still lets you add a photo."] },
      zh: { p: ["扫描页会打开后置摄像头，请求 1920 px 的画面，支持 2 倍变焦；手机支持时还可以开闪光灯。", "如果没有画面，请在浏览器里允许使用相机。实时预览还需要 HTTPS 或 localhost；没有的话，圆形快门按钮或 **Gallery** 仍然可以添加照片。"] },
      actions: ["scan"],
    },
    offline: {
      ask: "offline:5 no_internet:5 no_signal:5 internet:3 signal:3.5 wifi:4 connection:3 queue:4.5 retry:4 waiting_to_upload:6 sync:3 lost:2.5 localstorage:4 离线:5 断网:5 没网:5 没有网络:5 网络:3 信号:3.5 队列:4.5 重试:4 排队:4",
      en: { p: ["If the server can't be reached, your photo waits in a queue saved in this browser (localStorage).", "I retry when the connection returns and every 30 seconds, or press **Retry now** on the dashboard. The results appear once a photo gets through, because the detection itself runs on the server."] },
      zh: { p: ["连不上服务器时，照片会先存进这个浏览器的队列（localStorage）。", "恢复联网时以及每隔 30 秒会自动重试，也可以在仪表盘点击 **Retry now**。识别在服务器上运行，所以上传成功后才会出现结果。"] },
      actions: ["home"],
    },
    store: {
      ask: "store:3 switch_store:6 change_store:6 aisle:3.5 ctrl:4 shortcut:4 region:3 route:3 endcap:4 oats_aisle:4 set_up:2.5 setup:2.5 门店:3.5 切换门店:6 通道:3.5 快捷键:4 区域:3 端架:4 设置:2.5",
      en: { p: ["In the dashboard, press **Ctrl+K** or **Change store** to set the store name, code, region and how many stores are on today's route.", "Then pick the aisle: **Aisle 4: Breakfast Cereals**, **Aisle 4 Endcap Promo** or **Aisle 5: Cereals & Oats**. Each audit is saved under that store and aisle."] },
      zh: { p: ["在仪表盘按 **Ctrl+K** 或点击 **Change store**，设置门店名称、编号、区域和今天的门店数。", "再选择通道：**Aisle 4: Breakfast Cereals**（早餐麦片）、**Aisle 4 Endcap Promo**（端架促销）或 **Aisle 5: Cereals & Oats**（燕麦）。每次巡检都会归到对应的门店和通道。"] },
      actions: ["store"],
    },
    threshold: {
      ask: "threshold:6 slider:5 confidence_threshold:7 stricter:4 strict:4 sensitivity:4 preset:4 35:3 50:2.5 75:3 95:3 more_detections:5 too_many_boxes:6 阈值:6 滑块:5 灵敏度:4 预设:4",
      en: { p: ["The threshold is how sure I must be before a box counts. It starts at **50%** and runs from **5% to 95%**, with 35, 50 and 75% presets.", "Lower finds more products but lets in more mistakes. Higher is stricter and may miss some. Moving it analyses the same photo again, so facings and Share of Shelf can change."] },
      zh: { p: ["阈值表示我要有多大把握才把一个检测框计入。默认 **50%**，可在 **5% 到 95%** 之间调节，并有 35%、50%、75% 三个预设。", "调低会找到更多商品，但误报也会增加；调高更严格，可能漏掉一些。移动滑块会重新分析同一张照片，所以排面数和占有率可能改变。"] },
      actions: ["analysis"],
    },
    nothing: {
      ask: "nothing_detected:8 no_products:6 no_boxes:6 not_detected:6 not_detecting:6 no_detection:6 zero:3 missing:3 missed:3 wrong:3 incorrect:3 mistake:3 没有识别:6 识别不到:6 没识别:6 识别错:5 漏掉:4 不准:3.5 错误:3",
      en: { p: ["When products are missing or wrong, try these in order:"], list: ["Lower the threshold to 35% and look at the photo again.", "Retake it closer, level and in better light.", `Check the product is one I know. I was trained on ${SKU_TOTAL} cereal SKUs, and anything else is left out or can be mistaken for a similar box.`] },
      zh: { p: ["商品漏掉或识别错误时，可以依次尝试："], list: ["把阈值降到 35%，再看一次照片。", "靠近一些、保持水平、换更好的光线重拍。", `确认商品在我的识别范围内。我学过 ${SKU_TOTAL} 种麦片 SKU，其他商品会被忽略，或被误认成相似的包装。`] },
      actions: ["analysis", "scan"],
      chips: ["skus"],
    },
    filter: {
      ask: "filter:5 filter_brand:6 isolate:5 only_show:4 one_brand:4 tap_a_brand:5 brand_row:5 highlight:3.5 筛选:5 过滤:5 只看:4 单独:3",
      en: { p: ["On the analysis page:"], list: ["**Filter:** tap a brand under Share of Shelf and only its boxes stay on the photo. Tap it again, or **All brands**, to bring them back.", "**One SKU:** tap a product in the breakdown to highlight just that one.", "**Print:** press **Report** at the top. Your browser's print window opens, where you can also save a PDF."] },
      zh: { p: ["在分析页："], list: ["**筛选：**点击 Share of Shelf 下的品牌，照片上只保留它的检测框；再点一次或点 **All brands** 恢复。", "**单个 SKU：**点击明细中的商品，只突出显示它。", "**打印：**点击顶部的 **Report**，会打开浏览器的打印窗口，也可以存为 PDF。"] },
      actions: ["analysis"],
    },
    report: {
      ask: "report:4.5 print:5.5 pdf:5 export:4.5 download:4 share_report:5 save:2.5 报告:4.5 打印:5.5 导出:4.5 下载:4 保存:2.5",
      en: { p: ["Open an audit and press **Report** at the top. It opens every brand breakdown and starts your browser's print window.", "Choose a printer, or **Save as PDF** to send it on."] },
      zh: { p: ["打开一次巡检，点击顶部的 **Report**。它会展开所有品牌明细，并打开浏览器的打印窗口。", "选择打印机，或选“另存为 PDF”再发送。"] },
      actions: ["analysis"],
    },
    chart: {
      ask: "donut:6 pie:6 chart:5 graph:4 饼图:6 环形图:6 圆环:5 图表:5",
      en: { p: ["Use the **Donut** and **Pie** buttons on the Share of Shelf card. Both show the same numbers: the donut keeps total facings in the middle, the pie fills the whole circle."] },
      zh: { p: ["在 Share of Shelf 卡片上点击 **Donut** 或 **Pie** 即可切换。两种图的数据相同：环形图中间显示总排面数，饼图则填满整个圆。"] },
      actions: ["analysis"],
    },
    boxes: {
      ask: "box:3.5 bounding:4 score:3.5 color:3 colour:3 overlay:4 检测框:4.5 框:2.5 分数:3.5 颜色:3",
      en: { p: ["Every counted product has a box on the photo: red for Nestlé, blue for Kellogg's, orange for Post, and other colours for the rest.", "Tap a box to see its SKU and confidence, or switch from **Boxes** to **Scores** to show every score."] },
      zh: { p: ["每个计入的商品在照片上都有一个检测框：Nestlé 红色，Kellogg's 蓝色，Post 橙色，其他品牌用别的颜色。", "点击检测框可查看 SKU 和置信度；从 **Boxes** 切换到 **Scores** 可显示所有分数。"] },
      actions: ["analysis"],
    },
    compare: {
      ask: "compare:5 comparison:5 previous:4 last_audit:6 delta:6 change:2 trend:4.5 history:4.5 recent:3 over_time:4 比较:5 对比:5 上次:5 变化:4 趋势:4.5 历史:4.5",
      en: { p: ["Look at **Recent store audits** on the dashboard. The **Delta** column shows how many points the leading brand gained or lost since the previous audit of the same store and aisle.", "An exclamation mark means the audit had low confidence, so treat the change with care."] },
      zh: { p: ["请看仪表盘的 **Recent store audits**。**Delta** 一列显示领先品牌与同一门店、同一通道上次巡检相比，增减了多少个百分点。", "出现感叹号表示那次巡检置信度较低，变化仅供参考。"] },
      actions: ["home"],
    },

    tech: {
      ask: "tech:5 technology:5 stack:5 yolo:6 yolo11s:6 yolo11:6 model:4 ai:2.5 fastapi:6 api:4 analyze_endpoint:5 backend:4.5 framework:4 python:5 javascript:5 trained:3 detection:3 detect:2.5 built:3 技术:5 技术栈:6 模型:4 算法:4 后端:4.5 训练:3 识别原理:6 检测:3 怎么识别:5",
      en: { p: [`A **YOLO11s** model finds the products. It was trained on **${SKU_TOTAL} cereal SKUs**: Nestlé (16), Kellogg's (14), Post (5), Quaker (3), General Mills (3), Nature Valley and Lotus's (1 each).`, "Your photo goes to a **FastAPI** server at /analyze, which returns the boxes, counts and shares. The page itself is plain HTML, CSS and JavaScript.", "The model is experimental and not approved for production use."] },
      zh: { p: [`由 **YOLO11s** 模型识别商品，学过 **${SKU_TOTAL} 种麦片 SKU**：Nestlé（16）、Kellogg's（14）、Post（5）、Quaker（3）、General Mills（3）、Nature Valley 和 Lotus's（各 1）。`, "照片会发送到 **FastAPI** 服务器的 /analyze 接口，返回检测框、数量和占比。页面本身只用 HTML、CSS 和 JavaScript。", "模型仍处于实验阶段，尚未批准用于生产环境。"] },
      actions: ["stack"],
      chips: ["skus", "accuracy"],
    },
    skus: {
      ask: "sku:4 43:4 do_you_detect:4 can_you_detect:4 do_you_know:3 can_you_recognise:4 can_you_recognize:4 你认识:3 which_product:5 what_product:5 product:2.6 brand:3 cereals_can:4 supported:4 recognise:3.5 recognize:3.5 list:2.5 which_cereal:5 what_cereal:5 哪些商品:5 哪些品牌:5 哪些麦片:5 商品:2.6 品牌:3 支持:3.5 种类:3.5",
      en: { p: [`I know ${SKU_TOTAL} cereal SKUs:`], list: Object.entries(BRANDS).map(([brand, list]) => `**${brand}** (${list.length}): ${list.slice(0, 3).join(", ")}${list.length > 3 ? " and more" : ""}`), after: "Ask about one, for example \"Do you know Koko Krunch?\"" },
      zh: { p: [`我认识 ${SKU_TOTAL} 种麦片 SKU：`], list: Object.entries(BRANDS).map(([brand, list]) => `**${brand}**（${list.length}）：${list.slice(0, 3).join("、")}${list.length > 3 ? " 等" : ""}`), after: "可以直接问某一种，例如“你认识 Koko Krunch 吗？”" },
    },
    product: {
      en: (x) => ({ p: [`Yes, I know **${x.product}**, listed under ${x.brands.join(" and ")}. If it's on the shelf and clear enough, I'll box and count it.`] }),
      zh: (x) => ({ p: [`认识，**${x.product}** 属于 ${x.brands.join(" 和 ")}。只要它在货架上且拍得清楚，我就会框出来并计数。`] }),
      actions: ["scan"],
    },
    brand: {
      en: (x) => ({ p: [`I know ${BRANDS[x.brand].length} **${x.brand}** ${BRANDS[x.brand].length === 1 ? "SKU" : "SKUs"}: ${BRANDS[x.brand].join(", ")}.`] }),
      zh: (x) => ({ p: [`我认识 ${BRANDS[x.brand].length} 种 **${x.brand}** SKU：${BRANDS[x.brand].join("、")}。`] }),
    },
    accuracy: {
      ask: "accuracy:6 accurate:6 precise:4 precision:5 recall:5 f1:6 benchmark:5 reliable:5 trust:4.5 production:4.5 experimental:5 validation:4.5 error:2.5 how_good:4 准确:5 准确率:6 精度:5 可靠:5 基准:5 生产环境:5 实验:4",
      en: { p: ["On 25 validation images the model scored **0.81 SKU F1** and **0.82 localization recall**. Brand Share of Shelf was off by 5.6 percentage points on average.", "It is experimental and not approved for production use, so check the counts against the photo before you act on them."] },
      zh: { p: ["在 25 张验证图片上，**SKU F1 为 0.81**，**定位召回率为 0.82**，品牌占有率平均误差 5.6 个百分点。", "模型仍处于实验阶段，尚未批准用于生产环境，使用前请对照照片核对数量。"] },
    },
    workflow: {
      ask: "how_does_it_work:6 how_does_shelfai_work:7 how_it_works:6 how_to_use:6 how_do_i_use:6 how_do_i_start:6 get_started:6 start:3 begin:3 step:4 workflow:6 process:3 what_is_shelfai:7 what_does_shelfai:7 shelfai:2 audit:2.5 tutorial:5 guide:4 工作原理:6 怎么用:6 如何使用:6 怎么使用:6 开始:3 步骤:4 流程:5 教程:5 什么是shelfai:7 shelfai是什么:7 巡检:2.6",
      en: { p: ["ShelfAI turns one photo of a cereal bay into facings and Share of Shelf:"], list: ["Set the store and aisle.", "Take or upload a front-on photo of the bay.", `I find the products I know (${SKU_TOTAL} SKUs) and count them.`, "Check the boxes and shares, then print the report."] },
      zh: { p: ["ShelfAI 把一张麦片货架照片变成排面数和货架占有率："], list: ["设置门店和通道。", "拍摄或上传一张正对货架的照片。", `我会找出认识的商品（${SKU_TOTAL} 种 SKU）并计数。`, "核对检测框和占比，然后打印报告。"] },
      actions: ["how", "scan"],
    },
    privacy: {
      ask: "privacy:6 private:4 data:2.6 stored:4 secure:4 delete:3.5 where_are_my:5 who_can_see:5 隐私:6 数据:2.6 安全:4 删除:3.5 存在哪里:5",
      en: { p: ["Your photo is sent to the ShelfAI server you opened this page from, for analysis. Your last 20 audits and any queued photos are saved in this browser, and clearing its site data removes them.", "This chat runs in the page. What you type here is not sent anywhere."] },
      zh: { p: ["照片会发送到您打开本页面所用的 ShelfAI 服务器进行分析。最近 20 次巡检和排队中的照片保存在这个浏览器里，清除网站数据即可删除。", "这个聊天只在页面内运行，您输入的内容不会发送到任何地方。"] },
    },
    language: {
      ask: "language:5 chinese:5 english:4 mandarin:5 translate:4 语言:5 中文:4 英文:4 翻译:4",
      en: { p: ["Use the **EN / 中文** switch at the top of the overview page and I'll switch too. You can also just write to me in Chinese. The dashboard screens are in English."] },
      zh: { p: ["在概览页顶部点击 **EN / 中文** 切换，我也会跟着切换。直接用中文问我也可以。仪表盘界面为英文。"] },
    },
    fallback: {
      en: { p: ["Hmm, that one isn't in my circuits. I only know ShelfAI and cereal shelves. Maybe one of these helps?"] },
      zh: { p: ["嗯，这个问题我的电路里没有答案。我只懂 ShelfAI 和麦片货架，要不要看看这些？"] },
      chips: ["sos", "photo", "skus", "results"],
    },
  };

  /* Suggested questions. The first five are the welcome set. */
  const CHIPS = {
    sos: { en: "How does Share of Shelf work?", zh: "货架占有率是怎么算的？" },
    review: { en: "Why is a scan flagged Needs review?", zh: "为什么扫描会被标记为需要复核？" },
    photo: { en: "Tips for capturing a clear shelf photo", zh: "怎样拍出清晰的货架照片？" },
    tech: { en: "What tech & SKUs does ShelfAI use?", zh: "ShelfAI 用了什么技术，支持哪些 SKU？" },
    filter: { en: "How do I filter brands or print a report?", zh: "如何筛选品牌或打印报告？" },
    results: { en: "Show my current scan", zh: "查看我当前的扫描结果" },
    skus: { en: "Which cereals do you know?", zh: "你认识哪些麦片？" },
    accuracy: { en: "How accurate is it?", zh: "识别有多准确？" },
  };
  const WELCOME = ["sos", "review", "photo", "tech", "filter"];

  /* ---------- Matching ---------- */

  const CJK = /[\u3400-\u9fff]/;

  /** Lower case, no accents or apostrophes, everything else that is not a letter or digit becomes a space. */
  function clean(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9\u3400-\u9fff]+/g, " ").trim();
  }
  /** Small stemmer: scans, scanning and scanned all become scan. */
  function stem(word) {
    if (word.length < 4) return word;
    const base = word.replace(/(ings?|ed|es|s)$/, "");
    if (base.length < 3 || /ss$/.test(word)) return word;
    return base.replace(/([bdgmnprt])\1$/, "$1").replace(/e$/, "");
  }
  const stems = (text) => clean(text).split(" ").filter(Boolean).map(stem);

  /** Edits between two words, counting a swap of neighbours as one. Stops caring past 2. */
  function edits(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  const typo = (word, term) => term.length >= 5 && word[0] === term[0] && edits(word, term) <= (term.length >= 8 ? 2 : 1);

  const INDEX = Object.entries(TOPICS).filter(([, topic]) => topic.ask).map(([id, topic]) => ({
    id,
    terms: topic.ask.split(" ").map((entry) => {
      const cut = entry.lastIndexOf(":");
      const text = entry.slice(0, cut).replace(/_/g, " ");
      return { cjk: CJK.test(text), text, words: stems(text), weight: Number(entry.slice(cut + 1)) };
    }),
  }));
  const VOCABULARY = new Set(INDEX.flatMap((topic) => topic.terms.flatMap((term) => term.words)));
  const ENOUGH = 2.5; // below this score it is a guess, so say so instead

  const PRODUCTS = {};
  for (const [brand, list] of Object.entries(BRANDS)) {
    for (const name of list) {
      for (const alias of new Set([name, name.replace(/ (Original|Cereal)$/, "")])) {
        const key = ` ${stems(alias).join(" ")} `;
        const entry = (PRODUCTS[key] = PRODUCTS[key] || { product: alias, brands: [] });
        if (!entry.brands.includes(brand)) entry.brands.push(brand);
      }
    }
  }
  const PRODUCT_KEYS = Object.keys(PRODUCTS).sort((a, b) => b.length - a.length); // the longest name wins
  const BRAND_KEYS = Object.keys(BRANDS).filter((brand) => brand !== "Post").map((brand) => [` ${stems(brand).join(" ")} `, brand]);
  BRAND_KEYS.push([" post cereal ", "Post"]); // "post" alone is an everyday word

  function find(question) {
    const plain = clean(question).replace(/ /g, "");
    // A typo of a known word becomes that word; a word that is known already is left alone.
    const words = stems(question).map((word) => {
      if (VOCABULARY.has(word) || word.length < 4 || CJK.test(word)) return word;
      for (const known of VOCABULARY) if (typo(word, known)) return known;
      return word;
    });
    const line = ` ${words.join(" ")} `;
    const original = ` ${stems(question.replace(/[\u3400-\u9fff]+/g, " ")).join(" ")} `;

    let best = { id: "fallback", score: 0 };
    for (const topic of INDEX) {
      let score = 0;
      for (const term of topic.terms) {
        if (term.cjk ? plain.includes(term.text.replace(/ /g, "")) : line.includes(` ${term.words.join(" ")} `)) score += term.weight;
      }
      if (score > best.score) best = { id: topic.id, score };
    }

    // A product or brand by name, unless the question is clearly about something else ("SOS for Nestlé").
    if (best.score < 5 || best.id === "skus" || best.id === "nothing") {
      const product = PRODUCT_KEYS.find((key) => original.includes(key));
      if (product) return { id: "product", extra: PRODUCTS[product] };
      const brand = BRAND_KEYS.find(([key]) => original.includes(key));
      if (brand) return { id: "brand", extra: { brand: brand[1] } };
    }
    return { id: best.score >= ENOUGH ? best.id : "fallback" };
  }

  function reply(id, lang, extra) {
    const topic = TOPICS[id];
    const body = typeof topic[lang] === "function" ? topic[lang](extra) : topic[lang];
    const actions = typeof topic.actions === "function" ? topic.actions(extra) : topic.actions;
    return { list: [], rows: [], after: "", chips: topic.chips || [], actions: actions || [], ...body };
  }

  const api = { find, reply, TOPICS, CHIPS, WELCOME, isChinese: (text) => CJK.test(text) };
  if (typeof module !== "undefined") module.exports = api;
  else window.ShelfAIKnowledge = api;
})();

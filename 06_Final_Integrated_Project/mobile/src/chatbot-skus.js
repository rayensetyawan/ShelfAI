/* The 43 cereal SKUs the YOLO11s model was trained on, and the search over them.
 *
 *    search(question)          -> what it asks about, or null when it does not ask what the model knows:
 *                                 { all: true } | { brands: [...] } | { keys: [...] }, and `missing` for a name that is not one of the 43
 *    group(found)              -> the matching SKUs per brand: [{ brand, total, skus: [{ key, name }] }]
 *    clean, typo               -> text helpers, also used by chatbot-knowledge.js and chatbot-actions.js
 *
 * Keys, names and brands are copied from 02_Ryan_Backend/models/sku_catalog.json, whose keys are the class names inside best.pt.
 * If the model changes, change this list with it. The third entry holds other words people use for that product.
 */
(() => {
  "use strict";

  const CATALOG = {
    "Nestlé": [
      ["milo", "Milo", ["美禄"]],
      ["honey_stars", "Honey Stars"],
      ["koko_krunch", "Koko Krunch", ["coco crunch", "koko crunch", "可可味滋滋"]],
      ["golden_grahams", "Golden Grahams"],
      ["fitness", "Fitness Original", ["fitness", "fitnesse"]],
      ["nestle_cheerios", "Cheerios 4 Whole Grains", ["脆谷乐"]],
      ["cookie_crisp", "Cookie Crisp"],
      ["koko_krunch_strawberry", "Koko Krunch Strawberry"],
      ["trix", "Trix"],
      ["gold_honey_flakes", "Gold Honey Flakes"],
      ["gold_corn_flakes", "Gold Corn Flakes"],
      ["koko_krunch_duo", "Koko Krunch Duo"],
      ["nestle_corn_flakes", "Corn Flakes"],
      ["nestle_nestum_grains_more", "Nestum Grains and More", ["nestum"]],
      ["nestle_chocapic", "Chocapic"],
      ["nestle_nesquik", "Nesquik Cereal", ["nesquik"]],
    ],
    "Kellogg's": [
      ["froot_loops", "Froot Loops", ["fruit loops"]],
      ["corn_flakes", "Corn Flakes Original", ["corn flakes"]],
      ["coco_pops", "Coco Pops"],
      ["frosties", "Frosties", ["frosted flakes"]],
      ["special_k", "Special K Original", ["special k"]],
      ["rice_krispies", "Rice Krispies"],
      ["coco_chex", "Coco Chex"],
      ["unicorn_froot_loops", "Unicorn Froot Loops"],
      ["corn_flakes_honey_crunch", "Corn Flakes Honey Crunch"],
      ["corn_flakes_strawberry", "Corn Flakes Strawberry"],
      ["special_k_red_berries", "Special K Red Berries"],
      ["kelloggs_coco_loops", "Coco Loops"],
      ["kelloggs_crunchy_nut", "Crunchy Nut"],
      ["kelloggs_raisin_bran", "Raisin Bran"],
    ],
    "Post": [
      ["fruity_pebbles", "Fruity Pebbles"],
      ["cocoa_pebbles", "Cocoa Pebbles"],
      ["post_honey_bunches_almonds", "Honey Bunches of Oats with Almonds", ["honey bunches"]],
      ["post_oreo_os", "Oreo O's", ["oreo"]],
      ["post_honey_bunches_roasted", "Honey Bunches of Oats Honey Roasted", ["honey bunches"]],
    ],
    "Quaker": [
      ["quaker_instant", "Instant Oatmeal", ["oatmeal", "oats", "燕麦片"]],
      ["quaker_rolled_oats", "Rolled Oats", ["燕麦片"]],
      ["quaker_quick_cook", "Quick Cook Oats", ["quick oats", "燕麦片"]],
    ],
    "General Mills": [
      ["general_mills_cheerios", "Cheerios 100% Whole Grain Oats", ["脆谷乐"]],
      ["general_mills_honey_nut_cheerios", "Honey Nut Cheerios", ["脆谷乐"]],
      ["general_mills_cinnamon_toast_crunch", "Cinnamon Toast Crunch"],
    ],
    "Nature Valley": [
      ["nature_valley_crunchy", "Crunchy Oats n Honey", ["oats and honey"]],
    ],
    "Lotus's": [
      ["lotus_corn_flakes", "Corn Flakes"],
    ],
  };
  const ALL = Object.entries(CATALOG).flatMap(([brand, list]) => list.map(([key, name, also = []]) => ({ key, name, brand, also })));
  const BRANDS = Object.fromEntries(Object.entries(CATALOG).map(([brand, list]) => [brand, list.map(([, name]) => name)]));

  /* ---------- Text ---------- */

  /** Lower case, no accents or apostrophes, everything else that is not a letter or digit becomes a space. */
  function clean(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9\u3400-\u9fff]+/g, " ").trim();
  }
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

  /* ---------- Search ---------- */

  const singular = (word) => (word.length > 3 ? word.replace(/s$/, "") : word);
  const split = (text) => clean(text).split(" ").filter(Boolean).map(singular);
  const spaced = (text) => text.normalize("NFKC").replace(/([\u3400-\u9fff])(?=[A-Za-z0-9])|([A-Za-z0-9%])(?=[\u3400-\u9fff])/g, "$1$2 ");

  const BRANDS_ZH = { 雀巢: "Nestlé", 家乐氏: "Kellogg's", 宝氏: "Post", 桂格: "Quaker", 通用磨坊: "General Mills", 天然山谷: "Nature Valley" };
  /* Every phrase that can name a product: its name, its other names, and the part of a name that a family shares. */
  const FAMILIES = ["corn flakes", "koko krunch", "cheerios", "froot loops", "honey bunches of oats"];
  const PHRASES = [...new Set([...ALL.flatMap((sku) => [sku.name, ...sku.also]), ...FAMILIES].map((name) => split(name).join(" ")))];
  /* Cereals people may ask about that are not among the 43, so that a bare "what about Weetabix?" gets a straight answer. */
  const OTHERS = ["weetabix", "lucky charms", "cocoa puffs", "corn pops", "capn crunch", "captain crunch", "krave", "shreddies", "alpen", "energen", "simba", "muesli", "granola", "cini minis", "kix", "honey smacks", "apple jacks", "all bran", "grape nuts", "life cereal"].map((name) => split(name).join(" "));

  /* Words that show the question is about what the model can recognise. */
  const CUE = /\b(skus?|43|detect(s|ed|able)?|deteksi|mendeteksi|terdeteksi|recogni[sz]ed?|identify|cereals?|sereal|support(s|ed)?|dukung|didukung|mendukung|know|kenal|mengenali|catalog(ue)?|katalog)\b|识别|认识|检测|支持|麦片|商品|产品/;
  const ABOUT_SCAN = /\b(my|this|current|scan|scanned|photo|shelf|rak|foto|hasil|how many facings?)\b|扫描|照片|货架|当前|这次/;
  const ABOUT_ELSE = /\b(tech|technology|stack|accura\w*|threshold|offline|chinese|indonesian?|english)\b|技术|准确|阈值|离线/;
  const LISTING = /\b(list|all|every|43|which|what|semua|daftar|apa saja)\b|哪些|所有|全部|列出|什么/;
  const FILLER = new Set(("a an the any all every some of for in on at to from by with and or is are was were be do does did can could would will you your i me my we it its this that these those there here have has "
    + "what whats which who how about tell show list give see find search look up please pls hey hi hello ok shelfai robot model yolo yolo11 yolo11s able currently now also too yet already still really actually "
    + "sku 43 detect detected detectable recognize recognise recognized recognised identify cereal support supported supports know catalog catalogue product item brand box boxes pack type kind variant variety flavor flavour range line class name many much number trained learn learned "
    + "bisa bisakah apa apakah saja aja yang mana ada kah deteksi mendeteksi terdeteksi sereal dukung didukung mendukung kenal mengenali katalog produk merek semua daftar tampilkan lihat kamu anda tolong dong ya gak nggak dari untuk dan atau dengan tentang").split(" ").map(singular));
  const FILLER_ZH = /请问|请|麻烦|能不能|可不可以|是不是|有没有|能|可以|会|你们?|您|我们?|它|这个|那个|支持|识别|认识|检测|到|哪些|哪个|什么|所有|全部|列出|显示|看看|查看|的|吗|呢|么|是|有|和|与|都|种|个|款|商品|产品|品牌|麦片|谷物|模型|目前|现在|一下/g;

  /** Where the phrase stands in the words, or -1. Long words may have a typo. */
  function indexOf(words, phrase, near = typo) {
    const parts = phrase.split(" ");
    return words.findIndex((_, i) => parts.every((part, j) => words[i + j] === part || (part.length >= 5 && (words[i + j] || "").length >= 5 && near(words[i + j], part))));
  }
  /* Brand names are long and few, so they may be further off: "kelogs". */
  const nearBrand = (word, part) => word[0] === part[0] && edits(word, part) <= (part.length >= 7 ? 2 : 1);
  const inside = (phrase, longer) => ` ${longer} `.includes(` ${phrase} `);
  const title = (words) => words.map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");

  /** `sure`: the caller already knows that the question is about products. Then null means those in the open scan. */
  function search(question, { sure = false } = {}) {
    let text = spaced(question);
    const brands = [];
    for (const [zh, brand] of Object.entries(BRANDS_ZH)) if (text.includes(zh)) { brands.push(brand); text = text.replace(zh, " | "); }
    const cue = CUE.test(clean(text)) || sure;
    let words = split(text);
    const original = clean(text).split(" "); // the same words, still in the plural

    const taken = new Set(); // words that belong to a name
    let afterBrand = -1;
    for (const brand of Object.keys(CATALOG)) {
      const parts = split(brand).join(" ");
      const at = indexOf(words, parts, nearBrand);
      if (at < 0) continue;
      if (!brands.includes(brand)) brands.push(brand);
      parts.split(" ").forEach((_, j) => taken.add(at + j));
      afterBrand = at + parts.split(" ").length;
    }
    // Chinese product names stand inside a sentence without spaces.
    let named = PHRASES.filter((phrase) => (/[\u3400-\u9fff]/.test(phrase) ? words.some((word) => word.includes(phrase)) : indexOf(words, phrase) >= 0));
    named = named.filter((phrase) => !named.some((other) => other !== phrase && inside(phrase, other)));
    for (const phrase of named) {
      const at = indexOf(words, phrase);
      if (at >= 0) phrase.split(" ").forEach((_, j) => taken.add(at + j));
      words = words.map((word) => (/[\u3400-\u9fff]/.test(phrase) ? word.replace(phrase, "") : word));
    }

    const other = OTHERS.find((name) => indexOf(words, name) >= 0 && !named.some((phrase) => inside(name, phrase)));
    if (!cue && !other) return null;
    if (!sure && ABOUT_ELSE.test(clean(text)) && !named.length && !other) return null;

    if (named.length && !other) {
      const matches = ALL.filter((sku) => [sku.name, ...sku.also].some((name) => named.some((phrase) => inside(phrase, split(name).join(" ")))));
      const own = matches.filter((sku) => !brands.length || brands.includes(sku.brand));
      if (own.length) return { keys: own.map((sku) => sku.key) };
      return { keys: matches.map((sku) => sku.key), missing: `${brands[0]} ${title(original.slice(Math.max(0, indexOf(words, named[0])), indexOf(words, named[0]) + named[0].split(" ").length))}` };
    }
    if (ABOUT_SCAN.test(clean(text)) && !other) return null;

    // What is left once the names and the everyday words are gone is a product the model does not have.
    const left = words.map((word, i) => ({ word: word.replace(FILLER_ZH, ""), i })).filter(({ word, i }) => word && !taken.has(i) && !FILLER.has(word));
    if (other) return { missing: title(clean(question).split(" ").filter((word) => other.split(" ").some((part) => singular(word) === part || typo(singular(word), part)))) || title(other.split(" ")), brands: brands.length ? brands : undefined };
    if (brands.length) {
      const next = left.find(({ i }) => i === afterBrand);
      return next ? { missing: `${brands[0]} ${title([original[next.i] || next.word])}`, brands } : { brands };
    }
    if (!left.length) return { all: true };
    if (left.length > 4) return sure || LISTING.test(clean(text)) ? { all: true } : null;
    return { missing: title(left.map(({ word, i }) => (/[\u3400-\u9fff]/.test(word) ? word : original[i] || word))) };
  }

  function group({ all, brands, keys }) {
    return Object.keys(CATALOG).map((brand) => ({
      brand,
      total: CATALOG[brand].length,
      skus: ALL.filter((sku) => sku.brand === brand && (all || (keys ? keys.includes(sku.key) : brands?.includes(brand)))).map(({ key, name }) => ({ key, name })),
    })).filter(({ skus }) => skus.length);
  }

  const api = { search, group, clean, typo, BRANDS, TOTAL: ALL.length };
  if (typeof module !== "undefined") module.exports = api;
  else window.ShelfAISkus = api;
})();

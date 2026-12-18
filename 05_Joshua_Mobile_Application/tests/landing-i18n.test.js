// Run: node tests/landing-i18n.test.js
// Checks that EN and 中文 cover every translatable string on the landing page.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const src = path.join(__dirname, "..", "src");
const read = (name) => fs.readFileSync(path.join(src, name), "utf8");

const context = { window: {} };
vm.runInNewContext(read("landing-i18n.js"), context);
const { DICT } = context.window.ShelfAILandingI18n;
const en = Object.keys(DICT.en).sort();
const zh = Object.keys(DICT.zh).sort();

// 1. Both languages define exactly the same keys, none of them empty.
assert.deepEqual(zh, en, "EN and 中文 dictionaries must have identical keys");
for (const lang of ["en", "zh"]) {
  for (const [key, text] of Object.entries(DICT[lang])) assert.ok(text.trim(), `${lang}.${key} is empty`);
}

// 2. Every key the landing markup and landing.js use exists, and every dictionary key is used.
const html = read("index.html");
const landing = html.slice(html.indexOf('<main id="landing"'), html.indexOf("<!-- Home -->"));
assert.ok(landing.length > 1000, "landing markup not found in index.html");
const used = new Set();
for (const match of landing.matchAll(/data-i18n(?:-aria|-alt)?="([^"]+)"/g)) used.add(match[1]);
for (const match of read("landing.js").matchAll(/"((?:nav|cta|hero|demo|tele|sos|problem|how|mock|why|stack|final|footer)\.\w+)"/g)) used.add(match[1]);
for (const key of used) assert.ok(key in DICT.en, `missing translation key: ${key}`);
for (const key of en) assert.ok(used.has(key), `unused translation key: ${key}`);

// 3. Placeholders match between languages.
const holes = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
for (const key of en) assert.equal(holes(DICT.zh[key]), holes(DICT.en[key]), `placeholder mismatch in ${key}`);

// 4. No em or en dashes in landing copy (house style).
const copy = landing + JSON.stringify(DICT);
assert.ok(!/[\u2013\u2014]/.test(copy), "landing copy contains an em or en dash");

console.log(`landing i18n: ${en.length} keys, ${used.size} used, EN and 中文 in parity`);

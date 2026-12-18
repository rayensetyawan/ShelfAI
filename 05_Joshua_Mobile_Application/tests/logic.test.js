// Run: node tests/logic.test.js
const assert = require("node:assert/strict");
const { auditStatus, sosDelta, todayKpis } = require("../src/logic.js");

const audit = (id, store, sos, confidence = 0.9, count = 4) => ({
  id, store, aisle: "A",
  data: {
    brand_distribution: count ? [{ brand: "Nestle", sos_percentage: sos }] : [],
    sku_counts: count ? [{ count, avg_confidence: confidence }] : [],
  },
});
const now = new Date(2026, 0, 2, 12).getTime();
const old = audit(now - 86400000, "s1", 40);
const first = audit(now - 1000, "s1", 50);
const second = audit(now, "s2", 100, 0.5);
const empty = audit(now - 500, "s2", 0, 0, 0);

assert.equal(sosDelta(first, [first, old]), 10);
assert.equal(sosDelta(old, [first, old]), null);
assert.equal(sosDelta(second, [first, second]), null); // other store
assert.equal(auditStatus(first.data)[1], "High confidence");
assert.equal(auditStatus(second.data)[1], "Low confidence");
assert.equal(auditStatus(empty.data)[1], "No products");
assert.deepEqual(todayKpis([second, empty, first, old], now), { stores: 2, avgSos: 75, review: 2 });
assert.deepEqual(todayKpis([], now), { stores: 0, avgSos: null, review: 0 });
console.log("logic: ok");

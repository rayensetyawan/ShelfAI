"use strict";
// Pure audit maths, shared by the page and tests/logic.test.js.

function topBrand(data) {
  return [...data.brand_distribution].sort((a, b) => b.sos_percentage - a.sos_percentage)[0];
}

function avgConfidence(data) {
  const facings = data.sku_counts.reduce((sum, s) => sum + s.count, 0);
  if (!facings) return null;
  return data.sku_counts.reduce((sum, s) => sum + s.avg_confidence * s.count, 0) / facings;
}

/** [css class, label]. "Low confidence" means the model's average confidence is under 60%. */
function auditStatus(data) {
  const confidence = avgConfidence(data);
  if (confidence === null) return ["danger", "No products"];
  return confidence < 0.6 ? ["warn", "Low confidence"] : ["success", "High confidence"];
}

/** Change in the leading brand's share since the previous audit of the same store and aisle, or null. */
function sosDelta(audit, audits) {
  const top = topBrand(audit.data);
  const previous = audits
    .filter((a) => a.id < audit.id && a.store === audit.store && a.aisle === audit.aisle)
    .sort((a, b) => b.id - a.id)[0];
  if (!top || !previous) return null;
  const before = previous.data.brand_distribution.find((b) => b.brand === top.brand);
  return Math.round((top.sos_percentage - (before ? before.sos_percentage : 0)) * 10) / 10;
}

function todayKpis(audits, now = Date.now()) {
  const day = new Date(now).toDateString();
  const today = audits.filter((a) => new Date(a.id).toDateString() === day);
  const shares = today.map((a) => topBrand(a.data)).filter(Boolean).map((b) => b.sos_percentage);
  return {
    stores: new Set(today.map((a) => a.store)).size,
    avgSos: shares.length ? Math.round(shares.reduce((a, b) => a + b, 0) / shares.length) : null,
    review: today.filter((a) => auditStatus(a.data)[0] !== "success").length,
  };
}

if (typeof module !== "undefined") module.exports = { topBrand, avgConfidence, auditStatus, sosDelta, todayKpis };

/* ShelfAI hero light streaks: thin blue streaks rising from the bottom of the demo band into the lower hero.
 *
 * One Canvas 2D layer (.lp-streaks) inside .lp-demo-band. landing.css paints it over the band's blue wash
 * and stripes but under the demo windows, and keeps the hero copy on a layer above it, so the streaks pass
 * under the CTA buttons. The canvas reaches up to the top of the CTA row and a CSS mask fades it to nothing
 * there, so the headline, the badge and the navbar never carry a streak.
 *
 * Streaks travel on the band's 9px stripe columns, a little more often in the side margins than behind the
 * demo card. Each one is a pre-rendered sprite (bright blue head, tail fading to transparent, soft glow),
 * so a frame is only a clear and one drawImage per streak.
 *
 * prefers-reduced-motion keeps the effect (Windows reports it whenever animations are turned off) but runs
 * it slower and softer. The loop stops while the band is off-screen, while the next band covers it (with
 * the scroll curtains the hero stays pinned behind the rest of the page), while the landing page is
 * hidden, and while the tab is in the background.
 */
(() => {
  "use strict";

  const landing = document.getElementById("landing");
  const band = document.querySelector(".lp-demo-band");
  const canvas = band && band.querySelector(".lp-streaks");
  const copy = document.querySelector(".lp-hero-copy");
  const cta = copy && copy.querySelector(".lp-cta-row");
  const demo = band && band.querySelector(".lp-demo");
  const hero = band && band.closest(".lp-hero");
  const nextBand = hero && hero.nextElementSibling;
  const header = landing.querySelector(".lp-header");
  const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  if (!landing || !ctx || !cta || !demo) return;

  const COLUMN = 9; // the band's stripe pitch: repeating-linear-gradient(90deg, ... 0 1px, transparent 1px 9px)
  const SPRITE_W = 12; // CSS px: a 2px core plus room for its glow
  const SPRITE_H = 130; // CSS px: the longest streak
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let dpr = 0;
  let sprite = null;
  let width = 0;
  let height = 0;
  let columns = 0;
  let cardLeft = 0;
  let cardRight = 0;
  let streaks = [];
  const taken = new Set();
  let inView = false;
  let raf = 0;
  let last = 0;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const rand = (min, max) => min + Math.random() * (max - min);

  // Offset of el inside ancestor through the offsetParent chain: layout position, ignoring the scroll
  // transforms motion-entry.js puts on the hero copy and the curtain bands.
  function offsetWithin(el, ancestor) {
    let x = 0;
    let y = 0;
    let node = el;
    while (node && node !== ancestor) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
    }
    return node === ancestor ? { x, y } : null;
  }

  function buildSprite() {
    const s = document.createElement("canvas");
    s.width = Math.ceil(SPRITE_W * dpr);
    s.height = Math.ceil(SPRITE_H * dpr);
    const c = s.getContext("2d");
    c.scale(dpr, dpr);
    const mid = SPRITE_W / 2;

    const tail = c.createLinearGradient(0, 0, 0, SPRITE_H);
    tail.addColorStop(0, "rgba(38, 75, 150, 0.9)"); // #264b96 head
    tail.addColorStop(0.1, "rgba(62, 98, 172, 0.75)"); // #3e62ac
    tail.addColorStop(0.38, "rgba(112, 143, 201, 0.45)"); // #708fc9
    tail.addColorStop(0.72, "rgba(165, 184, 219, 0.18)"); // #a5b8db
    tail.addColorStop(1, "rgba(165, 184, 219, 0)");

    // The soft glow follows the core's own fade, so the tail never carries a halo of its own.
    c.shadowColor = "rgba(38, 75, 150, 0.16)";
    c.shadowBlur = 4 * dpr;
    c.fillStyle = tail;
    c.beginPath();
    c.moveTo(mid - 1, SPRITE_H);
    c.lineTo(mid - 1, 1);
    c.arc(mid, 1, 1, Math.PI, 0); // rounded head
    c.lineTo(mid + 1, SPRITE_H);
    c.closePath();
    c.fill();

    // Crisp tip: a small solid cap at the very top.
    c.shadowBlur = 2 * dpr;
    c.shadowColor = "rgba(38, 75, 150, 0.2)";
    c.fillStyle = "#264b96";
    c.beginPath();
    c.arc(mid, 1.6, 1.15, 0, Math.PI * 2);
    c.fill();
    return s;
  }

  // Free column, kept clear of its neighbours; about half the picks behind the demo card are redrawn,
  // so more streaks run through the side margins where they are seen in full.
  function pickColumn() {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const col = Math.floor(Math.random() * columns);
      if (taken.has(col) || taken.has(col - 1) || taken.has(col + 1)) continue;
      const x = col * COLUMN;
      if (x > cardLeft && x < cardRight && attempt < 8 && Math.random() < 0.5) continue;
      return col;
    }
    return Math.floor(Math.random() * columns);
  }

  function launch(streak, anywhere) {
    taken.delete(streak.col);
    streak.col = pickColumn();
    taken.add(streak.col);
    streak.x = streak.col * COLUMN + 0.5;
    streak.len = rand(55, 130);
    streak.w = Math.random() < 0.5 ? 1.5 : 2;
    streak.speed = rand(64, 118); // CSS px per second
    streak.alpha = rand(0.5, 0.92);
    // y is the head. At start the streaks are already spread over the whole layer; later ones enter from
    // below the band's bottom edge at staggered times.
    streak.y = anywhere ? rand(0, height) : height + rand(0, height * 0.4);
  }

  function measure() {
    // Not while the landing page (or the hero) is not rendered: everything would measure 0.
    if (!band.getClientRects().length || !band.clientWidth) return;
    const ctaAt = offsetWithin(cta, copy);
    const rise = ctaAt
      ? band.offsetTop - copy.offsetTop - ctaAt.y
      : band.getBoundingClientRect().top - cta.getBoundingClientRect().top;
    const reach = Math.max(0, Math.round(rise));
    // Fully transparent at the top of the CTA row, fully visible a little below the buttons.
    const fade = clamp(cta.offsetHeight + 28, 40, Math.max(40, reach));
    canvas.style.setProperty("--lp-streak-rise", `${reach}px`);
    canvas.style.setProperty("--lp-streak-fade", `${fade}px`);

    const nextDpr = Math.min(2, window.devicePixelRatio || 1);
    const nextW = band.clientWidth;
    const nextH = band.clientHeight + reach;
    if (nextDpr !== dpr) {
      dpr = nextDpr;
      sprite = buildSprite();
      width = 0;
    }
    if (nextW !== width || nextH !== height) {
      width = nextW;
      height = nextH;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const card = offsetWithin(demo, band);
    cardLeft = card ? card.x : width * 0.15;
    cardRight = card ? card.x + demo.offsetWidth : width * 0.85;
    columns = Math.max(1, Math.floor(width / COLUMN));

    const count = clamp(Math.round(width / 80), 5, 20);
    if (streaks.length !== count) {
      taken.clear();
      streaks = Array.from({ length: count }, () => ({ col: -9 }));
      for (const streak of streaks) launch(streak, true);
    } else {
      for (const streak of streaks) if (streak.col >= columns) launch(streak, false);
    }
    draw(0);
    sync();
  }

  function draw(dt) {
    const reduced = reduceMotion.matches;
    const pace = reduced ? 0.55 : 1;
    const soft = reduced ? 0.75 : 1;
    ctx.clearRect(0, 0, width, height);
    for (const streak of streaks) {
      streak.y -= streak.speed * pace * dt;
      if (streak.y + streak.len < 0) launch(streak, false);
      if (streak.y > height) continue;
      const w = SPRITE_W * (streak.w / 2);
      ctx.globalAlpha = streak.alpha * soft;
      ctx.drawImage(sprite, streak.x - w / 2, streak.y, w, streak.len);
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = 0;
    if (!running()) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    draw(dt);
    raf = requestAnimationFrame(frame);
  }

  // The curtains pin the hero (sticky) under every later band, so the observer keeps reporting it as on
  // screen. Once the next band reaches the top of the part of the streak layer below the navbar, nothing
  // of it can be seen.
  function covered() {
    if (!nextBand) return false;
    const below = header ? header.getBoundingClientRect().bottom : 0;
    return nextBand.getBoundingClientRect().top <= Math.max(below, canvas.getBoundingClientRect().top) + 1;
  }

  const running = () => inView && !document.hidden && width > 0 && height > 0 && sprite !== null && !covered();

  function sync() {
    if (running()) {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  // #landing is the scroll container, so it is the observer root. When the landing page is hidden for a
  // dashboard route the canvas stops intersecting and the loop stops with it.
  new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1].isIntersecting;
    sync();
  }, { root: landing }).observe(canvas);

  // Band and hero copy heights change with the viewport, fonts, the EN / 中文 switch and route changes.
  const resize = new ResizeObserver(() => measure());
  resize.observe(band);
  resize.observe(copy);
  document.addEventListener("visibilitychange", sync);
  landing.addEventListener("scroll", sync, { passive: true }); // covered by, or uncovered by, the next band
  window.addEventListener("resize", measure, { passive: true }); // devicePixelRatio changes (browser zoom)

  measure();
})();

/* ShelfAI hero tiles: how the four floating product tiles beside the hero headline answer the pointer.
 *
 * index.html holds the tiles, and landing.css places them and runs their idle float (a slow bob and sway
 * on staggered timings). This script adds the hover response. Within 150px a tile drifts away from the
 * cursor and leans; the tile under the cursor also lifts, grows a little, rocks from a small spin kick and
 * shows a deeper shadow (the is-hot class). Every channel (x, y, tilt, scale) is a damped spring, so the
 * tiles ease back to rest on their own once the cursor moves off.
 *
 * While a mouse is on the text of the headline, the headline absorbs all four tiles; when it leaves, they fly back
 * (is-absorbed on the copy stack; the flight itself is a CSS transition in landing.css). The hover response above
 * rests during a flight. Touch and prefers-reduced-motion leave the tiles where they are.
 *
 * Nothing here takes pointer events: the tiles are pointer-events: none and the listeners on the hero are
 * passive, so the buttons, links and the Visual Demo work exactly as before. The frame loop runs only while
 * a tile is moving; at rest the inline transform is removed and the CSS pose applies again.
 * prefers-reduced-motion keeps the effect (Windows reports it whenever animations are turned off) with
 * smaller pushes and kicks and heavier damping. The CSS float pauses while the tiles are off-screen or
 * covered by the next band, the same test hero-streaks.js uses. While the scroll has sent the pinned copy into
 * the background (is-receded, set by motion-entry.js) landing.css pauses it too and the cursor is ignored here.
 */
(() => {
  "use strict";

  const landing = document.getElementById("landing");
  const layer = landing && landing.querySelector(".lp-hero-tiles");
  const hero = layer && layer.closest(".lp-hero");
  if (!hero) return;
  const nextBand = hero.nextElementSibling;
  const header = landing.querySelector(".lp-header");
  const shown = matchMedia("(min-width: 900px)"); // landing.css hides the tiles below this width
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // reach: px from a tile's centre at which the cursor starts to push it. push and lift in px, lean in
  // degrees, grow as extra scale, kick in degrees per second of spin when the cursor lands on a tile.
  // Springs: k is the stiffness and z the damping ratio (1 settles without overshoot). The tilt spring
  // rocks freely while the cursor is close (z) and settles calmly once it has gone (zOut).
  const FULL = {
    reach: 150, push: 16, lean: 5, lift: 4, grow: 0.07, kick: 95,
    move: { k: 170, z: 0.55 }, tilt: { k: 260, z: 0.2, zOut: 0.45 }, size: { k: 300, z: 0.6 },
  };
  const SOFT = {
    reach: 130, push: 6, lean: 2, lift: 2, grow: 0.03, kick: 40,
    move: { k: 120, z: 0.85 }, tilt: { k: 180, z: 0.45, zOut: 0.7 }, size: { k: 220, z: 0.85 },
  };

  const stack = layer.parentElement;
  const title = stack.querySelector(".lp-h1");
  const titleText = title.querySelector(".lp-h1-visual");
  const pulls = [...layer.querySelectorAll(".lp-hero-pull")]; // each one carries a tile to the headline and back
  const canAbsorb = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  let absorbed = false;
  const inFlight = () => pulls.some((pull) => pull.getAnimations().length > 0);

  const channel = (p) => ({ p, v: 0 });
  const tiles = [...layer.querySelectorAll(".lp-hero-tile")].map((el) => ({
    el,
    face: el.querySelector(".lp-hero-tile-face"),
    x: channel(0),
    y: channel(0),
    r: channel(0),
    s: channel(1),
    hot: false,
    css: "",
  }));
  const pointer = { x: 0, y: 0, dx: 0, over: false };
  let raf = 0;
  let last = 0;
  let inView = false;

  // One semi-implicit Euler step of a damped spring pulling channel c towards target.
  function step(c, target, k, z, h) {
    c.v += (-k * (c.p - target) - 2 * z * Math.sqrt(k) * c.v) * h;
    c.p += c.v * h;
  }

  // Close enough to rest on target: snap there so the next frame has nothing left to do.
  function settle(c, target, eps) {
    if (Math.abs(c.p - target) > eps || Math.abs(c.v) > eps * 10) return false;
    c.p = target;
    c.v = 0;
    return true;
  }

  function frame(now) {
    raf = 0;
    if (!shown.matches || !landing.getClientRects().length) {
      reset();
      return;
    }
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
    last = now;
    const cfg = reduceMotion.matches ? SOFT : FULL;
    const substeps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / substeps;
    // Read every resting box before writing any transform. The wrapper carries only the CSS float, so
    // its box is where the tile rests; the spring offsets go on the face inside it.
    const boxes = tiles.map((tile) => ({ rect: tile.el.getBoundingClientRect(), half: tile.el.offsetWidth / 2 }));
    let moving = false;
    const answers = pointer.over && !absorbed && !inFlight();

    tiles.forEach((tile, i) => {
      const { rect, half } = boxes[i];
      let tx = 0;
      let ty = 0;
      let tr = 0;
      let ts = 1;
      let close = false;
      let hot = false;
      if (answers) {
        const dx = pointer.x - (rect.left + rect.width / 2);
        const dy = pointer.y - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy);
        if (dist < cfg.reach) {
          close = true;
          // Away from the cursor, fading out towards the edge of the reach. Over the tile itself the
          // push shrinks towards its centre, so the tile never jumps from one side to the other.
          const fall = (1 - dist / cfg.reach) ** 2;
          const ux = -dx / Math.max(dist, half);
          const uy = -dy / Math.max(dist, half);
          tx = ux * cfg.push * fall;
          ty = uy * cfg.push * fall;
          tr = ux * cfg.lean * fall;
          hot = Math.abs(dx) <= half + 4 && Math.abs(dy) <= half + 4;
          if (hot) {
            ty -= cfg.lift;
            ts = 1 + cfg.grow;
            // Landing on a tile knocks it into a short rock, turned the way the cursor was moving.
            if (!tile.hot) tile.r.v += cfg.kick * (Math.sign(pointer.dx) || Math.sign(-dx) || 1);
          }
        }
      }
      if (hot !== tile.hot) {
        tile.hot = hot;
        tile.el.classList.toggle("is-hot", hot);
      }

      const tiltZ = close ? cfg.tilt.z : cfg.tilt.zOut;
      for (let n = 0; n < substeps; n += 1) {
        step(tile.x, tx, cfg.move.k, cfg.move.z, h);
        step(tile.y, ty, cfg.move.k, cfg.move.z, h);
        step(tile.r, tr, cfg.tilt.k, tiltZ, h);
        step(tile.s, ts, cfg.size.k, cfg.size.z, h);
      }
      const still = [
        settle(tile.x, tx, 0.02),
        settle(tile.y, ty, 0.02),
        settle(tile.r, tr, 0.02),
        settle(tile.s, ts, 0.0005),
      ].every(Boolean);
      if (!still) moving = true;

      const resting = still && tx === 0 && ty === 0 && tr === 0 && ts === 1;
      const css = resting
        ? ""
        : `translate3d(${tile.x.p.toFixed(2)}px, ${tile.y.p.toFixed(2)}px, 0) ` +
          `rotate(calc(var(--tile-r) + ${tile.r.p.toFixed(2)}deg)) scale(${tile.s.p.toFixed(4)})`;
      if (css !== tile.css) {
        tile.face.style.transform = css;
        tile.css = css;
      }
    });

    if (moving) raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (raf || !shown.matches) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  // Straight back to the CSS rest pose: below 900px (the tiles are hidden) and on every route change.
  function reset() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    pointer.over = false;
    absorbed = false;
    stack.classList.remove("is-absorbed", "is-reversing");
    for (const tile of tiles) {
      for (const c of [tile.x, tile.y, tile.r]) {
        c.p = 0;
        c.v = 0;
      }
      tile.s.p = 1;
      tile.s.v = 0;
      tile.hot = false;
      tile.el.classList.remove("is-hot");
      tile.face.style.transform = "";
      tile.css = "";
    }
  }

  function leave() {
    pointer.over = false;
    wake();
  }

  function track(event) {
    if (hero.classList.contains("is-receded")) {
      if (pointer.over) leave();
      return;
    }
    pointer.dx = pointer.over ? event.clientX - pointer.x : 0;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.over = true;
    wake();
  }

  /* ---------- The headline absorbs the tiles ---------- */

  // How far each tile has to go to reach the middle of the headline. Layout offsets, because a tile's client rect
  // would include the flight it is on, and the headline's its entrance.
  function aim() {
    const x = title.offsetLeft + title.offsetWidth / 2 - layer.offsetLeft;
    const y = title.offsetTop + title.offsetHeight / 2 - layer.offsetTop;
    for (const pull of pulls) {
      pull.style.setProperty("--absorb-x", `${x - pull.offsetLeft - pull.offsetWidth / 2}px`);
      pull.style.setProperty("--absorb-y", `${y - pull.offsetTop - pull.offsetHeight / 2}px`);
    }
  }

  // The heading's own box is wider than its lines, so the pointer is tested against the block the letters fill.
  function onText(x, y) {
    const range = document.createRange();
    const walker = document.createTreeWalker(titleText, NodeFilter.SHOW_TEXT);
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    while (walker.nextNode()) {
      range.selectNodeContents(walker.currentNode);
      const box = range.getBoundingClientRect();
      if (!box.width) continue;
      left = Math.min(left, box.left);
      top = Math.min(top, box.top);
      right = Math.max(right, box.right);
      bottom = Math.max(bottom, box.bottom);
    }
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  function setAbsorbed(on) {
    if (on === absorbed) return;
    absorbed = on;
    stack.classList.toggle("is-reversing", inFlight());
    stack.classList.toggle("is-absorbed", on);
    wake();
  }

  function release() {
    setAbsorbed(false);
  }

  title.addEventListener("pointermove", (event) => {
    const able = canAbsorb.matches && shown.matches && event.pointerType !== "touch" && !hero.classList.contains("is-receded");
    setAbsorbed(able && onText(event.clientX, event.clientY));
  }, { passive: true });
  title.addEventListener("pointerleave", release, { passive: true });
  title.addEventListener("pointercancel", release, { passive: true });
  canAbsorb.addEventListener("change", release);
  // Back at rest: a tile that landed beside a still cursor answers it again.
  layer.addEventListener("transitionend", (event) => {
    if (event.propertyName === "--absorb" && pointer.over) wake();
  });
  // Runs once at the start, then for every new size, language or font.
  const sizes = new ResizeObserver(aim);
  sizes.observe(title);
  sizes.observe(layer);

  // The scroll curtains pin the hero under every later band, so the observer alone keeps reporting it as
  // on screen. Once the next band's top passes the top of the tile layer (or the navbar), none of it shows.
  function covered() {
    if (!nextBand) return false;
    const below = header ? header.getBoundingClientRect().bottom : 0;
    return nextBand.getBoundingClientRect().top <= Math.max(below, layer.getBoundingClientRect().top) + 1;
  }

  function syncFloat() {
    layer.classList.toggle("is-paused", !inView || covered());
  }

  // Passive listeners on the whole hero, since the tiles themselves never receive pointer events. On a
  // touch screen pointerdown lets a tap nudge the tile under it; pointerleave follows the lift of the
  // finger, so the tile settles again.
  hero.addEventListener("pointermove", track, { passive: true });
  hero.addEventListener("pointerdown", track, { passive: true });
  hero.addEventListener("pointerleave", leave, { passive: true });

  // #landing is the scroll container, so it is the observer root. When the landing page is hidden for a
  // dashboard route the layer stops intersecting and the float pauses with it.
  new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1].isIntersecting;
    syncFloat();
  }, { root: landing }).observe(layer);
  landing.addEventListener("scroll", () => {
    syncFloat(); // covered by, or uncovered by, the next band
    if (pointer.over) wake(); // the tiles move under a still cursor while the page scrolls
  }, { passive: true });
  shown.addEventListener("change", () => {
    if (!shown.matches) reset();
  });
  document.addEventListener("shelfai:route", reset);
})();

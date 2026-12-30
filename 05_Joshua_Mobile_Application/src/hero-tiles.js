/* ShelfAI hero tiles: how the four floating product tiles beside the hero headline answer the pointer.
 *
 * index.html holds the tiles, and landing.css places them and runs their idle float (a slow bob and sway
 * on staggered timings). This script adds the hover response. Within 150px a tile drifts away from the
 * cursor and leans; the tile under the cursor also lifts, grows a little, rocks from a small spin kick and
 * shows a deeper shadow (the is-hot class). Every channel (x, y, tilt, scale) is a damped spring, so the
 * tiles ease back to rest on their own once the cursor moves off.
 *
 * When the landing page opens, the tiles wait unseen behind the headline and spring out from there to their places
 * (is-launched on the copy stack).
 *
 * While a mouse is on the text of the headline, the headline absorbs all four tiles; when it leaves, they fly back
 * (is-absorbed on the copy stack; the flight itself is a CSS transition in landing.css). The hover response above
 * rests during a flight. Touch and prefers-reduced-motion leave the tiles where they are.
 *
 * In between, a light runs around the rim of one tile at a time, in a circle around the headline (is-glowing and
 * is-tracing). That is surface only, on layers of its own in landing.css. Its timer stops while the headline is hovered,
 * while the hero is off screen or covered and while the tab is hidden, and later goes on with the next tile.
 *
 * Nothing here takes pointer events: the tiles are pointer-events: none and the listeners on the hero are
 * passive, so the buttons, links and the Visual Demo work exactly as before. The frame loop runs only while
 * a tile is moving; at rest the inline transform is removed and the CSS pose applies again.
 * prefers-reduced-motion keeps the hover response (Windows reports it whenever animations are turned off) with
 * smaller pushes and kicks and heavier damping; launch, absorption, rim light and float are off. The CSS float pauses
 * while the tiles are off-screen or covered by the next band, the same test hero-streaks.js uses. While the scroll has
 * sent the pinned copy into the background (is-receded, set by motion-entry.js) landing.css pauses it too and the cursor
 * is ignored here.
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
  // In ms, from one change to the next. The launch waits for the headline to show, and up to CALM longer for the work
  // of loading the page to finish, which would make the flight stutter. FIRST leaves 5 s after the tiles have settled
  // (0.9 s after a launch or a hover). LIGHT ends as the glint comes home; GAP, between two tiles, and BREATH, after
  // the fourth, include 0.45 s of fading out.
  const BEAT = 320;
  const CALM = 700;
  const FIRST = 5900;
  const LIGHT = 1450;
  const GAP = 3200;
  const BREATH = 8200;
  let absorbed = false;
  let launched = false;
  let glowing = null; // the tile that has the light
  let next = 0;
  let timer = 0; // the one timer: first the launch, then the rim light
  let calm = 0;
  let opened = performance.now();
  let rest = FIRST;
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
  // Round the headline, from the top left down and up again on the right.
  const round = ["cereal", "camera", "shelf", "cart"].map((name) => layer.querySelector(`[data-lp-tile="${name}"] .lp-hero-tile`));
  for (const { face } of tiles) {
    face.insertAdjacentHTML("beforeend", `<svg class="lp-tile-rim">${'<rect pathLength="100"/>'.repeat(5)}</svg>`);
  }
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
    const answers = pointer.over && launched && !absorbed && !inFlight();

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

  // Back to the start: below 900px (the tiles are hidden) and on every route change. Nothing shows until the next launch.
  function reset() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    pointer.over = false;
    stopTimer();
    opened = performance.now();
    rest = FIRST;
    absorbed = false;
    launched = false;
    glow(null);
    next = 0;
    stack.classList.remove("is-absorbed", "is-reversing", "is-launched", "is-entering");
    for (const tile of tiles) {
      for (const c of [tile.x, tile.y, tile.r]) {
        c.p = 0;
        c.v = 0;
      }
      tile.s.p = 1;
      tile.s.v = 0;
      tile.hot = false;
      tile.el.classList.remove("is-hot", "is-tracing");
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
    stack.classList.remove("is-entering");
    syncTimer();
    wake();
  }

  function release() {
    setAbsorbed(false);
  }

  // pointerenter too: a cursor that was there before the page is only announced, it does not move.
  for (const type of ["pointerenter", "pointermove"]) title.addEventListener(type, (event) => {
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

  /* ---------- Launch and rim light ---------- */

  function stopTimer() {
    clearTimeout(timer);
    cancelAnimationFrame(calm);
    timer = 0;
  }

  // Three frames in a row on time mean that the page has settled.
  function awaitCalm() {
    const limit = performance.now() + CALM;
    let before = 0;
    let steady = 0;
    const check = (now) => {
      steady = before && now - before < 25 ? steady + 1 : 0;
      before = now;
      if (steady >= 3 || now > limit) launch();
      else calm = requestAnimationFrame(check);
    };
    calm = requestAnimationFrame(check);
  }

  // Under a cursor that already rests on the headline the tiles stay behind it and leave with the cursor.
  function launch() {
    timer = 0;
    aim();
    launched = true;
    stack.classList.toggle("is-entering", !absorbed);
    stack.classList.add("is-launched");
    syncTimer();
  }

  // is-glowing holds the light, is-tracing the run of the glint. Light that is cut short fades out while its glint runs on.
  function glow(el) {
    if (glowing) glowing.classList.remove("is-glowing");
    glowing = el;
    if (el) el.classList.add("is-glowing", "is-tracing");
  }
  layer.addEventListener("animationend", (event) => {
    if (event.animationName === "lp-tile-trace") event.target.closest(".lp-hero-tile").classList.remove("is-tracing");
  });

  function turn() {
    if (glowing) {
      glow(null);
      rest = next ? GAP : BREATH;
    } else if (hero.classList.contains("is-receded")) {
      rest = GAP; // faded back by the scroll, the tiles sit this one out
    } else {
      glow(round[next]);
      next = (next + 1) % round.length;
      rest = LIGHT;
    }
    timer = setTimeout(turn, rest);
  }

  // The timer is only ever set while none is pending, so nothing can stack up. Whatever stops the light also fades it out,
  // and the next tile waits as long as the first one did.
  function syncTimer() {
    const seen = inView && !document.hidden && shown.matches;
    if (reduceMotion.matches && !launched) {
      launched = true;
      stack.classList.add("is-launched");
    }
    const run = seen && (!launched || (!absorbed && !reduceMotion.matches && !covered()));
    if (run && !timer) timer = launched ? setTimeout(turn, rest) : setTimeout(awaitCalm, Math.max(0, opened + BEAT - performance.now()));
    if (run || !timer) return;
    stopTimer();
    rest = FIRST;
    glow(null);
  }

  // The scroll curtains pin the hero under every later band, so the observer alone keeps reporting it as
  // on screen. Once the next band's top passes the top of the tile layer (or the navbar), none of it shows.
  function covered() {
    if (!nextBand) return false;
    const below = header ? header.getBoundingClientRect().bottom : 0;
    return nextBand.getBoundingClientRect().top <= Math.max(below, layer.getBoundingClientRect().top) + 1;
  }

  function syncFloat() {
    layer.classList.toggle("is-paused", !inView || covered());
    syncTimer();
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
    syncTimer();
  });
  reduceMotion.addEventListener("change", syncTimer);
  document.addEventListener("visibilitychange", syncTimer);
  document.addEventListener("shelfai:route", () => {
    reset();
    syncTimer();
  });
})();

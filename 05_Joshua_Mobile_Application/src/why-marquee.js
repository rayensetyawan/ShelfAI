/* ShelfAI curved marquee: short reasons to use ShelfAI glide right to left just above the "Why ShelfAI" horizon.
 *
 *  - The glowing rim is an arc of one SVG circle. The text path is built from that same circle (same centre, the
 *    radius plus --marquee-lift) in an SVG with the same viewBox and fit, so the two scale together and stay concentric.
 *  - Sizes in landing.css are screen pixels. The artwork scales with the screen, so every resize works out how many
 *    SVG units one pixel is (--marquee-unit) and the type keeps its size and its distance from the rim.
 *  - The phrases come from the markup (data-i18n), repeated until they cover the path plus one whole set. Moving by
 *    exactly one set lands on an identical picture, so the loop has no seam.
 *  - Speed is in pixels per second, so 60 Hz and 144 Hz screens move alike. With prefers-reduced-motion the text
 *    moves slower; it never stops or disappears.
 *  - The loop runs only while the horizon is on screen. The layer takes no pointer events, so the string field under
 *    it keeps reacting to the cursor.
 */
(() => {
  "use strict";

  const landing = document.getElementById("landing");
  const horizon = landing && landing.querySelector(".lp-horizon");
  const layer = horizon && horizon.querySelector(".lp-why-marquee");
  const rim = horizon && horizon.querySelector(".lp-arc-bloom"); // one of the strokes that draw the glowing arc
  if (!layer || !rim) return;

  const SPEED = 36; // px per second
  const SPEED_REDUCED = 20;
  const OVERRUN = 24; // px of path beyond each rail, where the fade already hides the letters

  const arc = rim.ownerSVGElement;
  const path = layer.querySelector("path");
  const run = layer.querySelector("textPath");
  const set = run.firstElementChild; // one set of phrases; copies of it fill the path
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let unit = 1; // SVG units per screen pixel
  let loop = 0; // length of one set in SVG units
  let phase = 0; // how far through the set the loop is, 0 to 1
  let last = 0;
  let raf = 0;

  /** The circle behind the rim, from its "M x1 y A r r 0 0 1 x2 y" path: a chord with both ends at the same height. */
  function rimCircle() {
    const [x1, y, r, , , , , x2] = rim.getAttribute("d").match(/-?[\d.]+/g).map(Number);
    const half = (x2 - x1) / 2;
    return { cx: x1 + half, cy: y + Math.sqrt(r * r - half * half), r };
  }

  /** Length of one set. It has to be measured on a path: there each letter is rounded on its own, which adds up to
   *  more than a pixel and would show as a hop at every wrap. A long straight line lets every letter fit. */
  function setLength() {
    path.setAttribute("d", "M0 0H99999");
    run.setAttribute("startOffset", 0);
    return set.getComputedTextLength();
  }

  function place() {
    run.setAttribute("startOffset", (-phase * loop).toFixed(3));
  }

  function layout() {
    const width = horizon.clientWidth;
    const height = horizon.clientHeight;
    if (!width || !height) return; // a dashboard view is open
    const view = arc.viewBox.baseVal;
    unit = 1 / Math.max(width / view.width, height / view.height); // the arc's fit is "slice"
    layer.style.setProperty("--marquee-unit", unit);
    loop = setLength();

    const { cx, cy, r } = rimCircle();
    const radius = r + parseFloat(getComputedStyle(layer).getPropertyValue("--marquee-lift")) * unit;
    const reach = (horizon.parentElement.clientWidth / 2 + OVERRUN) * unit;
    const angle = Math.asin(Math.min(1, reach / radius));
    const x = radius * Math.sin(angle);
    const y = cy - radius * Math.cos(angle);
    path.setAttribute("d", `M${cx - x} ${y}A${radius} ${radius} 0 0 1 ${cx + x} ${y}`);
    if (!loop) return;

    const copies = 1 + Math.ceil((2 * angle * radius) / loop);
    while (run.childElementCount > copies) run.lastElementChild.remove();
    while (run.childElementCount < copies) run.append(set.cloneNode(true));
    place();
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (loop) {
      phase = (phase + ((reduceMotion.matches ? SPEED_REDUCED : SPEED) * unit * dt) / loop) % 1;
      place();
    }
    raf = requestAnimationFrame(frame);
  }

  function play() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  // The rim is drawn by a light sweep when the horizon first scrolls in (motion-entry.js, 35% visible). The text
  // waits for it. With reduced motion there is no sweep and the text is simply there.
  if (!reduceMotion.matches) layer.classList.add("is-waiting");
  new IntersectionObserver((entries) => {
    const { isIntersecting, intersectionRatio } = entries[entries.length - 1];
    if (intersectionRatio >= 0.35) layer.classList.remove("is-waiting");
    if (isIntersecting) play();
    else pause();
  }, { root: landing, threshold: [0, 0.35] }).observe(horizon);

  new ResizeObserver(layout).observe(horizon);
  document.addEventListener("shelfai:lang", layout);
  if (document.fonts) {
    document.fonts.ready.then(layout);
    document.fonts.addEventListener("loadingdone", layout); // Chinese glyphs arrive in batches after a switch
  }
  layout();
})();

/* ShelfAI robot under the "How it works" step list.
 *
 *  - The active step picks the pose (data-state 1 to 4; landing.css holds the poses and loops). It listens to the
 *    shelfai:lp-step event landing.js already sends and changes nothing in the step cards.
 *  - In step 2 the recoil takes its clock from the camera card's shutter animation, so both snap together.
 *  - The eyes follow a mouse anywhere in the section, clamped inside the visor. Hover makes it happy and wave; a click
 *    or tap makes it hop and show the next tip.
 *  - It stands on the bottom edge of the pinned section: only the click hop lifts the boots, the rest moves above the hips.
 *  - Loops run only while the robot is on screen. With prefers-reduced-motion it is a still robot that changes pose,
 *    lamp colour and text with the step; a click still shows a tip.
 *  - Every text is in the markup under data-i18n, so EN and 中文 switch with the page.
 */
(() => {
  "use strict";

  const how = document.getElementById("lp-how");
  const bot = how && how.querySelector(".lp-bot");
  if (!bot) return;

  const $ = (selector) => bot.querySelector(selector);
  const split = how.querySelector(".lp-split");
  const steps = how.querySelector(".lp-steps");
  const tabs = [...how.querySelectorAll(".lp-step")];
  const descs = [...how.querySelectorAll(".lp-step-desc")];
  const shutter = how.querySelector(".lp-shutter");
  const button = $(".lp-bot-btn");
  const look = $(".bot-look");
  const labels = [...bot.querySelectorAll(".lp-bot-status > span")];
  const tips = [...bot.querySelectorAll(".lp-bot-bubble > span")];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const MAX = 270; // robot height in px
  const MIN = 96; // below this it is hidden instead
  const CHROME = 37; // status pill and gap above the robot
  const ASPECT = 176 / 190; // the SVG viewBox
  const REACH = { x: 5, y: 4 }; // how far the eyes travel, in SVG units
  const CARD = { x: 4, y: -2 }; // where step 2 looks when no mouse is leading

  let state = 0;
  let live = false;
  let waveTimer = 0;
  let tipTimer = 0;
  let tip = -1;
  let snap = [];
  let fitting = null;

  /* ---------- Size: what is left under the step list with its longest description open ---------- */

  function fit() {
    if (!split.clientHeight) return; // the landing is not displayed
    // Heights are only comparable at rest: wait for a description that is still opening or closing.
    const moving = steps.getAnimations({ subtree: true }).filter((a) => a.transitionProperty && a.playState === "running");
    if (moving.length) {
      if (!fitting) fitting = Promise.allSettled(moving.map((a) => a.finished)).then(() => { fitting = null; fit(); });
      return;
    }
    const open = descs.reduce((sum, desc) => sum + desc.offsetHeight, 0);
    const tallest = Math.max(...descs.map((desc) => desc.scrollHeight));
    const size = Math.min(MAX, Math.floor((steps.offsetWidth - 16) / ASPECT), Math.floor(split.clientHeight - (steps.offsetHeight - open + tallest) - CHROME));
    bot.hidden = size < MIN;
    bot.style.setProperty("--bot-size", `${Math.max(size, MIN)}px`);
  }

  /* ---------- One-off moves ---------- */

  function jump(height, duration) {
    if (!live || reduceMotion.matches) return;
    const squash = Math.min(0.07, height / 220);
    $(".bot-hop").animate([
      { transform: "none", easing: "ease-out" },
      { transform: `scale(${1 + squash}, ${1 - squash})`, offset: 0.16, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
      { transform: `translateY(${-height}px) scale(${1 - squash / 2}, ${1 + squash / 2})`, offset: 0.46, easing: "cubic-bezier(0.6, 0, 0.8, 0.4)" },
      { transform: `scale(${1 + squash}, ${1 - squash})`, offset: 0.74, easing: "ease-out" },
      { transform: `translateY(${-height * 0.12}px)`, offset: 0.87, easing: "ease-in" },
      { transform: "none" },
    ], { duration });
    $(".bot-shadow").animate([{ transform: "none" }, { transform: `scale(${1 - height / 60})`, offset: 0.46 }, { transform: "none", offset: 0.74 }, { transform: "none" }], { duration });
  }

  // A new step: the knees give and the upper body dips, boots on the floor.
  function nod() {
    if (!live || reduceMotion.matches) return;
    $(".bot-recoil").animate([
      { transform: "none", easing: "ease-out" },
      { transform: "translateY(4px)", offset: 0.35, easing: "ease-in-out" },
      { transform: "translateY(-1.5px)", offset: 0.7, easing: "ease-in-out" },
      { transform: "none" },
    ], { duration: 460 });
  }

  function wave() {
    if (!live || reduceMotion.matches) return;
    clearTimeout(waveTimer);
    // The right hand is busy in steps 3 (laser) and 4 (chart), so those wave with the left.
    bot.dataset.wave = state >= 3 ? "l" : "r";
    waveTimer = setTimeout(() => { delete bot.dataset.wave; }, 1650);
  }

  /* ---------- Step 2: recoil on the card's shutter press ---------- */

  function stopSnap() {
    for (const animation of snap) animation.cancel();
    snap = [];
  }

  function syncSnap() {
    // The looping one: the shutter's own entrance can still be finishing when the loop starts.
    const lead = live && state === 2 && !reduceMotion.matches && shutter.getAnimations().find((a) => a.effect.getTiming().iterations === Infinity);
    if (!lead) return stopSnap();
    if (snap.length) return;
    const { duration } = lead.effect.getTiming();
    const press = 0.66; // the shutter's press in runCapture(), landing.js
    const options = { duration, iterations: Infinity };
    const still = [{ transform: "none", offset: 0 }, { transform: "none", offset: press + 0.02, easing: "ease-out" }];
    snap = [
      $(".bot-recoil").animate([...still, { transform: "translateX(-1.5px) rotate(-3deg)", offset: press + 0.045, easing: "ease-out" }, { transform: "none", offset: press + 0.13 }, { transform: "none", offset: 1 }], options),
      $(".bot-scan").animate([...still, { transform: "scaleY(0.25)", offset: press + 0.04 }, { transform: "none", offset: press + 0.1 }, { transform: "none", offset: 1 }], options),
    ];
    const mine = snap;
    lead.ready.then(() => { if (snap === mine) for (const animation of mine) animation.startTime = lead.startTime; }, () => {});
  }

  /* ---------- Active step ---------- */

  function setState(next) {
    if (next === state || next < 1) return;
    const first = state === 0;
    state = next;
    clearTimeout(waveTimer);
    delete bot.dataset.wave;
    bot.dataset.state = String(state);
    labels.forEach((label, i) => { label.hidden = i !== state - 1; });
    stopSnap();
    if (!first) nod();
    if (state === 1) wave();
    aim();
  }

  document.addEventListener("shelfai:lp-step", (event) => setState(Number(event.detail.panel.id.slice(-1)) + 1));
  // landing.js marks the card's live loop with data-hiw-stage="3" (and drops it when the loop stops).
  new MutationObserver(syncSnap).observe(how, { attributes: true, attributeFilter: ["data-hiw-stage"] });

  /* ---------- Eyes ---------- */

  const eye = { x: 0, y: 0, toX: 0, toY: 0, frame: 0, last: 0 };
  let mouse = null;
  let idleTimer = 0;

  function aim() {
    const rest = state === 2 ? CARD : { x: 0, y: 0 };
    let { x, y } = rest;
    if (mouse && state !== 3) { // step 3 scans side to side on its own
      const box = button.getBoundingClientRect();
      const dx = mouse.x - (box.left + box.width / 2);
      const dy = mouse.y - (box.top + box.height * 0.3); // the visor's middle
      const far = Math.hypot(dx, dy) || 1;
      const pull = Math.min(1, far / 140);
      x = (dx / far) * pull * REACH.x;
      y = (dy / far) * pull * REACH.y;
    }
    eye.toX = x;
    eye.toY = y;
    if (reduceMotion.matches) {
      eye.x = rest.x;
      eye.y = rest.y;
      look.style.transform = `translate(${eye.x}px, ${eye.y}px)`;
    } else if (!eye.frame) {
      eye.last = performance.now();
      eye.frame = requestAnimationFrame(glance);
    }
  }

  function glance(now) {
    const ease = 1 - Math.exp(-Math.max(0, now - eye.last) / 90); // same speed at 60 and 144 Hz
    eye.last = now;
    eye.x += (eye.toX - eye.x) * ease;
    eye.y += (eye.toY - eye.y) * ease;
    const done = Math.abs(eye.toX - eye.x) + Math.abs(eye.toY - eye.y) < 0.03;
    look.style.transform = `translate(${eye.x.toFixed(2)}px, ${eye.y.toFixed(2)}px)`;
    eye.frame = done ? 0 : requestAnimationFrame(glance);
  }

  function release() {
    clearTimeout(idleTimer);
    mouse = null;
    aim();
  }

  how.addEventListener("pointermove", (event) => {
    if (!live || event.pointerType === "touch" || reduceMotion.matches) return;
    mouse = { x: event.clientX, y: event.clientY };
    clearTimeout(idleTimer);
    idleTimer = setTimeout(release, 3000);
    aim();
  }, { passive: true });
  how.addEventListener("pointerleave", release);

  /* ---------- Hover and click ---------- */

  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch") return;
    bot.classList.add("is-happy");
    wave();
  });
  button.addEventListener("pointerleave", () => bot.classList.remove("is-happy"));

  function say() {
    tips.forEach((line, i) => { line.hidden = i !== tip; });
    bot.classList.add("is-talking");
    tipTimer = setTimeout(() => bot.classList.remove("is-talking", "is-tipping"), 3200);
  }

  button.addEventListener("click", () => {
    tip = (tip + 1) % tips.length;
    clearTimeout(tipTimer);
    bot.classList.add("is-tipping");
    if (!live || reduceMotion.matches) return say();
    // The antenna passes through the bubble's place on the way up, so the tip pops in as the robot comes down.
    bot.classList.remove("is-talking");
    tipTimer = setTimeout(say, 400);
    jump(17, 720);
    $(".bot-spark").animate([
      { opacity: 0, transform: "scale(0.2) rotate(-40deg)" },
      { opacity: 1, transform: "scale(1.15) rotate(0deg)", offset: 0.35 },
      { opacity: 1, transform: "scale(0.9) rotate(12deg)", offset: 0.6 },
      { opacity: 0, transform: "scale(0.2) rotate(50deg)" },
    ], { duration: 760, delay: 120, easing: "ease-out" });
  });

  /* ---------- Lifecycle ---------- */

  function setLive(next) {
    if (next === live) return;
    live = next;
    bot.classList.toggle("is-live", live);
    if (live) {
      if (state === 1) wave();
    } else {
      clearTimeout(waveTimer);
      delete bot.dataset.wave;
      release();
    }
    syncSnap();
  }

  // On screen is not enough: the section stays pinned while the next one slides over it like a curtain, so the robot
  // also rests once that section has climbed past it.
  let onScreen = false;
  let covered = false;
  new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    setLive(onScreen && !covered);
  }).observe(bot);
  if (how.nextElementSibling) {
    // The area reaches far above the screen, so a jump from the page end back here counts as a change too.
    new IntersectionObserver((entries) => {
      covered = entries[entries.length - 1].isIntersecting;
      setLive(onScreen && !covered);
    }, { root: how.parentElement, rootMargin: "99999px 0px -40% 0px" }).observe(how.nextElementSibling);
  }
  reduceMotion.addEventListener("change", () => { release(); syncSnap(); });
  const sizes = new ResizeObserver(fit);
  sizes.observe(split);
  sizes.observe(steps);
  document.addEventListener("shelfai:lang", () => requestAnimationFrame(fit));

  setState(tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true") + 1);
  fit();
})();

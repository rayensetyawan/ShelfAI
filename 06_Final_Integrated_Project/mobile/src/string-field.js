/* ShelfAI string field: interactive vertical strings behind the dark landing bands.
 *
 * A dependency-free Canvas 2D port of the 21st.dev "StringField" behaviour:
 *  - vertical strings spaced by `gap`, each a column of spring nodes;
 *  - the string nearest the pointer leans toward it and turns into a glowing dashed line carrying particles;
 *  - neighbouring strings bend away with a gaussian falloff and catch a softer halo;
 *  - when idle, up to three well-spaced strings light up every 5 to 9 seconds;
 *  - over elements marked [data-calm] the flow eases into slow motion so text stays easy to read.
 *
 * Hosts are elements with [data-string-field]. The canvas never takes pointer events; the pointer is
 * read from the host's <section>. With prefers-reduced-motion, no field is created and the static CSS
 * lines stay. Animation stops when nothing moves, when the band is off-screen, or when the tab is hidden.
 *
 * [data-string-field="hero"] runs the same springs on the hero's curved pinstripes (see VARIANTS). Its resting shape is
 * read from the static SVG it stands in for, so the curves are written down once, in index.html.
 */
(() => {
  "use strict";

  const NODE_SPACING = 8;
  const STIFFNESS = 363;
  const DAMPING = 19.7;
  const MAX_BEND = 7;
  const TAU = Math.PI * 2;

  const DEFAULTS = {
    gap: 22,
    reach: 75,
    push: 12,
    glow: 0.7,
    particles: 10,
    speed: 1,
    ambient: true,
    lineColor: "#ffffff",
    lineOpacity: 0.06,
    color: "#7f9bd1",
    sparkColor: "#f59e0b",
    calmPace: 0.22,
    sparkRate: 0.05,
    beadColor: "", // the dashes of a lit string; `color` if empty
    bloomColor: "", // the bloom around its particles; each one's own colour if empty
    calm: "[data-calm]",
    curves: "", // the static SVG that holds the resting lines; without it the strings are straight, `gap` apart
    cover: "", // an opaque element over the strings; their light dissolves before it reaches its top edge
  };

  // Cool light only, no idle pulses (the hero rests exactly as drawn), and only for a pointer that can hover.
  const VARIANTS = {
    hero: {
      color: "#60a5fa",
      sparkColor: "#ffffff",
      sparkRate: 0.4,
      beadColor: "#ffffff",
      bloomColor: "#60a5fa",
      ambient: false,
      calm: ".lp-h1, .lp-lead, .lp-btn",
      curves: ".lp-sky-lines",
      cover: "[data-lp-demo-main]",
    },
  };
  const COVER_FADE = 90;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const rgba = ([r, g, b], alpha) => `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`;
  const gauss = (distance, width) => Math.exp(-((distance / width) ** 2));
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  const rand = (min, max) => min + Math.random() * (max - min);
  const hexToRgb = (hex) => {
    const n = parseInt(hex.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const canHover = matchMedia("(hover: hover) and (pointer: fine)");
  const landing = document.getElementById("landing");

  function createField(host, options) {
    const o = { ...DEFAULTS, ...options };
    const lineRgb = hexToRgb(o.lineColor);
    const glowRgb = hexToRgb(o.color);
    const sparkRgb = hexToRgb(o.sparkColor);
    const beadRgb = o.beadColor ? hexToRgb(o.beadColor) : glowRgb;
    const bloomRgb = o.bloomColor ? hexToRgb(o.bloomColor) : null;

    const canvas = document.createElement("canvas");
    canvas.className = "lp-strings";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    host.classList.add("has-strings");
    const ctx = canvas.getContext("2d");
    const zone = host.closest("section") || host;
    const curves = o.curves ? host.querySelector(o.curves) : null;
    const cover = o.cover ? zone.querySelector(o.cover) : null;
    const box = curves ? canvas : host; // the curved canvas stands above its host instead of filling it
    // The navbar and the chatbot float over the hero without being part of it, so there the whole page is listened to
    // and localPointer() sets the bounds.
    const source = curves ? document.documentElement : zone;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let nodes = 2;
    let strings = [];
    let client = null; // last pointer position in viewport coordinates
    let pointer = null; // pointer in canvas coordinates, recomputed every frame (the page scrolls)
    let calm = false;
    let pace = 1;
    let flow = 0;
    let time = 0;
    let last = 0;
    let raf = 0;
    let visible = false;
    let ambientTimer = 0;
    let parkTimer = 0;

    function makeParticles() {
      return Array.from({ length: o.particles }, () => ({
        at: Math.random() * H,
        velocity: rand(0.24, 0.6),
        radius: rand(0.7, 2.5),
        phase: rand(0, TAU),
        pulse: rand(2, 7),
        spark: Math.random() < o.sparkRate,
      }));
    }

    // Resting lines as { x, from, flare }: straight down to `from`, then x + flare * t * t with t running 0 to 1 at the
    // foot, which is what the SVG's "V545 q0 227.5 dx 455" draws. Lines hidden by a breakpoint are left out.
    function readCurves() {
      const svg = curves.getBoundingClientRect();
      const { x: left, width, height } = curves.viewBox.baseVal;
      const scale = svg.width / width;
      const shift = Math.round(svg.left) - canvas.getBoundingClientRect().left - left * scale; // browsers snap an SVG's box
      const lines = [];
      for (const path of curves.querySelectorAll("path")) {
        if (getComputedStyle(path).display === "none") continue;
        for (const [, x, from, flare] of path.getAttribute("d").matchAll(/M(\S+) 0V([\d.]+)(?:q0 \S+ (\S+) [\d.]+)?/g)) {
          lines.push({ x: shift + x * scale, from: (from * H) / height, flare: (flare || 0) * scale });
        }
      }
      return lines.sort((a, b) => a.x - b.x);
    }

    function straightLines() {
      const count = Math.max(1, Math.floor(W / o.gap) + 1);
      const x0 = (W - (count - 1) * o.gap) / 2;
      return Array.from({ length: count }, (_, i) => ({ x: x0 + i * o.gap, from: H, flare: 0 }));
    }

    function restX(s, y) {
      if (!s.flare || y <= s.from) return s.x;
      return s.x + s.flare * ((y - s.from) / (H - s.from)) ** 2;
    }

    function pluckedIndex(p) {
      if (!curves) return Math.round((p.x - strings[0].x) / o.gap);
      let best = -1;
      let nearest = strings.length > 1 ? (strings[1].x - strings[0].x) * 0.7 : o.gap; // half a gap, where the flare is widest
      strings.forEach((s, i) => {
        const distance = Math.abs(restX(s, p.y) - p.x);
        if (distance < nearest) [best, nearest] = [i, distance];
      });
      return best;
    }

    function build() {
      W = box.clientWidth;
      H = box.clientHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      nodes = Math.max(2, Math.ceil(H / NODE_SPACING) + 1);
      strings = (curves ? readCurves() : straightLines()).map((line) => ({
        ...line,
        offset: new Float32Array(nodes),
        velocity: new Float32Array(nodes),
        rest: true,
        energy: 0,
        halo: 0,
        haloY: H / 2,
        ambient: 0,
        ambientHold: 0,
        lightY: H / 2,
        particles: makeParticles(),
      }));
      draw();
    }

    // Pinned (sticky) bands stay "intersecting" while the next section slides over them, so the part of
    // the band that is really on screen ends where the following section begins.
    function exposed() {
      const band = zone.getBoundingClientRect();
      const next = zone.nextElementSibling;
      const cover = next ? next.getBoundingClientRect().top : Infinity;
      const floor = landing && landing.contains(host) ? landing.getBoundingClientRect().bottom : window.innerHeight;
      const top = Math.max(band.top, 0);
      const bottom = Math.min(band.bottom, cover, floor);
      return { bottom, open: bottom - top > 1 };
    }

    function localPointer(view) {
      if (!client || client.y > view.bottom) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      // Scale back from the curtain transform so the strings track the cursor exactly.
      const x = ((client.x - rect.left) * W) / rect.width;
      const y = ((client.y - rect.top) * H) / rect.height;
      const margin = o.reach * 2;
      if (x < -margin || x > W + margin || y < -margin || y > H + margin) return null;
      return { x, y };
    }

    function offsetAt(s, y) {
      if (s.rest) return 0;
      const f = clamp(y / NODE_SPACING, 0, nodes - 1);
      const i = Math.floor(f);
      const j = Math.min(nodes - 1, i + 1);
      return s.offset[i] + (s.offset[j] - s.offset[i]) * (f - i);
    }

    function step(dt) {
      pace += ((calm ? o.calmPace : 1) - pace) * ease(3.7, dt);
      flow += dt * pace * o.speed;

      const p = pointer;
      const radius = o.reach;
      const spread = radius * 1.4;
      const inside = p && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H;
      const plucked = inside ? pluckedIndex(p) : -1;
      const substeps = Math.max(1, Math.round(dt * 120));
      const h = dt / substeps;
      const friction = Math.exp(-DAMPING * h);
      const energyRise = 9 * dt;
      const energyDecay = Math.exp(-11.9 * dt);
      const ambientDecay = Math.exp(-0.72 * dt);
      const haloEase = ease(12.5, dt);
      let moving = Boolean(p) || Math.abs(pace - (calm ? o.calmPace : 1)) > 0.01;

      for (let i = 0; i < strings.length; i++) {
        const s = strings[i];
        const isPlucked = i === plucked;
        const away = p ? restX(s, p.y) - p.x : 0;

        // 1. Springs: the plucked string leans toward the pointer, neighbours part around it.
        let bend = 0;
        if (p) {
          bend = isPlucked ? clamp(-away * 0.55, -MAX_BEND, MAX_BEND) : Math.sign(away) * o.push * gauss(away, radius);
          if (Math.abs(bend) < 0.01) bend = 0;
        }
        if (bend || !s.rest) {
          let peak = 0;
          for (let n = 0; n < nodes; n++) {
            const target = bend ? bend * gauss(n * NODE_SPACING - p.y, spread) : 0;
            let off = s.offset[n];
            let vel = s.velocity[n];
            for (let k = 0; k < substeps; k++) {
              vel = (vel + STIFFNESS * (target - off) * h) * friction;
              off += vel * h;
            }
            s.offset[n] = off;
            s.velocity[n] = vel;
            peak = Math.max(peak, Math.abs(off), Math.abs(vel) * 0.05);
          }
          s.rest = !bend && peak < 0.01;
          if (s.rest) {
            s.offset.fill(0);
            s.velocity.fill(0);
          } else {
            moving = true;
          }
        }

        // 2. Light: energy on the plucked string, a halo on its neighbours, ambient pulses when idle.
        if (isPlucked) {
          s.energy = Math.min(1, s.energy + energyRise);
          s.lightY = p.y;
        } else {
          s.energy *= energyDecay;
          if (s.energy < 0.002) s.energy = 0;
        }
        if (s.ambientHold > 0) {
          s.ambientHold -= dt;
          s.ambient += (0.7 - s.ambient) * ease(4, dt);
        } else {
          s.ambient *= ambientDecay;
          if (s.ambient < 0.02) s.ambient = 0; // below this the pulse is no longer drawn
        }
        const haloTarget = inside && !isPlucked ? gauss(away, radius) : 0;
        if (inside) s.haloY = p.y;
        s.halo += (haloTarget - s.halo) * haloEase;
        if (s.halo < 0.004 && !haloTarget) s.halo = 0;

        // 3. Particles flow down the lit string, faster while it is plucked.
        const lit = Math.max(s.energy, s.ambient);
        if (lit > 0.02) {
          const travel = 160 * (1 + s.energy * 2) * pace * o.speed * dt;
          for (const particle of s.particles) {
            particle.at += particle.velocity * travel;
            if (particle.at > H + 8) particle.at -= H + 16;
          }
        }
        if (s.energy || s.ambient || s.halo || s.ambientHold > 0) moving = true;
      }
      return moving;
    }

    function tracePath(s) {
      if (s.rest) {
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.from);
        if (s.flare) ctx.quadraticCurveTo(s.x, (s.from + H) / 2, s.x + s.flare, H);
        return;
      }
      ctx.moveTo(s.x + s.offset[0], 0);
      for (let n = 1; n < nodes; n++) {
        const y = Math.min(H, n * NODE_SPACING);
        ctx.lineTo(restX(s, y) + s.offset[n], y);
      }
    }

    // Where the light on this string has to end: the top of the element that covers it, if one does.
    function lightEnd(s, lid) {
      return lid && s.x > lid.left && s.x < lid.right ? lid.top : Infinity;
    }

    function bandGradient(rgb, y, band, alpha, end) {
      const g = ctx.createLinearGradient(0, y - band, 0, y + band);
      if (end > y + band + COVER_FADE) {
        g.addColorStop(0, rgba(rgb, 0));
        g.addColorStop(0.5, rgba(rgb, alpha));
        g.addColorStop(1, rgba(rgb, 0));
        return g;
      }
      for (let i = 0; i <= 16; i++) {
        const at = i / 16;
        const fade = clamp((end - (y - band + at * band * 2)) / COVER_FADE, 0, 1);
        g.addColorStop(at, rgba(rgb, alpha * (1 - Math.abs(at * 2 - 1)) * fade));
      }
      return g;
    }

    function measureCover() {
      if (!cover) return null;
      const lid = cover.getBoundingClientRect();
      const own = canvas.getBoundingClientRect();
      return { left: lid.left - own.left, right: lid.right - own.left, top: lid.top - own.top };
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1;
      const radius = o.reach;
      const lit = [];

      // Resting and unlit strings share one stroke.
      ctx.beginPath();
      for (const s of strings) {
        const light = Math.max(s.energy, s.ambient);
        if (light < 0.02) tracePath(s);
        else lit.push(s);
      }
      ctx.strokeStyle = rgba(lineRgb, o.lineOpacity);
      ctx.stroke();
      const lid = measureCover();

      // Neighbour halos.
      const haloBand = radius * 2.6;
      for (const s of strings) {
        if (s.halo < 0.02) continue;
        ctx.beginPath();
        tracePath(s);
        ctx.strokeStyle = bandGradient(glowRgb, s.haloY, haloBand, s.halo * o.glow * 0.35, lightEnd(s, lid));
        ctx.stroke();
      }

      // Lit strings: the solid line fades out and a flowing dashed line with particles takes over.
      const band = radius * 2.3;
      for (const s of lit) {
        const light = Math.max(s.energy, s.ambient);
        const end = lightEnd(s, lid);
        ctx.beginPath();
        tracePath(s);
        ctx.setLineDash([]);
        ctx.strokeStyle = rgba(lineRgb, o.lineOpacity * (1 - light));
        ctx.stroke();

        ctx.save();
        ctx.setLineDash([2, 6]);
        ctx.lineDashOffset = -flow * 60;
        ctx.lineWidth = 1.25;
        ctx.shadowBlur = 10;
        ctx.shadowColor = rgba(glowRgb, 0.85 * light);
        ctx.strokeStyle = bandGradient(beadRgb, s.lightY, band, light * o.glow, end);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.shadowBlur = 8;
        for (const particle of s.particles) {
          const pulse = 0.55 + 0.45 * Math.sin(particle.phase + time * particle.pulse);
          const fade = clamp((end - particle.at) / COVER_FADE, 0, 1);
          const alpha = light * gauss(particle.at - s.lightY, band) * pulse * fade;
          if (alpha < 0.02) continue;
          const tone = particle.spark ? sparkRgb : glowRgb;
          ctx.fillStyle = rgba(tone, alpha);
          ctx.shadowColor = rgba(bloomRgb || tone, alpha);
          ctx.beginPath();
          ctx.arc(restX(s, particle.at) + offsetAt(s, particle.at), particle.at, particle.radius * (0.8 + 0.2 * pulse), 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function parkUntilExposed() {
      clearTimeout(parkTimer);
      parkTimer = setTimeout(() => {
        if (!visible) return;
        if (exposed().open) wake();
        else parkUntilExposed();
      }, 300);
    }

    function frame(now) {
      raf = 0;
      const view = exposed();
      if (!view.open) {
        pointer = null;
        parkUntilExposed();
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      time += dt;
      pointer = localPointer(view);
      const moving = step(dt);
      draw();
      if (moving && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (raf || !visible || document.hidden || !strings.length) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function sleep() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(parkTimer);
    }

    function igniteAmbient() {
      if (!strings.length) return;
      const count = 1 + Math.floor(Math.random() * 3);
      const minSpacing = Math.max(4, Math.floor(strings.length / 5));
      const picked = [];
      for (let tries = 0; picked.length < count && tries < 24; tries++) {
        const index = Math.floor(Math.random() * strings.length);
        if (picked.every((other) => Math.abs(other - index) >= minSpacing)) picked.push(index);
      }
      for (const index of picked) {
        const s = strings[index];
        s.ambientHold = 0.8;
        s.lightY = rand(H * 0.2, H * 0.75);
      }
      wake();
    }

    function scheduleAmbient() {
      clearTimeout(ambientTimer);
      if (!o.ambient) return;
      ambientTimer = setTimeout(() => {
        if (visible && !client && !document.hidden && exposed().open) igniteAmbient();
        scheduleAmbient();
      }, rand(5000, 9000));
    }

    const onMove = (event) => {
      if (curves && event.pointerType === "touch") return; // a finger on a hybrid laptop has no hover to follow
      client = { x: event.clientX, y: event.clientY };
      calm = Boolean(event.target instanceof Element && event.target.closest(o.calm));
      wake();
    };
    const onLeave = () => {
      client = null;
      calm = false;
      wake();
    };
    const onRelease = (event) => {
      if (event.pointerType !== "mouse") onLeave();
    };
    const onVisibility = () => (document.hidden ? sleep() : wake());

    source.addEventListener("pointermove", onMove, { passive: true });
    source.addEventListener("pointerdown", onMove, { passive: true });
    source.addEventListener("pointerleave", onLeave, { passive: true });
    source.addEventListener("pointerup", onRelease, { passive: true });
    source.addEventListener("pointercancel", onRelease, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    const resize = new ResizeObserver(() => {
      build();
      wake();
    });
    resize.observe(box);

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) {
          draw();
          wake();
          scheduleAmbient();
        } else {
          sleep();
          clearTimeout(ambientTimer);
        }
      },
      { root: landing && landing.contains(host) ? landing : null }
    );
    io.observe(box);

    build();

    return function destroy() {
      sleep();
      clearTimeout(ambientTimer);
      io.disconnect();
      resize.disconnect();
      source.removeEventListener("pointermove", onMove);
      source.removeEventListener("pointerdown", onMove);
      source.removeEventListener("pointerleave", onLeave);
      source.removeEventListener("pointerup", onRelease);
      source.removeEventListener("pointercancel", onRelease);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.remove();
      host.classList.remove("has-strings");
    };
  }

  const fields = new Map(); // host -> destroy
  function sync() {
    for (const host of document.querySelectorAll("[data-string-field]")) {
      const variant = VARIANTS[host.dataset.stringField];
      const wanted = !reduceMotion.matches && (!variant || canHover.matches);
      if (wanted && !fields.has(host)) fields.set(host, createField(host, variant));
      if (!wanted && fields.has(host)) {
        fields.get(host)();
        fields.delete(host);
      }
    }
  }

  reduceMotion.addEventListener("change", sync);
  canHover.addEventListener("change", sync);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync, { once: true });
  else sync();
})();

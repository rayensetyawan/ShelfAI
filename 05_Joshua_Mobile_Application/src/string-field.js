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
    glow: 0.95,
    particles: 10,
    speed: 1,
    ambient: true,
    lineColor: "#ffffff",
    lineOpacity: 0.06,
    color: "#3b82f6",
    sparkColor: "#f59e0b",
    calmPace: 0.22,
  };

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
  const landing = document.getElementById("landing");

  function createField(host, options) {
    const o = { ...DEFAULTS, ...options };
    const lineRgb = hexToRgb(o.lineColor);
    const glowRgb = hexToRgb(o.color);
    const sparkRgb = hexToRgb(o.sparkColor);

    const canvas = document.createElement("canvas");
    canvas.className = "lp-strings";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    host.classList.add("has-strings");
    const ctx = canvas.getContext("2d");
    const zone = host.closest("section") || host;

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
        spark: Math.random() < 0.05,
      }));
    }

    function build() {
      W = host.clientWidth;
      H = host.clientHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      nodes = Math.max(2, Math.ceil(H / NODE_SPACING) + 1);
      const count = Math.max(1, Math.floor(W / o.gap) + 1);
      const x0 = (W - (count - 1) * o.gap) / 2;
      strings = Array.from({ length: count }, (_, i) => ({
        x: x0 + i * o.gap,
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
      const plucked = inside ? Math.round((p.x - strings[0].x) / o.gap) : -1;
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

        // 1. Springs: the plucked string leans toward the pointer, neighbours part around it.
        let bend = 0;
        if (p) {
          const dx = s.x - p.x;
          bend = isPlucked ? clamp(-dx * 0.55, -MAX_BEND, MAX_BEND) : Math.sign(dx) * o.push * gauss(dx, radius);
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
        const haloTarget = inside && !isPlucked ? gauss(s.x - p.x, radius) : 0;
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
        ctx.lineTo(s.x, H);
        return;
      }
      ctx.moveTo(s.x + s.offset[0], 0);
      for (let n = 1; n < nodes; n++) ctx.lineTo(s.x + s.offset[n], Math.min(H, n * NODE_SPACING));
    }

    function bandGradient(y, band, alpha) {
      const g = ctx.createLinearGradient(0, y - band, 0, y + band);
      g.addColorStop(0, rgba(glowRgb, 0));
      g.addColorStop(0.5, rgba(glowRgb, alpha));
      g.addColorStop(1, rgba(glowRgb, 0));
      return g;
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

      // Neighbour halos.
      const haloBand = radius * 2.6;
      for (const s of strings) {
        if (s.halo < 0.02) continue;
        ctx.beginPath();
        tracePath(s);
        ctx.strokeStyle = bandGradient(s.haloY, haloBand, s.halo * o.glow * 0.35);
        ctx.stroke();
      }

      // Lit strings: the solid line fades out and a flowing dashed line with particles takes over.
      const band = radius * 2.3;
      for (const s of lit) {
        const light = Math.max(s.energy, s.ambient);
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
        ctx.strokeStyle = bandGradient(s.lightY, band, light * o.glow);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.shadowBlur = 8;
        for (const particle of s.particles) {
          const pulse = 0.55 + 0.45 * Math.sin(particle.phase + time * particle.pulse);
          const alpha = light * gauss(particle.at - s.lightY, band) * pulse;
          if (alpha < 0.02) continue;
          const tone = particle.spark ? sparkRgb : glowRgb;
          ctx.fillStyle = rgba(tone, alpha);
          ctx.shadowColor = rgba(tone, alpha);
          ctx.beginPath();
          ctx.arc(s.x + offsetAt(s, particle.at), particle.at, particle.radius * (0.8 + 0.2 * pulse), 0, TAU);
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
      client = { x: event.clientX, y: event.clientY };
      calm = Boolean(event.target instanceof Element && event.target.closest("[data-calm]"));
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

    zone.addEventListener("pointermove", onMove, { passive: true });
    zone.addEventListener("pointerdown", onMove, { passive: true });
    zone.addEventListener("pointerleave", onLeave, { passive: true });
    zone.addEventListener("pointerup", onRelease, { passive: true });
    zone.addEventListener("pointercancel", onRelease, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    const resize = new ResizeObserver(() => {
      build();
      wake();
    });
    resize.observe(host);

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
    io.observe(host);

    build();

    return function destroy() {
      sleep();
      clearTimeout(ambientTimer);
      io.disconnect();
      resize.disconnect();
      zone.removeEventListener("pointermove", onMove);
      zone.removeEventListener("pointerdown", onMove);
      zone.removeEventListener("pointerleave", onLeave);
      zone.removeEventListener("pointerup", onRelease);
      zone.removeEventListener("pointercancel", onRelease);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.remove();
      host.classList.remove("has-strings");
    };
  }

  let destroyers = [];
  function mount() {
    if (destroyers.length || reduceMotion.matches) return;
    destroyers = [...document.querySelectorAll("[data-string-field]")].map((host) => createField(host));
  }
  function unmount() {
    for (const destroy of destroyers) destroy();
    destroyers = [];
  }

  reduceMotion.addEventListener("change", () => (reduceMotion.matches ? unmount() : mount()));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();

/* ============================================================
   Seek & Reveal 寻迹揭示
   隐藏符文集 · 透镜/声呐/扫描 三种揭示模式
   免构建 Vanilla JS · maintainer: EDEN
   ============================================================ */

(function () {
  'use strict';

  // === Config ===
  const GLYPH_POOL = [
    { glyph: '◈', name: 'PRISM CORE' },
    { glyph: '⌘', name: 'SIGNAL KNOT' },
    { glyph: '⊛', name: 'ORBIT SEED' },
    { glyph: '≋', name: 'WAVE THREAD' },
    { glyph: '⟐', name: 'GATE MARK' },
    { glyph: '⏚', name: 'DEPTH CHORD' },
    { glyph: '⊼', name: 'ARC ECHO' },
    { glyph: '❖', name: 'FROST CELL' },
    { glyph: '✦', name: 'NOVA SPARK' },
    { glyph: '⧉', name: 'TWIN VEIL' },
    { glyph: '∮', name: 'LOOP SIGIL' },
    { glyph: '⌬', name: 'RING CODE' }
  ];

  const SCRAMBLE_CHARS = '!<>-_\\/[]{}—=+*^?#$%&@01';
  const TOTAL = 8;

  const THEMES = {
    aurora: { accent: '#7df0c8', rgb: [125, 240, 200], fog: '#070b14' },
    ember:  { accent: '#ffb37a', rgb: [255, 179, 122], fog: '#140a08' },
    abyss:  { accent: '#6aa8ff', rgb: [106, 168, 255], fog: '#050910' },
    orchid: { accent: '#d8a4ff', rgb: [216, 164, 255], fog: '#0d0814' }
  };

  // === DOM Elements ===
  const canvas = document.getElementById('stage-canvas');
  const wrap = document.getElementById('canvas-wrap');
  const ctx = canvas.getContext('2d');
  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');
  const progressLabel = document.getElementById('progress-label');
  const progressFill = document.getElementById('progress-fill');
  const revealCard = document.getElementById('reveal-card');
  const revealGlyph = document.getElementById('reveal-glyph');
  const revealName = document.getElementById('reveal-name');
  const logList = document.getElementById('log-list');
  const logCount = document.getElementById('log-count');
  const hint = document.getElementById('hint');

  // === State ===
  const state = {
    mode: 'lens',
    theme: 'aurora',
    w: 0,
    h: 0,
    dpr: 1,
    time: 0,
    glyphs: [],
    found: 0,
    lens: { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, r: 0, tr: 130 },
    sweep: { x: 0.5, tx: 0.5, v: 0 },
    pings: [],
    particles: [],
    flow: [],
    mouse: { x: -999, y: -999, inside: false },
    revealTimer: null,
    scramble: null,
    hintDismissed: false
  };

  // === Utilities ===
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dist2 = (x1, y1, x2, y2) => (x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2);

  function accent() { return THEMES[state.theme]; }

  function rgba(alpha) {
    const [r, g, b] = accent().rgb;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // === Glyph Field ===
  function spawnGlyphs() {
    const pool = [...GLYPH_POOL].sort(() => Math.random() - 0.5).slice(0, TOTAL);
    const w = state.w || 800;
    const h = state.h || 600;
    state.glyphs = pool.map((item, i) => ({
      ...item,
      x: rand(w * 0.12, w * 0.88),
      y: rand(h * 0.14, h * 0.86),
      id: i + 1,
      phase: rand(0, Math.PI * 2),
      found: false,
      glow: 0,
      sonarGlow: 0,
      capturedAt: 0
    }));
    state.found = 0;
    state.pings = [];
    state.particles = [];
    updateProgress();
  }

  function reshuffle() {
    state.glyphs.forEach((g) => {
      for (let i = 0; i < 14; i++) emitParticle(g.x, g.y, 0.6);
    });
    spawnGlyphs();
    if (!state.hintDismissed) {
      hint.classList.remove('hidden');
      hint.textContent = 'SIGNALS RE-HIDDEN · SEEK AGAIN';
      setTimeout(() => { hint.classList.add('hidden'); state.hintDismissed = true; }, 2600);
    }
  }

  // === Flow Field (ambient dust) ===
  function initFlow() {
    state.flow = [];
    const count = Math.floor(clamp((state.w * state.h) / 16000, 40, 110));
    for (let i = 0; i < count; i++) {
      state.flow.push({
        x: rand(0, state.w),
        y: rand(0, state.h),
        s: rand(0.4, 1.6),
        p: rand(0, Math.PI * 2),
        drift: rand(6, 24)
      });
    }
  }

  // === Particles ===
  function emitParticle(x, y, power) {
    const a = rand(0, Math.PI * 2);
    const sp = rand(40, 240) * power;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 1,
      decay: rand(0.5, 1.4),
      size: rand(1, 3.4)
    });
  }

  function burst(x, y, n, power) {
    for (let i = 0; i < n; i++) emitParticle(x, y, power);
  }

  // === Pings (sonar rings) ===
  function ping(x, y) {
    state.pings.push({ x, y, r: 0, max: Math.max(state.w, state.h) * 0.75, life: 1 });
  }

  // === Capture & Scramble Reveal ===
  function captureGlyph(g) {
    g.found = true;
    g.capturedAt = state.time;
    state.found++;
    burst(g.x, g.y, 34, 1.2);
    updateProgress();
    showRevealCard(g);
    addLog(g);
    if (state.found >= TOTAL) setTimeout(victory, 700);
  }

  function victory() {
    burst(state.w / 2, state.h / 2, 90, 2);
    hint.classList.remove('hidden');
    hint.textContent = 'ALL SIGNALS REVEALED · ↺ TO SEEK AGAIN';
    state.hintDismissed = false;
  }

  function showRevealCard(g) {
    revealGlyph.textContent = g.glyph;
    revealCard.classList.add('show');
    startScramble(revealName, g.name);
    clearTimeout(state.revealTimer);
    state.revealTimer = setTimeout(() => revealCard.classList.remove('show'), 3000);
  }

  function startScramble(el, target) {
    if (state.scramble) cancelAnimationFrame(state.scramble);
    const start = performance.now();
    const dur = 800;
    const tick = (now) => {
      const t = clamp((now - start) / dur, 0, 1);
      const settled = Math.floor(t * target.length);
      let out = '';
      for (let i = 0; i < target.length; i++) {
        out += i < settled || target[i] === ' '
          ? target[i]
          : SCRAMBLE_CHARS[(Math.random() * SCRAMBLE_CHARS.length) | 0];
      }
      el.textContent = out;
      if (t < 1) state.scramble = requestAnimationFrame(tick);
    };
    state.scramble = requestAnimationFrame(tick);
  }

  function addLog(g) {
    const li = document.createElement('li');
    li.className = 'log-item';
    const tag = document.createElement('b');
    tag.textContent = String(g.id).padStart(2, '0');
    li.appendChild(tag);
    li.appendChild(document.createTextNode(`${g.glyph} ${g.name}`));
    logList.prepend(li);
    while (logList.children.length > 8) logList.removeChild(logList.lastChild);
    logCount.textContent = `${state.found} signal${state.found === 1 ? '' : 's'}`;
  }

  function updateProgress() {
    progressLabel.textContent = `FOUND ${state.found} / ${TOTAL}`;
    progressFill.style.width = `${(state.found / TOTAL) * 100}%`;
  }

  // === Fog Layer (destination-out hole) ===
  function drawFog() {
    const { w, h } = state;
    fogCtx.clearRect(0, 0, w, h);
    const fogRGB = accent().fog;
    fogCtx.globalCompositeOperation = 'source-over';
    fogCtx.fillStyle = fogRGB;
    fogCtx.globalAlpha = 0.88;
    fogCtx.fillRect(0, 0, w, h);
    fogCtx.globalAlpha = 1;

    // subtle noise speckle
    fogCtx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 90; i++) {
      fogCtx.fillRect((Math.sin(i * 12.9898 + state.time) * 0.5 + 0.5) * w, (Math.sin(i * 78.233 + state.time * 0.7) * 0.5 + 0.5) * h, 1.4, 1.4);
    }

    // punch holes
    fogCtx.globalCompositeOperation = 'destination-out';
    const lens = state.lens;

    if (state.mode === 'lens' && state.mouse.inside) {
      const grad = fogCtx.createRadialGradient(lens.x, lens.y, 0, lens.x, lens.y, lens.r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.85)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      fogCtx.fillStyle = grad;
      fogCtx.beginPath();
      fogCtx.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2);
      fogCtx.fill();
    }

    if (state.mode === 'sweep') {
      const sx = state.sweep.x * w;
      const bw = w * 0.09;
      const grad = fogCtx.createLinearGradient(sx - bw, 0, sx + bw, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.95)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      fogCtx.fillStyle = grad;
      fogCtx.fillRect(sx - bw, 0, bw * 2, h);
    }

    // sonar pings carve expanding rings
    for (const p of state.pings) {
      const inner = Math.max(0, p.r - 46);
      const grad = fogCtx.createRadialGradient(p.x, p.y, inner, p.x, p.y, p.r);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.75, `rgba(0,0,0,${0.5 * p.life})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      fogCtx.fillStyle = grad;
      fogCtx.beginPath();
      fogCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      fogCtx.fill();
    }

    // captured glyphs keep a permanent soft halo hole
    for (const g of state.glyphs) {
      if (g.found) {
        const grad = fogCtx.createRadialGradient(g.x, g.y, 0, g.x, g.y, 58);
        grad.addColorStop(0, 'rgba(0,0,0,0.55)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        fogCtx.fillStyle = grad;
        fogCtx.beginPath();
        fogCtx.arc(g.x, g.y, 58, 0, Math.PI * 2);
        fogCtx.fill();
      }
    }

    fogCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(fogCanvas, 0, 0, w, h);
  }

  // === Render ===
  function render(dt) {
    const { w, h } = state;
    ctx.clearRect(0, 0, w, h);

    // ambient flow dust
    ctx.save();
    for (const f of state.flow) {
      const fx = f.x + Math.sin(state.time * 0.4 + f.p) * f.drift;
      const fy = f.y + Math.cos(state.time * 0.32 + f.p * 1.7) * f.drift;
      ctx.globalAlpha = 0.1 + 0.1 * Math.sin(state.time + f.p);
      ctx.fillStyle = rgba(1);
      ctx.beginPath();
      ctx.arc(fx, fy, f.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // sonar ping rings
    for (const p of state.pings) {
      ctx.strokeStyle = rgba(0.55 * p.life);
      ctx.lineWidth = 2 * p.life + 0.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // sweep beam glow
    if (state.mode === 'sweep') {
      const sx = state.sweep.x * w;
      const grad = ctx.createLinearGradient(sx - w * 0.09, 0, sx + w * 0.09, 0);
      grad.addColorStop(0, rgba(0));
      grad.addColorStop(0.5, rgba(0.14));
      grad.addColorStop(1, rgba(0));
      ctx.fillStyle = grad;
      ctx.fillRect(sx - w * 0.09, 0, w * 0.18, h);
    }

    // glyphs
    for (const g of state.glyphs) {
      const breathe = 0.5 + 0.5 * Math.sin(state.time * 1.6 + g.phase);
      const lensNear = state.mode === 'lens' && state.mouse.inside && dist2(g.x, g.y, state.lens.x, state.lens.y) < (state.lens.r * 0.95) ** 2;
      const sweepNear = state.mode === 'sweep' && Math.abs(g.x / w - state.sweep.x) < 0.09;
      const excite = clamp(g.glow + (lensNear ? 0.9 : 0) + (sweepNear ? 0.9 : 0), 0, 1);

      ctx.save();
      ctx.translate(g.x, g.y);
      const scale = g.found ? 1.15 : 1 + excite * 0.22 * breathe;
      ctx.scale(scale, scale);

      // halo
      if (excite > 0.02 || g.found) {
        const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 40);
        halo.addColorStop(0, rgba(g.found ? 0.5 : 0.34 * excite));
        halo.addColorStop(1, rgba(0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 40, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = '26px "Share Tech Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = g.found ? accent().accent : rgba(0.4 + 0.6 * excite);
      ctx.shadowColor = rgba(0.8 * Math.max(excite, g.found ? 0.8 : 0));
      ctx.shadowBlur = 12 * Math.max(excite, g.found ? 0.7 : 0);
      ctx.fillText(g.glyph, 0, 0);
      ctx.restore();

      // capture ring for found
      if (g.found) {
        const age = state.time - g.capturedAt;
        if (age < 2.5) {
          ctx.strokeStyle = rgba(clamp(1 - age / 2.5, 0, 1) * 0.7);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(g.x, g.y, 22 + age * 26, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // sonar flash
      if (g.sonarGlow > 0.01) {
        ctx.strokeStyle = rgba(g.sonarGlow);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(g.x, g.y, 16 + (1 - g.sonarGlow) * 30, 0, Math.PI * 2);
        ctx.stroke();
      }

      // decay excitations
      g.glow = Math.max(0, g.glow - dt * 1.4);
      g.sonarGlow = Math.max(0, g.sonarGlow - dt * 0.9);
    }

    // particles
    for (const p of state.particles) {
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = rgba(0.9);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // lens ring cursor
    if (state.mode === 'lens' && state.mouse.inside) {
      const lens = state.lens;
      ctx.strokeStyle = rgba(0.4);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 7]);
      ctx.lineDashOffset = -state.time * 24;
      ctx.beginPath();
      ctx.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba(0.9);
      ctx.beginPath();
      ctx.moveTo(lens.x - 7, lens.y);
      ctx.lineTo(lens.x + 7, lens.y);
      ctx.moveTo(lens.x, lens.y - 7);
      ctx.lineTo(lens.x, lens.y + 7);
      ctx.stroke();
    }

    drawFog();
  }

  // === Physics & Update ===
  function update(dt) {
    // spring-damped lens (stiffness / damping)
    const lens = state.lens;
    const k = 90;
    const c = 14;
    const ax = (lens.tx - lens.x) * k - lens.vx * c;
    const ay = (lens.ty - lens.y) * k - lens.vy * c;
    lens.vx += ax * dt;
    lens.vy += ay * dt;
    lens.x += lens.vx * dt;
    lens.y += lens.vy * dt;
    lens.r += (lens.tr - lens.r) * Math.min(1, dt * 6);

    // sweep spring toward cursor x (or auto-oscillate when idle)
    if (state.mode === 'sweep') {
      if (state.mouse.inside) {
        state.sweep.tx = state.mouse.x / state.w;
      } else {
        state.sweep.tx = 0.5 + 0.42 * Math.sin(state.time * 0.35);
      }
    }
    state.sweep.x += (state.sweep.tx - state.sweep.x) * Math.min(1, dt * 4);

    // sonar pings expansion + glyph excitation
    const speed = 340;
    for (let i = state.pings.length - 1; i >= 0; i--) {
      const p = state.pings[i];
      const prev = p.r;
      p.r += speed * dt;
      p.life = clamp(1 - p.r / p.max, 0, 1);
      for (const g of state.glyphs) {
        const d = Math.sqrt(dist2(g.x, g.y, p.x, p.y));
        if (d > prev && d <= p.r) {
          g.sonarGlow = 1;
          g.glow = Math.max(g.glow, 0.85);
          burst(g.x, g.y, 3, 0.4);
        }
      }
      if (p.life <= 0.01) state.pings.splice(i, 1);
    }

    // particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= (1 - dt * 2.4);
      p.vy *= (1 - dt * 2.4);
      p.life -= dt * p.decay;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  // === Main Loop ===
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;
    update(dt);
    render(dt);
    requestAnimationFrame(loop);
  }

  // === Resize ===
  function resize() {
    const rect = wrap.getBoundingClientRect();
    state.dpr = Math.min(2, window.devicePixelRatio || 1);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = state.w * state.dpr;
    canvas.height = state.h * state.dpr;
    canvas.style.width = `${state.w}px`;
    canvas.style.height = `${state.h}px`;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    fogCanvas.width = state.w;
    fogCanvas.height = state.h;
    initFlow();
    if (!state.glyphs.length) spawnGlyphs();
  }

  // === Interaction ===
  function localPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointermove', (e) => {
    const p = localPos(e);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    state.mouse.inside = true;
    state.lens.tx = p.x;
    state.lens.ty = p.y;
  });

  canvas.addEventListener('pointerleave', () => {
    state.mouse.inside = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    const p = localPos(e);
    if (!state.hintDismissed) {
      hint.classList.add('hidden');
      state.hintDismissed = true;
    }
    if (state.mode === 'sonar') {
      ping(p.x, p.y);
      return;
    }
    // lens / sweep: capture nearest excited glyph in range
    const grabR = state.mode === 'lens' ? state.lens.r * 0.7 : state.w * 0.14;
    let best = null;
    let bestD = Infinity;
    for (const g of state.glyphs) {
      if (g.found) continue;
      const d = Math.sqrt(dist2(g.x, g.y, p.x, p.y));
      if (d < grabR && d < bestD) { best = g; bestD = d; }
    }
    if (best) {
      captureGlyph(best);
    } else {
      burst(p.x, p.y, 8, 0.5);
      if (state.mode === 'lens') {
        state.lens.tr = 130;
      }
    }
  });

  // wheel adjusts lens radius
  canvas.addEventListener('wheel', (e) => {
    if (state.mode !== 'lens') return;
    e.preventDefault();
    state.lens.tr = clamp(state.lens.tr - e.deltaY * 0.25, 60, 260);
  }, { passive: false });

  // mode switch
  document.getElementById('mode-group').addEventListener('click', (e) => {
    const btn = e.target.closest('.mode-btn');
    if (!btn) return;
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
    state.mode = btn.dataset.mode;
    hint.classList.remove('hidden');
    state.hintDismissed = false;
    const msg = {
      lens: 'MOVE THE LENS · SCROLL TO RESIZE · CLICK TO CAPTURE',
      sonar: 'CLICK TO PING · SIGNALS FLASH AS RINGS PASS',
      sweep: 'GUIDE THE SWEEP · CLICK TO CAPTURE'
    }[state.mode];
    hint.textContent = msg;
    setTimeout(() => { hint.classList.add('hidden'); state.hintDismissed = true; }, 3200);
  });

  // theme switch
  document.getElementById('theme-dots').addEventListener('click', (e) => {
    const dot = e.target.closest('.theme-dot');
    if (!dot) return;
    document.querySelectorAll('.theme-dot').forEach((d) => d.classList.toggle('active', d === dot));
    state.theme = dot.dataset.theme;
    document.body.dataset.theme = state.theme;
    burst(state.lens.x, state.lens.y, 18, 0.8);
  });

  document.getElementById('btn-reshuffle').addEventListener('click', reshuffle);

  window.addEventListener('resize', resize);

  // === Boot ===
  resize();
  spawnGlyphs();
  setTimeout(() => { hint.classList.add('hidden'); state.hintDismissed = true; }, 4200);
  requestAnimationFrame(loop);
})();

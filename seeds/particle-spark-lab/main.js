/* ==========================================================================
   Particle Spark Lab · 粒子火花实验室
   Vanilla JS 交互逻辑：粒子物理、光标力场、蓄力迸发、乱码揭示、主题切换
   ========================================================================== */

(function () {
  'use strict';

  // === DOM Elements =========================================================

  const canvas = document.getElementById('spark-canvas');
  const ctx = canvas.getContext('2d');
  const halo = document.getElementById('cursor-halo');
  const statParticles = document.getElementById('stat-particles');
  const statBursts = document.getElementById('stat-bursts');
  const energySlider = document.getElementById('energy-slider');
  const energyValue = document.getElementById('energy-value');
  const trailSlider = document.getElementById('trail-slider');
  const trailValue = document.getElementById('trail-value');
  const modeGroup = document.getElementById('mode-group');
  const fieldGroup = document.getElementById('field-group');
  const themeDots = document.getElementById('theme-dots');
  const btnCascade = document.getElementById('btn-cascade');
  const btnClear = document.getElementById('btn-clear');
  const scrambleTitle = document.querySelector('.scramble-title');

  // === State ================================================================

  const state = {
    mode: 'burst',        // burst | orbit | flow | vortex
    field: 'repel',       // attract | repel | none
    energy: 1,
    trail: 0.86,
    particles: [],
    shockwaves: [],
    bursts: 0,
    mouse: { x: -9999, y: -9999, px: -9999, py: -9999, vx: 0, vy: 0 },
    holding: false,
    holdStart: 0,
    W: 0,
    H: 0,
    dpr: 1,
    theme: 'plasma'
  };

  const THEME_COLORS = {
    plasma: ['#ff5c8a', '#8b5cf6', '#38bdf8', '#ffd166'],
    aurora: ['#3ddc97', '#2af5e0', '#6c9bff', '#a7f3d0'],
    ember:  ['#ff9f43', '#ff5e57', '#ffd166', '#ff7f50'],
    cyber:  ['#6c9bff', '#a78bfa', '#22d3ee', '#e0e7ff']
  };

  const MAX_PARTICLES = 2600;

  // === Utils ================================================================

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function themeColors() { return THEME_COLORS[state.theme] || THEME_COLORS.plasma; }

  // 低成本伪 Simplex：正弦叠加噪声，足够驱动流场
  function noise2D(x, y, t) {
    return (
      Math.sin(x * 0.011 + t * 0.6) * Math.cos(y * 0.013 - t * 0.4) +
      Math.sin((x + y) * 0.006 + t * 0.9) * 0.6
    );
  }

  // === Resize ===============================================================

  function resize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.W = window.innerWidth;
    state.H = window.innerHeight;
    canvas.width = state.W * state.dpr;
    canvas.height = state.H * state.dpr;
    canvas.style.width = state.W + 'px';
    canvas.style.height = state.H + 'px';
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // === Particle Factory =====================================================

  function spawnParticle(x, y, opts) {
    if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
    const colors = themeColors();
    const speed = (opts.speed || rand(1.5, 6)) * state.energy;
    const angle = opts.angle !== undefined ? opts.angle : rand(0, Math.PI * 2);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      decay: rand(0.004, 0.014),
      size: rand(0.6, 2.6),
      hue: pick(colors),
      hue2: pick(colors),
      seed: rand(0, 100),
      orbitR: rand(60, 240),
      orbitA: angle,
      orbitS: rand(0.4, 1.6)
    });
  }

  function burst(x, y, count, power) {
    const colors = themeColors();
    for (let i = 0; i < count; i++) {
      // 螺旋迸射：主角度 + 黄金角扰动，产生银河旋臂感
      const angle = (i / count) * Math.PI * 2 + rand(-0.25, 0.25);
      spawnParticle(x, y, {
        angle,
        speed: rand(2, 9) * power
      });
    }
    state.shockwaves.push({ x, y, r: 0, max: 140 * power, alpha: 0.55 });
    state.bursts++;
    statBursts.textContent = state.bursts;
    spawnRingSparks(x, y, colors);
  }

  function spawnRingSparks(x, y) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      state.particles.push({
        x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14,
        vx: Math.cos(a) * 2.4, vy: Math.sin(a) * 2.4,
        life: 1, decay: rand(0.02, 0.04), size: rand(1.4, 2.2),
        hue: themeColors()[0], hue2: '#fff', seed: rand(0, 100),
        orbitR: 0, orbitA: 0, orbitS: 1
      });
    }
  }

  // === Ambient Emitter（环境火花持续飘生） ==================================

  let ambientAcc = 0;
  function emitAmbient(dt) {
    ambientAcc += dt;
    const interval = state.mode === 'flow' ? 16 : 26;
    while (ambientAcc > interval) {
      ambientAcc -= interval;
      const edge = (Math.random() * 4) | 0;
      let x, y;
      if (edge === 0) { x = rand(0, state.W); y = -10; }
      else if (edge === 1) { x = state.W + 10; y = rand(0, state.H); }
      else if (edge === 2) { x = rand(0, state.W); y = state.H + 10; }
      else { x = -10; y = rand(0, state.H); }
      spawnParticle(x, y, { speed: rand(0.4, 1.6) });
    }
  }

  // === Physics Update =======================================================

  function updateParticle(p, i, dt, t) {
    // 光标力场
    if (state.field !== 'none') {
      const dx = p.x - state.mouse.x;
      const dy = p.y - state.mouse.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < 22500 && distSq > 0.01) {
        const dist = Math.sqrt(distSq);
        const falloff = 1 - dist / 150;
        const strength = (state.field === 'repel' ? 1 : -1) * falloff * 0.45;
        p.vx += (dx / dist) * strength * state.energy;
        p.vy += (dy / dist) * strength * state.energy;
      }
    }

    // 模式驱动
    switch (state.mode) {
      case 'orbit': {
        // 围绕屏幕中心的微轨道漂移
        const cx = state.W / 2, cy = state.H / 2;
        const ox = p.x - cx, oy = p.y - cy;
        const r = Math.sqrt(ox * ox + oy * oy) || 1;
        p.vx += (-oy / r) * 0.06 * p.orbitS;
        p.vy += (ox / r) * 0.06 * p.orbitS;
        // 轻微向心，防止全员飞散
        p.vx += (-ox / r) * 0.012;
        p.vy += (-oy / r) * 0.012;
        break;
      }
      case 'flow': {
        const n = noise2D(p.x, p.y, t);
        const n2 = noise2D(p.x + 100, p.y - 100, t * 1.2);
        p.vx += Math.cos(n * 2.2) * 0.07 + n2 * 0.02;
        p.vy += Math.sin(n * 2.2) * 0.07 + n * 0.015;
        break;
      }
      case 'vortex': {
        const dx = p.x - state.W / 2, dy = p.y - state.H / 2;
        const r = Math.sqrt(dx * dx + dy * dy) || 1;
        const tang = 0.09;
        p.vx += (-dy / r) * tang - (dx / r) * 0.02;
        p.vy += (dx / r) * tang - (dy / r) * 0.02;
        break;
      }
      // burst：纯惯性 + 轻微重力
      default:
        p.vy += 0.012 * state.energy;
    }

    // 阻尼
    p.vx *= 0.985;
    p.vy *= 0.985;

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= p.decay * dt * (1 / state.energy);

    // 出界回收
    if (p.x < -60 || p.x > state.W + 60 || p.y < -60 || p.y > state.H + 60 || p.life <= 0) {
      state.particles.splice(i, 1);
    }
  }

  // === Render ===============================================================

  function render(t) {
    // 拖影：半透明覆盖而非 clearRect
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(7, 7, 13, ${1 - state.trail})`;
    ctx.fillRect(0, 0, state.W, state.H);

    ctx.globalCompositeOperation = 'lighter';

    // 冲击波环
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const w = state.shockwaves[i];
      w.r += (w.max - w.r) * 0.08 + 1.5;
      w.alpha *= 0.94;
      if (w.alpha < 0.01) { state.shockwaves.splice(i, 1); continue; }
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${w.alpha})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 粒子（两点连线形成微光轨迹）
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const twinkle = 0.6 + 0.4 * Math.sin(t * 0.004 + p.seed);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6);
      ctx.strokeStyle = p.hue;
      ctx.globalAlpha = clamp(p.life, 0, 1) * twinkle;
      ctx.lineWidth = p.size;
      ctx.lineCap = 'round';
      ctx.stroke();

      // 核心亮点
      if (p.size > 1.6) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = p.hue2;
        ctx.globalAlpha = clamp(p.life, 0, 1) * 0.85 * twinkle;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // === Main Loop ============================================================

  let lastTime = performance.now();
  function loop(now) {
    const dt = clamp((now - lastTime) / 16.667, 0.25, 3);
    lastTime = now;

    // 蓄力：按住期间持续注入火花
    if (state.holding) {
      const held = (now - state.holdStart) / 1000;
      const power = clamp(held / 1.6, 0.2, 1);
      if (Math.random() < 0.4 * power) {
        spawnParticle(state.mouse.x + rand(-8, 8), state.mouse.y + rand(-8, 8), {
          speed: rand(1, 3) * power
        });
      }
    }

    emitAmbient(dt);

    // 更新鼠标速度（供惯性使用）
    state.mouse.vx = (state.mouse.x - state.mouse.px) * 0.5;
    state.mouse.vy = (state.mouse.y - state.mouse.py) * 0.5;
    state.mouse.px = state.mouse.x;
    state.mouse.py = state.mouse.y;

    for (let i = state.particles.length - 1; i >= 0; i--) {
      updateParticle(state.particles[i], i, dt, now);
    }

    statParticles.textContent = state.particles.length;
    render(now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // === Pointer Interaction ==================================================

  window.addEventListener('pointermove', (e) => {
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
    halo.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;

    // 光标划动时甩出微量火花尾迹
    const speed = Math.hypot(state.mouse.vx, state.mouse.vy);
    if (speed > 2.5 && Math.random() < 0.3) {
      spawnParticle(state.mouse.x, state.mouse.y, { speed: rand(0.4, 1.2) });
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    state.holding = true;
    state.holdStart = performance.now();
    halo.classList.add('charging');
  });

  window.addEventListener('pointerup', (e) => {
    if (!state.holding) return;
    state.holding = false;
    halo.classList.remove('charging');
    const held = (performance.now() - state.holdStart) / 1000;
    const power = clamp(0.5 + held * 1.2, 0.5, 2.2);
    burst(e.clientX, e.clientY, Math.round(60 * power), power);
  });

  // === Console Bindings =====================================================

  function bindSegGroup(group, attr, key) {
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      group.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state[key] = btn.dataset[attr];
      // 切换模式时给中心一次全场小脉冲，增强模式切换的仪式感
      burst(state.W / 2, state.H / 2, 24, 0.6);
    });
  }
  bindSegGroup(modeGroup, 'mode', 'mode');
  bindSegGroup(fieldGroup, 'field', 'field');

  energySlider.addEventListener('input', () => {
    state.energy = parseFloat(energySlider.value);
    energyValue.textContent = state.energy.toFixed(1) + '×';
  });

  trailSlider.addEventListener('input', () => {
    state.trail = parseFloat(trailSlider.value);
    trailValue.textContent = state.trail.toFixed(2);
  });

  themeDots.addEventListener('click', (e) => {
    const dot = e.target.closest('.theme-dot');
    if (!dot) return;
    themeDots.querySelectorAll('.theme-dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    state.theme = dot.dataset.theme;
    document.body.dataset.theme = state.theme;
    // 主题切换时全场火花重新染色：向每颗粒子注入新色
    const colors = themeColors();
    state.particles.forEach((p) => { p.hue = pick(colors); p.hue2 = pick(colors); });
    burst(state.W / 2, state.H / 2, 30, 0.8);
  });

  btnCascade.addEventListener('click', () => {
    // 级联礼花：随机多点延迟迸发
    const count = 6;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        burst(rand(state.W * 0.15, state.W * 0.85), rand(state.H * 0.15, state.H * 0.85), 80, rand(0.8, 1.5));
      }, i * 130);
    }
  });

  btnClear.addEventListener('click', () => {
    // 清空：所有粒子获得向外的逃生速度，视觉上"散场"而非瞬间消失
    state.particles.forEach((p) => {
      const dx = p.x - state.W / 2, dy = p.y - state.H / 2;
      const r = Math.sqrt(dx * dx + dy * dy) || 1;
      p.vx = (dx / r) * rand(8, 16);
      p.vy = (dy / r) * rand(8, 16);
      p.decay = rand(0.04, 0.08);
    });
  });

  // === Scramble Reveal（标题乱码揭示） =======================================

  const GLYPHS = '✦✧⋆∘◌◍◉✸✹ABCDEFGHKMNPRSTUVXYZ012456789#%&@$';
  function scrambleReveal(el) {
    const text = el.dataset.text;
    const duration = 900;
    const start = performance.now();
    function tick(now) {
      const progress = clamp((now - start) / duration, 0, 1);
      const revealed = Math.floor(progress * text.length);
      let out = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ') { out += ' '; continue; }
        out += i < revealed ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (progress < 1) requestAnimationFrame(tick);
      else el.textContent = text;
    }
    requestAnimationFrame(tick);
  }
  scrambleReveal(scrambleTitle);
  // 点击标题可重复触发揭示
  scrambleTitle.addEventListener('click', () => scrambleReveal(scrambleTitle));

})();

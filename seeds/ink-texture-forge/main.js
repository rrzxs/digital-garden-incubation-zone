/* ==========================================================================
   Ink Texture Forge · 墨纹锻造炉
   边缘行者扩散算法 (Edge-Walker Diffusion) 驱动的生成式墨纹锻造工作台
   ========================================================================== */

(() => {
  'use strict';

  // ==========================================================================
  // === Simplex Noise (3D, Gustavson port) ===================================
  // ==========================================================================

  const Noise = (() => {
    const grad3 = [
      [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
      [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
      [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]
    ];
    const p = new Uint8Array(256);
    const perm = new Uint8Array(512);
    const seedInit = (seed) => {
      let s = seed >>> 0;
      const rand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < 256; i++) p[i] = i;
      for (let i = 255; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [p[i], p[j]] = [p[j], p[i]];
      }
      for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    };
    seedInit(1337);
    const dot = (g, x, y, z) => g[0] * x + g[1] * y + g[2] * z;
    const lerp = (a, b, t) => a + t * (b - a);
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const noise3 = (x, y, z) => {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
      x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
      const u = fade(x), v = fade(y), w = fade(z);
      const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
      const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
      return lerp(
        lerp(
          lerp(dot(grad3[perm[AA] % 12], x, y, z), dot(grad3[perm[BA] % 12], x - 1, y, z), u),
          lerp(dot(grad3[perm[AB] % 12], x, y - 1, z), dot(grad3[perm[BB] % 12], x - 1, y - 1, z), u),
          v
        ),
        lerp(
          lerp(dot(grad3[perm[AA + 1] % 12], x, y, z - 1), dot(grad3[perm[BA + 1] % 12], x - 1, y, z - 1), u),
          lerp(dot(grad3[perm[AB + 1] % 12], x, y - 1, z - 1), dot(grad3[perm[BB + 1] % 12], x - 1, y - 1, z - 1), u),
          v
        ),
        w
      );
    };
    return { noise3 };
  })();

  // ==========================================================================
  // === DOM Elements =========================================================
  // ==========================================================================

  const frame = document.getElementById('paper-frame');
  const paper = document.getElementById('paper');
  const fxCanvas = document.getElementById('fx');
  const inkCtx = paper.getContext('2d');
  const fx = fxCanvas.getContext('2d');
  const emptyHint = document.getElementById('paper-empty');
  const wash = document.getElementById('paper-wash');
  const cursorOrb = document.getElementById('cursor-orb');
  const toastEl = document.getElementById('toast');

  const tmWalkers = document.getElementById('tm-walkers');
  const tmDrops = document.getElementById('tm-drops');
  const tmCoverage = document.getElementById('tm-coverage');
  const footMode = document.getElementById('foot-mode');

  const modeGrid = document.getElementById('mode-grid');
  const paletteRow = document.getElementById('palette-row');

  const sliders = {
    spread: { el: document.getElementById('sl-spread'), val: document.getElementById('sv-spread') },
    grain: { el: document.getElementById('sl-grain'), val: document.getElementById('sv-grain') },
    flow: { el: document.getElementById('sl-flow'), val: document.getElementById('sv-flow') },
    wet: { el: document.getElementById('sl-wet'), val: document.getElementById('sv-wet') }
  };

  const btnSplash = document.getElementById('btn-splash');
  const btnClear = document.getElementById('btn-clear');
  const btnExport = document.getElementById('btn-export');

  // ==========================================================================
  // === 墨色氛围配置 ==========================================================
  // ==========================================================================

  const PALETTES = [
    {
      id: 'sumi', name: '墨玄',
      inks: ['#1c1922', '#37324a', '#55506b', '#726c88'],
      paper: '#efe9dc',
      accent: '#8f86a8',
      blobs: ['#3a3350', '#22283c', '#191b2a', '#34204a']
    },
    {
      id: 'indigo', name: '靛青',
      inks: ['#16283f', '#1d3a5f', '#2a5586', '#40729e'],
      paper: '#e9edea',
      accent: '#6f9ac2',
      blobs: ['#1e3a5c', '#16324a', '#101d2c', '#1f4468']
    },
    {
      id: 'vermilion', name: '朱砂',
      inks: ['#5a1616', '#7d2418', '#a03a1c', '#c05a28'],
      paper: '#f2e9dd',
      accent: '#cf7a4e',
      blobs: ['#5c2a1c', '#4a1e24', '#2c1620', '#6e3418']
    },
    {
      id: 'jade', name: '松绿',
      inks: ['#14342b', '#1d4a3a', '#2a6650', '#3d8266'],
      paper: '#e9eee6',
      accent: '#6fb393',
      blobs: ['#1d4a3c', '#153a2e', '#0f241f', '#205846']
    }
  ];

  const MODES = ['blot', 'brush', 'bleed', 'blow'];
  const MODE_NAMES = { blot: 'BLOT', brush: 'BRUSH', bleed: 'BLEED', blow: 'BLOW' };

  // ==========================================================================
  // === 全局状态 ==============================================================
  // ==========================================================================

  const state = {
    mode: 'blot',
    paletteIndex: 0,
    spread: 1.1,
    grain: 1.0,
    flow: 0.8,
    wet: 0.55,
    drops: 0,
    pointer: { x: -999, y: -999, inside: false, down: false },
    orb: { x: -999, y: -999 },
    strokeLast: null,
    hasInk: false
  };

  const MAX_WALKERS = 3600;
  const walkers = [];
  const ripples = [];
  const droplets = [];
  let W = 0, H = 0, DPR = 1;
  let time = 0;
  let frameCount = 0;

  // 覆盖率采样缓冲
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = 64; sampleCanvas.height = 64;
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  // ==========================================================================
  // === 画布尺寸 ==============================================================
  // ==========================================================================

  function resize() {
    const rect = frame.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    for (const cv of [paper, fxCanvas]) {
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
    }
    inkCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  window.addEventListener('resize', resize);

  // ==========================================================================
  // === 工具函数 ==============================================================
  // ==========================================================================

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function pickInk() {
    const palette = PALETTES[state.paletteIndex];
    return palette.inks[Math.floor(Math.random() * palette.inks.length)];
  }

  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // ==========================================================================
  // === 墨行者 (Walkers) ======================================================
  // ==========================================================================

  function spawnWalker(x, y, angle, opts = {}) {
    if (walkers.length >= MAX_WALKERS) walkers.shift();
    const mode = state.mode;
    const wet = state.wet;
    const speedBase = opts.speed ?? rand(0.4, 1.4) * state.spread;
    walkers.push({
      x, y,
      angle,
      speed: mode === 'bleed' ? speedBase * 0.45 : speedBase,
      age: 0,
      life: opts.life ?? (mode === 'bleed' ? rand(140, 240) : rand(50, 130)) * (0.6 + wet * 0.8),
      size: opts.size ?? rand(1.4, 3.6) * state.grain,
      color: opts.color || pickInk(),
      depth: opts.depth ?? 0,
      bias: opts.bias ?? null
    });
  }

  // 落墨：实心墨核 + 放射边缘行者
  function dropBlot(x, y, scale = 1) {
    const palette = PALETTES[state.paletteIndex];
    const core = palette.inks[0];
    const rgb = hexToRgb(core);
    const r = rand(9, 17) * scale * (0.7 + state.wet * 0.6);

    // 墨核（多层低透明度圆叠出浓淡）
    for (let i = 0; i < 5; i++) {
      const rr = r * (1 - i * 0.13);
      inkCtx.beginPath();
      inkCtx.arc(x + rand(-1, 1), y + rand(-1, 1), rr, 0, Math.PI * 2);
      inkCtx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${0.14 + i * 0.05})`;
      inkCtx.fill();
    }

    // 放射边缘行者
    const count = Math.round(rand(26, 40) * scale);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.14, 0.14);
      spawnWalker(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, a, {
        speed: rand(0.8, 1.8) * scale
      });
    }

    state.drops++;
    state.hasInk = true;
    emptyHint.classList.add('hidden');
    triggerWash(x, y);
  }

  // 运笔：沿拖拽轨迹播撒方向偏置的行者
  function strokeSegment(x0, y0, x1, y1, speed) {
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;
    const dir = Math.atan2(dy, dx);
    const wetSize = clamp(9 - speed * 0.045, 2.2, 9) * state.grain * 0.55;
    const steps = clamp(dist / 4, 1, 14);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x0 + dx * t, py = y0 + dy * t;
      const jitter = rand(-0.5, 0.5);
      spawnWalker(px, py, dir + Math.PI / 2 * jitter * 2, {
        speed: clamp(0.5 + speed * 0.004, 0.5, 2.6),
        size: wetSize * rand(0.6, 1.3),
        bias: dir,
        life: rand(30, 80)
      });
      if (Math.random() < 0.3) {
        spawnWalker(px, py, dir + rand(-0.4, 0.4), { size: wetSize * 0.5, life: rand(20, 50) });
      }
    }

    state.hasInk = true;
    emptyHint.classList.add('hidden');
  }

  // 晕染：慢速长寿命大范围水痕
  function dropBleed(x, y) {
    const count = Math.round(20 + state.wet * 26);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      spawnWalker(x + rand(-6, 6), y + rand(-6, 6), a, {
        size: rand(2.5, 5.5) * state.grain,
        life: rand(160, 300)
      });
    }
    const rgb = hexToRgb(PALETTES[state.paletteIndex].inks[1]);
    for (let i = 0; i < 3; i++) {
      inkCtx.beginPath();
      inkCtx.arc(x, y, rand(8, 16) * (0.6 + state.wet), 0, Math.PI * 2);
      inkCtx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.05)`;
      inkCtx.fill();
    }
    state.drops++;
    state.hasInk = true;
    emptyHint.classList.add('hidden');
    triggerWash(x, y);
  }

  // 吹墨：注入一阵定向气流行者
  function puffBlow(x, y) {
    const dir = rand(0, Math.PI * 2);
    for (let i = 0; i < 46; i++) {
      const a = dir + rand(-0.7, 0.7);
      spawnWalker(x, y, a, { speed: rand(2, 4.4) * state.spread, life: rand(40, 110) });
    }
    ripples.push({ x, y, r: 4, max: rand(70, 110), a: 0.5, hue: PALETTES[state.paletteIndex].accent });
    state.drops++;
    state.hasInk = true;
    emptyHint.classList.add('hidden');
    triggerWash(x, y);
  }

  // ==========================================================================
  // === 行者物理更新 ==========================================================
  // ==========================================================================

  function updateWalkers(dt) {
    const flowAmt = state.flow;
    const nf = 0.006;
    const pointer = state.pointer;

    for (let i = walkers.length - 1; i >= 0; i--) {
      const w = walkers[i];
      w.age += dt;

      if (w.age >= w.life || w.x < -20 || w.x > W + 20 || w.y < -20 || w.y > H + 20) {
        walkers.splice(i, 1);
        continue;
      }

      // 噪声湍流转向
      const n = Noise.noise3(w.x * nf, w.y * nf, time * 0.35 + w.depth * 0.37);
      w.angle += n * 0.55;

      // 运笔方向偏置（衰减）
      if (w.bias !== null) {
        let d = w.bias - w.angle;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        w.angle += d * 0.12 * (1 - w.age / w.life);
      }

      // 全局流场（吹墨模式增强）
      if (flowAmt > 0.01) {
        const fa = Noise.noise3(w.y * 0.003, w.x * 0.003, time * 0.22) * Math.PI * 2;
        const fStrength = flowAmt * (state.mode === 'blow' ? 0.85 : 0.3);
        w.angle += Math.sin(fa - w.angle) * fStrength * 0.3;
      }

      // 光标搅动力场（涡旋 + 缓慢排开）
      if (pointer.inside) {
        const dx = w.x - pointer.x, dy = w.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        const R = 92;
        if (d2 < R * R && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const f = (1 - d / R);
          const swirl = Math.atan2(dy, dx) + Math.PI / 2;
          w.angle += Math.sin(swirl - w.angle) * f * 0.5;
          w.x += (dx / d) * f * 1.5;
          w.y += (dy / d) * f * 1.5;
        }
      }

      // 位移
      const damp = 1 - (w.age / w.life) * 0.55;
      w.x += Math.cos(w.angle) * w.speed * damp * dt * 0.9;
      w.y += Math.sin(w.angle) * w.speed * damp * dt * 0.9;

      // 分形分叉：年轻行者有概率分裂
      const lifeRatio = w.age / w.life;
      if (lifeRatio < 0.42 && w.depth < 4 && Math.random() < 0.045 * state.wet) {
        spawnWalker(w.x, w.y, w.angle + rand(-0.8, 0.8), {
          size: w.size * 0.75,
          life: w.life * rand(0.5, 0.8),
          color: w.color,
          depth: w.depth + 1,
          bias: w.bias,
          speed: w.speed * 0.85
        });
      }

      // 沉积墨迹
      const rgb = hexToRgb(w.color);
      const alpha = Math.pow(1 - lifeRatio, 1.4) * (0.1 + state.wet * 0.16);
      const r = w.size * (1 - lifeRatio * 0.55);
      inkCtx.beginPath();
      inkCtx.arc(w.x, w.y, Math.max(0.3, r), 0, Math.PI * 2);
      inkCtx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha.toFixed(3)})`;
      inkCtx.fill();
    }
  }

  // ==========================================================================
  // === 特效层：涟漪 / 溅墨 / 光标 ============================================
  // ==========================================================================

  function spawnRipple(x, y, strength = 1) {
    ripples.push({ x, y, r: 5, max: 90 + strength * 70, a: 0.65, hue: PALETTES[state.paletteIndex].accent });
  }

  function spawnSplash(x, y, count) {
    const accent = PALETTES[state.paletteIndex].inks[2];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(1.5, 5.5);
      droplets.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rand(0.5, 1.5),
        r: rand(0.8, 2.4),
        age: 0,
        life: rand(24, 52),
        color: Math.random() < 0.5 ? accent : PALETTES[state.paletteIndex].inks[0]
      });
    }
  }

  function triggerWash(x, y) {
    wash.style.setProperty('--wx', `${(x / W) * 100}%`);
    wash.style.setProperty('--wy', `${(y / H) * 100}%`);
    wash.classList.remove('pulse');
    void wash.offsetWidth;
    wash.classList.add('pulse');
  }

  function updateFx(dt) {
    fx.clearRect(0, 0, W, H);

    // 涟漪环
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      const t = rp.r / rp.max;
      rp.r += (rp.max * 0.045 + 3) * dt;
      rp.a *= Math.pow(0.94, dt);
      if (rp.r >= rp.max || rp.a < 0.02) { ripples.splice(i, 1); continue; }
      fx.beginPath();
      fx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      fx.strokeStyle = rp.hue;
      fx.globalAlpha = rp.a;
      fx.lineWidth = 1.6 * (1 - t) + 0.3;
      fx.stroke();
      fx.globalAlpha = 1;
    }

    // 溅墨滴
    for (let i = droplets.length - 1; i >= 0; i--) {
      const d = droplets[i];
      d.age += dt;
      if (d.age >= d.life) { droplets.splice(i, 1); continue; }
      d.vy += 0.09 * dt;
      d.vx *= Math.pow(0.985, dt);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const rgb = hexToRgb(d.color);
      fx.beginPath();
      fx.arc(d.x, d.y, d.r * (1 - d.age / d.life), 0, Math.PI * 2);
      fx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${0.8 * (1 - d.age / d.life)})`;
      fx.fill();
    }

    // 光标墨珠（弹簧跟随）
    const orb = state.orb;
    const k = state.pointer.down ? 0.4 : 0.22;
    orb.x += (state.pointer.x - orb.x) * k;
    orb.y += (state.pointer.y - orb.y) * k;
    if (state.pointer.inside) {
      cursorOrb.style.transform =
        `translate(${orb.x}px, ${orb.y}px) translate(-50%, -50%) scale(${state.pointer.down ? 1.3 : 1})`;
    }
  }

  // ==========================================================================
  // === 交互输入 ==============================================================
  // ==========================================================================

  function localPointer(e) {
    const rect = frame.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  paper.addEventListener('pointerenter', (e) => {
    const p = localPointer(e);
    state.pointer.inside = true;
    state.pointer.x = p.x; state.pointer.y = p.y;
    state.orb.x = p.x; state.orb.y = p.y;
  });

  paper.addEventListener('pointerleave', () => {
    state.pointer.inside = false;
    state.pointer.down = false;
    state.strokeLast = null;
    frame.classList.remove('pressing');
  });

  paper.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    paper.setPointerCapture(e.pointerId);
    const p = localPointer(e);
    state.pointer.x = p.x; state.pointer.y = p.y;
    state.pointer.down = true;
    frame.classList.add('pressing');

    if (state.mode === 'blot') {
      dropBlot(p.x, p.y, 1.15);
      spawnRipple(p.x, p.y, 0.8);
      spawnSplash(p.x, p.y, 14);
    } else if (state.mode === 'bleed') {
      dropBleed(p.x, p.y);
      triggerWash(p.x, p.y);
    } else if (state.mode === 'blow') {
      puffBlow(p.x, p.y);
    } else {
      state.strokeLast = { x: p.x, y: p.y, t: performance.now() };
    }
  });

  paper.addEventListener('pointermove', (e) => {
    const p = localPointer(e);
    state.pointer.x = p.x; state.pointer.y = p.y;

    if (!state.pointer.down) return;

    if (state.mode === 'brush' && state.strokeLast) {
      const now = performance.now();
      const dt = Math.max(8, now - state.strokeLast.t);
      const speed = Math.hypot(p.x - state.strokeLast.x, p.y - state.strokeLast.y) / dt * 16;
      strokeSegment(state.strokeLast.x, state.strokeLast.y, p.x, p.y, speed);
      state.strokeLast = { x: p.x, y: p.y, t: now };
    } else if (state.mode === 'bleed') {
      if (Math.random() < 0.4) dropBleed(p.x, p.y);
    } else if (state.mode === 'blow') {
      if (Math.random() < 0.2) puffBlow(p.x, p.y);
    } else if (state.mode === 'blot') {
      if (Math.random() < 0.12) dropBlot(p.x, p.y, 0.5);
    }
  });

  const endStroke = () => {
    state.pointer.down = false;
    state.strokeLast = null;
    frame.classList.remove('pressing');
  };

  paper.addEventListener('pointerup', (e) => {
    const p = localPointer(e);
    if (state.mode === 'brush' && state.strokeLast) {
      // 运笔收锋：轻点成墨点
      dropBlot(p.x, p.y, 0.45);
    } else if (state.mode !== 'blot' && state.pointer.down) {
      // 非落墨模式点击 = 冲击波推墨
      spawnRipple(p.x, p.y, 1.4);
      spawnSplash(p.x, p.y, 10);
      pushWalkers(p.x, p.y, 140, 4.5);
    }
    endStroke();
  });

  paper.addEventListener('pointercancel', endStroke);

  function pushWalkers(cx, cy, radius, force) {
    for (const w of walkers) {
      const dx = w.x - cx, dy = w.y - cy;
      const d = Math.hypot(dx, dy);
      if (d < radius && d > 0.1) {
        const f = (1 - d / radius) * force;
        w.x += (dx / d) * f;
        w.y += (dy / d) * f;
        w.angle = Math.atan2(dy, dx);
      }
    }
  }

  // ==========================================================================
  // === 键盘 =================================================================
  // ==========================================================================

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '4') setMode(MODES[Number(k) - 1]);
    else if (k === ' ') { e.preventDefault(); randomSplash(); }
    else if (k === 'c') clearPaper();
    else if (k === 'e') exportPNG();
  });

  // ==========================================================================
  // === UI：模式 / 墨色 / 滑杆 ===============================================
  // ==========================================================================

  function setMode(mode) {
    state.mode = mode;
    modeGrid.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    footMode.textContent = `MODE: ${MODE_NAMES[mode]}`;
    toast(`锻造模式 · ${MODE_NAMES[mode]}`);
  }

  modeGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.mode-btn');
    if (btn) setMode(btn.dataset.mode);
  });

  function applyPalette(index) {
    state.paletteIndex = index;
    const pal = PALETTES[index];
    const root = document.documentElement.style;
    root.setProperty('--ink-a', pal.inks[0]);
    root.setProperty('--ink-b', pal.inks[1]);
    root.setProperty('--ink-c', pal.inks[2]);
    root.setProperty('--ink-d', pal.inks[3]);
    root.setProperty('--paper', pal.paper);
    root.setProperty('--accent', pal.accent);
    root.setProperty('--accent-soft', pal.accent + '59');
    root.setProperty('--blob-a', pal.blobs[0]);
    root.setProperty('--blob-b', pal.blobs[1]);
    root.setProperty('--blob-c', pal.blobs[2]);
    root.setProperty('--blob-d', pal.blobs[3]);
    paletteRow.querySelectorAll('.palette-dot').forEach((d, i) => {
      d.classList.toggle('active', i === index);
    });
  }

  PALETTES.forEach((pal, i) => {
    const dot = document.createElement('button');
    dot.className = 'palette-dot' + (i === 0 ? ' active' : '');
    dot.dataset.name = pal.name;
    dot.style.setProperty('--d1', pal.inks[0]);
    dot.style.setProperty('--d2', pal.inks[2]);
    dot.style.setProperty('--d3', pal.inks[3]);
    dot.addEventListener('click', () => {
      applyPalette(i);
      toast(`墨色氛围 · ${pal.name}`);
    });
    paletteRow.appendChild(dot);
  });

  function bindSlider(key) {
    const s = sliders[key];
    const update = () => {
      state[key] = parseFloat(s.el.value);
      s.val.textContent = state[key].toFixed(2);
      const pct = ((state[key] - parseFloat(s.el.min)) / (parseFloat(s.el.max) - parseFloat(s.el.min))) * 100;
      s.el.style.setProperty('--fill', `${pct}%`);
    };
    s.el.addEventListener('input', update);
    update();
  }

  Object.keys(sliders).forEach(bindSlider);

  // ==========================================================================
  // === 操作：撒墨 / 清纸 / 导出 =============================================
  // ==========================================================================

  function randomSplash() {
    const cx = rand(W * 0.18, W * 0.82);
    const cy = rand(H * 0.18, H * 0.82);
    const drops = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < drops; i++) {
      const x = clamp(cx + rand(-90, 90), 20, W - 20);
      const y = clamp(cy + rand(-70, 70), 20, H - 20);
      if (state.mode === 'bleed') dropBleed(x, y);
      else if (state.mode === 'blow') puffBlow(x, y);
      else dropBlot(x, y, rand(0.5, 1.3));
    }
    spawnRipple(cx, cy, 1.6);
    spawnSplash(cx, cy, 22);
    toast('撒墨完成 · ink scattered');
  }

  function clearPaper() {
    walkers.length = 0;
    droplets.length = 0;
    ripples.length = 0;
    inkCtx.clearRect(0, 0, W, H);
    state.drops = 0;
    state.hasInk = false;
    emptyHint.classList.remove('hidden');
    toast('宣纸已清 · paper reset');
  }

  function exportPNG() {
    const scale = 2;
    const out = document.createElement('canvas');
    out.width = Math.round(W * scale);
    out.height = Math.round(H * scale);
    const ctx = out.getContext('2d');
    const pal = PALETTES[state.paletteIndex];

    // 纸底
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, out.width, out.height);

    // 墨层
    ctx.drawImage(paper, 0, 0, out.width, out.height);

    // 暗角
    const vg = ctx.createRadialGradient(
      out.width / 2, out.height * 0.42, out.height * 0.3,
      out.width / 2, out.height * 0.5, out.width * 0.75
    );
    vg.addColorStop(0, 'rgba(60,48,30,0)');
    vg.addColorStop(1, 'rgba(60,48,30,0.16)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, out.width, out.height);

    const link = document.createElement('a');
    link.download = `ink-texture-forge-${pal.id}-${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    toast('墨纹已导出 · PNG saved');
  }

  btnSplash.addEventListener('click', randomSplash);
  btnClear.addEventListener('click', clearPaper);
  btnExport.addEventListener('click', exportPNG);

  // ==========================================================================
  // === 遥测与覆盖率 ==========================================================
  // ==========================================================================

  function updateCoverage() {
    sampleCtx.clearRect(0, 0, 64, 64);
    sampleCtx.drawImage(paper, 0, 0, 64, 64);
    const data = sampleCtx.getImageData(0, 0, 64, 64).data;
    let inked = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 14) inked++;
    }
    tmCoverage.textContent = ((inked / (64 * 64)) * 100).toFixed(1) + '%';
  }

  function updateTelemetry() {
    tmWalkers.textContent = walkers.length;
    tmDrops.textContent = state.drops;
  }

  // ==========================================================================
  // === 乱码揭示 ==============================================================
  // ==========================================================================

  function scrambleReveal(el, finalText, duration = 1400) {
    const chars = '▚▞▖▗▔▓▒░/\\|<>≠≈Liquid*Ink';
    const start = performance.now();
    const tick = (now) => {
      const t = clamp((now - start) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - t, 4);
      const reveal = Math.floor(eased * finalText.length);
      let out = '';
      for (let i = 0; i < finalText.length; i++) {
        out += i < reveal ? finalText[i] : chars[Math.floor(Math.random() * chars.length)];
      }
      el.textContent = out;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ==========================================================================
  // === 主循环 ================================================================
  // ==========================================================================

  let lastTime = performance.now();

  function loop(now) {
    const rawDt = (now - lastTime) / 16.667;
    lastTime = now;
    const dt = clamp(rawDt, 0.25, 3);
    time += dt * 0.016;

    updateWalkers(dt);
    updateFx(dt);

    frameCount++;
    if (frameCount % 12 === 0) updateTelemetry();
    if (frameCount % 90 === 0 && state.hasInk) updateCoverage();

    requestAnimationFrame(loop);
  }

  // ==========================================================================
  // === 启动 ==================================================================
  // ==========================================================================

  resize();
  applyPalette(0);
  scrambleReveal(document.querySelector('[data-scramble]'), 'INK TEXTURE FORGE');
  requestAnimationFrame(loop);

  // 开场：中心预置一枚淡墨，示范墨纹生长
  setTimeout(() => {
    if (!state.hasInk) {
      dropBleed(W * 0.5, H * 0.5);
      spawnRipple(W * 0.5, H * 0.5, 0.6);
    }
  }, 900);
})();

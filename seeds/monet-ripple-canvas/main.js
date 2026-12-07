/* ============================================================
   Monet Ripple Canvas · 莫奈涟漪画布
   ------------------------------------------------------------
   一池印象派的光：程序化生成的莫奈风格油画底 +
   双缓冲波动方程水面 + 实时折射/高光重采样渲染。
   维护者: EDEN
   ============================================================ */

(() => {
  'use strict';

  // === 配置与画集 ==============================================

  const SIM_SCALE = 2;          // 模拟网格相对设备像素的降采样倍率
  const MAX_DPR = 1.5;          // 限制设备像素比，保证性能
  const STEPS_PER_FRAME = 2;    // 每帧波动迭代次数

  const PALETTES = {
    lilies: {
      label: '睡莲池',
      water: ['#0f3d38', '#175348', '#0b2823'],
      reflect: ['#1d6e5f', '#2a8a6f', '#12544b', '#3aa086', '#0e463e', '#57b898'],
      pads: ['#1e5b33', '#2a7a3f', '#17492b', '#35854a', '#204f30'],
      flowers: ['#f2b8c6', '#f7dce2', '#e890a4', '#fff3f0', '#d9708f'],
      dab: ['#9fe3c8', '#e8f2d8', '#f2ceb8', '#bff0da'],
      sun: null,
      moon: null
    },
    sunrise: {
      label: '日出印象',
      water: ['#132941', '#1b3c5e', '#0e2237'],
      reflect: ['#2a5a80', '#e2955a', '#f2b56a', '#1d4a6b', '#e87a4a', '#3a6e92'],
      pads: ['#11263b', '#1a3450', '#0e2235'],
      flowers: ['#f2a05a', '#f2c98a', '#e8874a'],
      dab: ['#f2c98a', '#9ac4e0', '#f2a05a'],
      sun: { color: '#ff9a4a', halo: '#f2b56a', y: 0.3, r: 0.055 },
      moon: null
    },
    willow: {
      label: '垂柳金光',
      water: ['#152e18', '#1f4423', '#102412'],
      reflect: ['#3a6e2f', '#e9c46a', '#7a9a3a', '#c9a94a', '#2a5a24', '#a8c45a'],
      pads: ['#1a3a1e', '#2a5528', '#12301a'],
      flowers: ['#e9c46a', '#f2e0a0', '#c9a84a'],
      dab: ['#e9c46a', '#c4e09a', '#f2e2b0'],
      sun: { color: '#f2d06a', halo: '#e9c46a', y: 0.22, r: 0.045 },
      moon: null
    },
    twilight: {
      label: '暮色花园',
      water: ['#241a3a', '#31244c', '#1a1330'],
      reflect: ['#6e4a8a', '#c98bb9', '#8a5a9a', '#4a3a6e', '#e9b8d8', '#5a4476'],
      pads: ['#2a2044', '#352855', '#221a3a'],
      flowers: ['#e9c8f2', '#f2e0f7', '#c98bb9', '#ffe9f7'],
      dab: ['#e9b8d8', '#b8a0e0', '#f2d8ea'],
      sun: null,
      moon: { color: '#f2e0f7', halo: '#c98bb9', y: 0.24, r: 0.04 }
    }
  };

  // === 工具 ====================================================

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  function pick(rng, arr) {
    return arr[(rng() * arr.length) | 0];
  }

  // === DOM 元素 ================================================

  const canvas = document.getElementById('pond');
  const ctx = canvas.getContext('2d');
  const hintEl = document.getElementById('hint');
  const fpsBadge = document.getElementById('fpsBadge');
  const teleEnergy = document.getElementById('teleEnergy');
  const teleDrops = document.getElementById('teleDrops');
  const teleStirs = document.getElementById('teleStirs');
  const telePaint = document.getElementById('telePaint');

  const strengthRange = document.getElementById('strengthRange');
  const dampingRange = document.getElementById('dampingRange');
  const refractRange = document.getElementById('refractRange');
  const specRange = document.getElementById('specRange');
  const rainRange = document.getElementById('rainRange');
  const strengthVal = document.getElementById('strengthVal');
  const dampingVal = document.getElementById('dampingVal');
  const refractVal = document.getElementById('refractVal');
  const specVal = document.getElementById('specVal');
  const rainVal = document.getElementById('rainVal');

  const rainBtn = document.getElementById('rainBtn');
  const repaintBtn = document.getElementById('repaintBtn');
  const calmBtn = document.getElementById('calmBtn');
  const paletteRow = document.getElementById('paletteRow');

  // === 状态 ====================================================

  const state = {
    paletteKey: 'lilies',
    baseSeed: (Math.random() * 99999) | 0,
    paintIndex: 1,
    strength: 2200,
    damping: 28,       // 滑杆值 → 实际阻尼 0.028
    refract: 18,
    spec: 10,
    rainRate: 0,       // 0 - 100
    rainOn: false,
    calmFrames: 0,
    dropCount: 0,
    stirCount: 0,
    energy: 0
  };

  // === 油画底（程序化印象派） ==================================

  const paintCanvas = document.createElement('canvas');
  const paintCtx = paintCanvas.getContext('2d');

  function paintImpressionist(seed, palette) {
    const w = paintCanvas.width;
    const h = paintCanvas.height;
    const rng = mulberry32(seed);
    const c = paintCtx;

    c.clearRect(0, 0, w, h);

    // 1. 水体渐变
    const grad = c.createLinearGradient(0, 0, w * 0.15, h);
    grad.addColorStop(0, palette.water[0]);
    grad.addColorStop(0.55, palette.water[1]);
    grad.addColorStop(1, palette.water[2]);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);

    // 2. 天体（日出 / 月亮）与水面倒影光柱
    const celestial = palette.sun || palette.moon;
    if (celestial) {
      const cx = w * (0.28 + rng() * 0.44);
      const cy = h * celestial.y;
      const r = Math.min(w, h) * celestial.r;
      const halo = c.createRadialGradient(cx, cy, 0, cx, cy, r * 6);
      halo.addColorStop(0, celestial.halo + 'cc');
      halo.addColorStop(0.35, celestial.halo + '33');
      halo.addColorStop(1, 'transparent');
      c.fillStyle = halo;
      c.fillRect(0, 0, w, h);
      c.fillStyle = celestial.color;
      c.globalAlpha = 0.95;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
      // 倒影光柱：水平碎光条
      for (let i = 0; i < 42; i++) {
        const y = cy + r + rng() * (h - cy - r);
        const len = (0.06 + rng() * 0.22) * w * (1 - (y - cy) / h * 0.5);
        c.globalAlpha = 0.05 + rng() * 0.12;
        c.fillStyle = celestial.halo;
        c.fillRect(cx - len / 2 + (rng() - 0.5) * r * 2, y, len, 2 + rng() * 4);
      }
      c.globalAlpha = 1;
    }

    // 3. 水平笔触（莫奈式短促笔触层）
    const strokes = 190 + (rng() * 80) | 0;
    for (let i = 0; i < strokes; i++) {
      const y = rng() * h;
      const len = (0.04 + rng() * 0.18) * w;
      const x = rng() * (w - len);
      const th = 2 + rng() * 6;
      c.globalAlpha = 0.04 + rng() * 0.09;
      c.fillStyle = pick(rng, palette.reflect);
      c.beginPath();
      c.roundRect(x, y, len, th, th / 2);
      c.fill();
    }
    c.globalAlpha = 1;

    // 4. 景深雾霭（远处水面更亮）
    const haze = c.createLinearGradient(0, 0, 0, h);
    haze.addColorStop(0, 'rgba(255,255,240,0.10)');
    haze.addColorStop(0.4, 'rgba(255,255,240,0.02)');
    haze.addColorStop(1, 'rgba(0,0,10,0.12)');
    c.fillStyle = haze;
    c.fillRect(0, 0, w, h);

    // 5. 睡莲簇
    const clusters = 3 + ((rng() * 3) | 0);
    for (let k = 0; k < clusters; k++) {
      const ccx = w * (0.12 + rng() * 0.76);
      const ccy = h * (0.38 + rng() * 0.52);
      const spread = Math.min(w, h) * (0.08 + rng() * 0.1);
      const pads = 3 + ((rng() * 6) | 0);
      for (let p = 0; p < pads; p++) {
        const px = ccx + (rng() - 0.5) * spread * 2.4;
        const py = ccy + (rng() - 0.5) * spread * 1.5;
        const pr = Math.min(w, h) * (0.016 + rng() * 0.03);
        drawLilyPad(c, rng, px, py, pr, pick(rng, palette.pads), palette);
        // 约 45% 的睡莲开花
        if (rng() < 0.45) {
          drawFlower(c, rng, px, py - pr * 0.2, pr * 0.55, palette);
        }
      }
    }

    // 6. 碎光点彩
    const dabs = 130 + ((rng() * 70) | 0);
    for (let i = 0; i < dabs; i++) {
      const dx = rng() * w;
      const dy = rng() * h;
      const dr = 1.5 + rng() * 4.5;
      c.globalAlpha = 0.08 + rng() * 0.2;
      c.fillStyle = pick(rng, palette.dab);
      c.beginPath();
      c.ellipse(dx, dy, dr * (1 + rng()), dr * 0.6, rng() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    // 7. 暗角
    const vig = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(0,0,0,0.4)');
    c.fillStyle = vig;
    c.fillRect(0, 0, w, h);
  }

  function drawLilyPad(c, rng, x, y, r, color, palette) {
    // 叶面
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, palette.dab[0]);
    g.addColorStop(0.45, color);
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y, r, r * 0.82, rng() * Math.PI, 0, Math.PI * 2);
    c.fill();
    // 缺口（睡莲叶的 V 形开口）
    c.strokeStyle = palette.water[1];
    c.globalAlpha = 0.7;
    c.lineWidth = Math.max(1.5, r * 0.09);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + r * 0.95, y - r * 0.35);
    c.stroke();
    c.globalAlpha = 1;
    // 边缘高光
    c.strokeStyle = palette.dab[1] || palette.dab[0];
    c.globalAlpha = 0.28;
    c.lineWidth = Math.max(1, r * 0.06);
    c.beginPath();
    c.ellipse(x, y, r * 0.96, r * 0.78, 0, Math.PI * 1.1, Math.PI * 1.9);
    c.stroke();
    c.globalAlpha = 1;
  }

  function drawFlower(c, rng, x, y, r, palette) {
    const petals = 6 + ((rng() * 3) | 0);
    const baseA = rng() * Math.PI * 2;
    for (let i = 0; i < petals; i++) {
      const a = baseA + (i / petals) * Math.PI * 2;
      const px = x + Math.cos(a) * r * 0.5;
      const py = y + Math.sin(a) * r * 0.42;
      c.save();
      c.translate(px, py);
      c.rotate(a);
      c.globalAlpha = 0.85;
      c.fillStyle = pick(rng, palette.flowers);
      c.beginPath();
      c.ellipse(0, 0, r * 0.62, r * 0.3, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    // 花芯
    c.globalAlpha = 1;
    c.fillStyle = '#f2d06a';
    c.beginPath();
    c.arc(x, y, r * 0.2, 0, Math.PI * 2);
    c.fill();
  }

  // === 波动模拟（双缓冲高度场） ================================

  let W = 0, H = 0;          // 设备像素尺寸
  let gw = 0, gh = 0;        // 模拟网格尺寸
  let curr = null, prev = null;
  let simImage = null, simCtx = null, simCanvas = null;
  let baseData = null;

  function buildSimulation() {
    W = canvas.width;
    H = canvas.height;
    gw = Math.max(4, Math.floor(W / SIM_SCALE));
    gh = Math.max(4, Math.floor(H / SIM_SCALE));
    curr = new Float32Array(gw * gh);
    prev = new Float32Array(gw * gh);

    simCanvas = document.createElement('canvas');
    simCanvas.width = gw;
    simCanvas.height = gh;
    simCtx = simCanvas.getContext('2d');
    simImage = simCtx.createImageData(gw, gh);

    paintCanvas.width = W;
    paintCanvas.height = H;
    repaint(false);

    // 目标画布的像素源
    ctx.imageSmoothingEnabled = true;
  }

  function repaint(bumpCenter = true) {
    const palette = PALETTES[state.paletteKey];
    const seed = (state.baseSeed + state.paintIndex * 7919) >>> 0;
    paintImpressionist(seed, palette);
    baseData = paintCtx.getImageData(0, 0, W, H);
    telePaint.textContent = '#' + String(state.paintIndex).padStart(3, '0');
    if (bumpCenter) {
      drop(gw * 0.5, gh * 0.5, Math.max(4, gw * 0.05), state.strength * 0.02);
    }
  }

  function step() {
    const damp = 1 - state.damping / 1000; // 滑杆 28 → 阻尼系数 0.972
    for (let y = 1; y < gh - 1; y++) {
      const row = y * gw;
      for (let x = 1; x < gw - 1; x++) {
        const i = row + x;
        let v = ((curr[i - 1] + curr[i + 1] + curr[i - gw] + curr[i + gw]) * 0.5 - prev[i]) * damp;
        if (v > 4200) v = 4200; else if (v < -4200) v = -4200;
        prev[i] = v;
      }
    }
    const t = curr; curr = prev; prev = t;
  }

  function drop(gx, gy, radius, strength) {
    const x0 = Math.max(1, Math.floor(gx - radius));
    const x1 = Math.min(gw - 2, Math.ceil(gx + radius));
    const y0 = Math.max(1, Math.floor(gy - radius));
    const y1 = Math.min(gh - 2, Math.ceil(gy + radius));
    const inv = 1 / radius;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - gx, dy = y - gy;
        const d2 = (dx * dx + dy * dy) * inv * inv;
        if (d2 < 1) {
          curr[y * gw + x] += strength * (1 - d2) * (1 - d2);
        }
      }
    }
    state.dropCount++;
  }

  // === 折射渲染 =================================================

  function render() {
    const src = baseData.data;
    const out = simImage.data;
    const refract = state.refract / 100;   // 斜率 → 底图像素偏移系数
    const specAmt = state.spec;            // 高光强度
    const maxOff = 26;

    for (let y = 1; y < gh - 1; y++) {
      const row = y * gw;
      const baseY = y * SIM_SCALE;
      for (let x = 1; x < gw - 1; x++) {
        const i = row + x;
        const offX = (curr[i - 1] - curr[i + 1]) * refract;
        const offY = (curr[i - gw] - curr[i + gw]) * refract;

        let bx = (x * SIM_SCALE + (offX > maxOff ? maxOff : offX < -maxOff ? -maxOff : offX)) | 0;
        let by = (baseY + (offY > maxOff ? maxOff : offY < -maxOff ? -maxOff : offY)) | 0;
        if (bx < 0) bx = 0; else if (bx >= W) bx = W - 1;
        if (by < 0) by = 0; else if (by >= H) by = H - 1;

        const bi = (by * W + bx) << 2;
        const oi = i << 2;

        // 焦散高光：波面向光侧增亮
        let spec = (offX - offY) * specAmt * 0.5;
        if (spec > 90) spec = 90; else if (spec < 0) spec = 0;

        out[oi]     = src[bi]     + spec;
        out[oi + 1] = src[bi + 1] + spec;
        out[oi + 2] = src[bi + 2] + spec * 0.85;
        out[oi + 3] = 255;
      }
    }

    simCtx.putImageData(simImage, 0, 0);
    ctx.drawImage(simCanvas, 0, 0, gw, gh, 0, 0, W, H);
  }

  // === 交互 =====================================================

  let pointerX = -1, pointerY = -1;
  let stirAccum = 0;
  let interacted = false;

  function canvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * gw,
      y: ((e.clientY - rect.top) / rect.height) * gh,
      inside: e.clientX >= rect.left && e.clientX <= rect.right &&
              e.clientY >= rect.top && e.clientY <= rect.bottom
    };
  }

  function markInteracted() {
    if (!interacted) {
      interacted = true;
      hintEl.classList.add('is-hidden');
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = canvasCoords(e);
    drop(p.x, p.y, 3 + gw * 0.012, state.strength * 0.02);
    markInteracted();
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = canvasCoords(e);
    if (pointerX >= 0 && p.inside) {
      const dx = p.x - pointerX;
      const dy = p.y - pointerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      stirAccum += dist;
      // 每积累一定距离注入一次轻微扰动（按压时更强）
      const pressed = (e.buttons & 1) !== 0;
      const stride = pressed ? 4 : 7;
      if (stirAccum > stride) {
        stirAccum = 0;
        const power = clamp(dist * 0.35, 0.6, pressed ? 9 : 4.5);
        drop(p.x, p.y, 2.2, power);
        state.stirCount++;
      }
    }
    pointerX = p.x;
    pointerY = p.y;
  });

  canvas.addEventListener('pointerleave', () => {
    pointerX = -1;
    pointerY = -1;
  });

  // 细雨
  function tickRain() {
    if (!state.rainOn || state.rainRate <= 0) return;
    if (Math.random() < state.rainRate * 0.0028) {
      const rx = 1 + Math.random() * (gw - 2);
      const ry = 1 + Math.random() * (gh - 2);
      drop(rx, ry, 1.6 + Math.random() * 3.4, state.strength * (0.004 + Math.random() * 0.008));
    }
  }

  // === UI 接线 ==================================================

  function syncSliderFill(input) {
    const min = +input.min, max = +input.max, v = +input.value;
    input.style.setProperty('--fill', ((v - min) / (max - min) * 100).toFixed(1) + '%');
  }

  function bindSlider(input, valEl, format, onChange) {
    const apply = () => {
      const v = +input.value;
      valEl.textContent = format(v);
      syncSliderFill(input);
      onChange(v);
    };
    input.addEventListener('input', apply);
    apply();
  }

  bindSlider(strengthRange, strengthVal, (v) => String(v), (v) => { state.strength = v; });
  bindSlider(dampingRange, dampingVal, (v) => (v / 1000).toFixed(3), (v) => { state.damping = v; });
  bindSlider(refractRange, refractVal, (v) => String(v), (v) => { state.refract = v; });
  bindSlider(specRange, specVal, (v) => String(v), (v) => { state.spec = v; });
  bindSlider(rainRange, rainVal, (v) => String(v), (v) => {
    state.rainRate = v;
    if (v > 0 && !state.rainOn) setRain(true, false);
    if (v === 0 && state.rainOn) setRain(false, false);
  });

  function setRain(on, syncSlider = true) {
    state.rainOn = on;
    rainBtn.classList.toggle('is-on', on);
    rainBtn.innerHTML = on
      ? '<span class="btn-glyph">☂</span>暂停细雨'
      : '<span class="btn-glyph">☂</span>启落细雨';
    if (on && state.rainRate === 0) {
      state.rainRate = 34;
      if (syncSlider) {
        rainRange.value = 34;
        rainVal.textContent = '34';
        syncSliderFill(rainRange);
      }
    }
    markInteracted();
  }

  rainBtn.addEventListener('click', () => setRain(!state.rainOn));

  repaintBtn.addEventListener('click', () => {
    state.paintIndex++;
    repaint(true);
    markInteracted();
  });

  calmBtn.addEventListener('click', () => {
    state.calmFrames = 80;
    markInteracted();
  });

  paletteRow.addEventListener('click', (e) => {
    const chip = e.target.closest('.palette-chip');
    if (!chip || chip.dataset.palette === state.paletteKey) return;
    state.paletteKey = chip.dataset.palette;
    document.body.dataset.theme = state.paletteKey;
    paletteRow.querySelectorAll('.palette-chip').forEach((el) => {
      el.classList.toggle('is-active', el === chip);
    });
    repaint(false);
    drop(gw * 0.5, gh * 0.5, Math.max(5, gw * 0.09), state.strength * 0.014);
    markInteracted();
  });

  // 键盘快捷键
  window.addEventListener('keydown', (e) => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      setRain(!state.rainOn);
    } else if (e.key === 'r' || e.key === 'R') {
      state.paintIndex++;
      repaint(true);
    } else if (e.key === 'c' || e.key === 'C') {
      state.calmFrames = 80;
    }
  });

  // === 遥测与主循环 =============================================

  let lastTime = performance.now();
  let fpsSmooth = 60;
  let frame = 0;

  function updateTelemetry() {
    // 抽样求和，估计水面能量
    let sum = 0;
    for (let i = 0; i < curr.length; i += 11) sum += Math.abs(curr[i]);
    state.energy = sum / (curr.length / 11) / 100;
    teleEnergy.textContent = state.energy.toFixed(2);
    teleDrops.textContent = state.dropCount;
    teleStirs.textContent = state.stirCount;
    fpsBadge.textContent = Math.round(fpsSmooth) + ' FPS';
  }

  function loop(now) {
    const dt = now - lastTime;
    lastTime = now;
    if (dt > 0 && dt < 500) {
      const inst = 1000 / dt;
      fpsSmooth += (inst - fpsSmooth) * 0.06;
    }

    tickRain();

    for (let s = 0; s < STEPS_PER_FRAME; s++) step();

    // 抚平水面：快速衰减
    if (state.calmFrames > 0) {
      state.calmFrames--;
      const fade = 0.86;
      for (let i = 0; i < curr.length; i++) {
        curr[i] *= fade;
        prev[i] *= fade;
      }
    }

    render();

    if (++frame % 20 === 0) updateTelemetry();
    requestAnimationFrame(loop);
  }

  // === 尺寸与启动 ===============================================

  let resizeTimer = null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.max(2, Math.floor(rect.width * dpr));
    canvas.height = Math.max(2, Math.floor(rect.height * dpr));
    buildSimulation();
  }

  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 180);
  });

  // 启动
  resize();
  // 开场仪式：三枚错落的落石
  setTimeout(() => drop(gw * 0.32, gh * 0.42, gw * 0.04, state.strength * 0.016), 500);
  setTimeout(() => drop(gw * 0.68, gh * 0.6, gw * 0.03, state.strength * 0.012), 1150);
  setTimeout(() => drop(gw * 0.5, gh * 0.5, gw * 0.05, state.strength * 0.02), 1850);

  requestAnimationFrame(loop);
})();

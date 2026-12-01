/* ============================================================
   Dither Pixel Board — 抖动像素板
   落笔即抖动：墨迹缓冲 × Bayer/误差扩散/蓝噪声阈值场
  maintainer: EDEN
   ============================================================ */
(function () {
  'use strict';

  // === DOM Elements ===
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const shell = document.getElementById('boardShell');
  const hudAlgo = document.getElementById('hudAlgo');
  const hudPalette = document.getElementById('hudPalette');
  const hudInk = document.getElementById('hudInk');
  const hudGrid = document.getElementById('hudGrid');
  const toast = document.getElementById('toast');
  const titleEl = document.getElementById('title');

  // === Grid Config ===
  const GW = 144, GH = 90;          // 网格逻辑尺寸
  const CELL = 8;                   // 每格像素
  hudGrid.textContent = GW + '×' + GH;

  // === Ink Buffer（墨迹场 0..1）===
  const N = GW * GH;
  const ink = new Float32Array(N);
  const work = new Float32Array(N); // 每帧渲染副本

  // === State ===
  const state = {
    algo: 'bayer4',
    paletteKey: 'gameboy',
    brush: 'ink',
    brushSize: 9,
    field: 'calm',
    flow: 0.24,
    painting: false,
    lastX: -1, lastY: -1,
    moved: false
  };

  // === Palettes（暗 → 亮）===
  const PALETTES = {
    mono:    ['#04050a', '#e8ecf5'],
    gameboy: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
    amber:   ['#160900', '#5c2a00', '#b45f09', '#f59e0b', '#ffe08a'],
    cga:     ['#020409', '#123a6b', '#2f7fd1', '#8fd0ff', '#eaf7ff'],
    vapor:   ['#160a24', '#5c1a6e', '#b13a9a', '#f06292', '#ffd3e6']
  };

  // === Bayer 矩阵生成 ===
  function buildBayer(n) {
    if (n === 1) return [[0]];
    const prev = buildBayer(n / 2);
    const m = [];
    for (let y = 0; y < n; y++) { m.push(new Array(n)); }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const q = (x < n / 2 ? 0 : 1) + (y < n / 2 ? 0 : 2);
        const px = x % (n / 2), py = y % (n / 2);
        let v;
        switch (q) {
          case 0: v = 4 * prev[py][px] + 0; break;
          case 1: v = 4 * prev[py][px] + 2; break;
          case 2: v = 4 * prev[py][px] + 3; break;
          default: v = 4 * prev[py][px] + 1;
        }
        m[y][x] = v;
      }
    }
    return m;
  }
  const BAYER = { 2: buildBayer(2), 4: buildBayer(4), 8: buildBayer(8) };
  const BAYER_N = { 2: 4, 4: 16, 8: 64 };

  // === 蓝噪声阈值矩阵（迭代松弛去聚簇）===
  const BLUE_SIZE = 48;
  const blue = (function () {
    const m = [];
    for (let y = 0; y < BLUE_SIZE; y++) { m.push(new Float32Array(BLUE_SIZE)); }
    for (let y = 0; y < BLUE_SIZE; y++)
      for (let x = 0; x < BLUE_SIZE; x++) m[y][x] = Math.random();
    // 多轮松弛：向邻域均值靠拢后重新抖动，减少低频聚簇
    for (let pass = 0; pass < 6; pass++) {
      for (let y = 0; y < BLUE_SIZE; y++) {
        for (let x = 0; x < BLUE_SIZE; x++) {
          let s = 0;
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              if (!dx && !dy) continue;
              s += m[(y + dy + BLUE_SIZE) % BLUE_SIZE][(x + dx + BLUE_SIZE) % BLUE_SIZE];
            }
          const avg = s / 24;
          m[y][x] = m[y][x] * 0.5 + (m[y][x] < avg ? m[y][x] * 0.5 : m[y][x] * 0.5) + (Math.random() - 0.5) * 0.12;
        }
      }
    }
    return m;
  })();

  // === 值噪声（环境流场）===
  function hash2(x, y) {
    let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi);
    const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  // === Pulses（点击冲击波）===
  const pulses = [];
  function spawnPulse(gx, gy, strength) {
    pulses.push({ x: gx, y: gy, r: 0, strength: strength || 1, life: 1 });
    shell.classList.add('pulse');
    setTimeout(function () { shell.classList.remove('pulse'); }, 220);
  }

  // === Brush（笔刷落墨）===
  function stampBrush(gx, gy, px, py) {
    const r = state.brushSize;
    const r2 = r * r;
    const mode = state.brush;
    for (let y = Math.max(0, Math.floor(gy - r)); y < Math.min(GH, Math.ceil(gy + r)); y++) {
      for (let x = Math.max(0, Math.floor(gx - r)); x < Math.min(GW, Math.ceil(gx + r)); x++) {
        const dx = x - gx, dy = y - gy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const fall = 1 - Math.sqrt(d2) / r; // 柔性边缘
        const i = y * GW + x;
        if (mode === 'ink') {
          ink[i] = Math.min(1, ink[i] + fall * 0.55);
        } else if (mode === 'light') {
          ink[i] = Math.max(0, ink[i] - fall * 0.65);
        } else {
          // SMEAR: 沿笔触方向拖拽墨迹
          const ang = Math.atan2(gy - (state.lastY < 0 ? gy : state.lastY), gx - (state.lastX < 0 ? gx : state.lastX));
          const sx = Math.round(x - Math.cos(ang) * r * 0.45);
          const sy = Math.round(y - Math.sin(ang) * r * 0.45);
          if (sx >= 0 && sx < GW && sy >= 0 && sy < GH) {
            const src = sy * GW + sx;
            ink[i] = ink[i] * (1 - fall * 0.5) + ink[src] * fall * 0.5;
          }
        }
      }
    }
  }

  // === Pointer Events ===
  function toGrid(e) {
    const rect = canvas.getBoundingClientRect();
    const gx = (e.clientX - rect.left) / rect.width * GW;
    const gy = (e.clientY - rect.top) / rect.height * GH;
    return { gx: gx, gy: gy };
  }
  canvas.addEventListener('pointerdown', function (e) {
    canvas.setPointerCapture(e.pointerId);
    state.painting = true;
    state.moved = false;
    const p = toGrid(e);
    state.lastX = p.gx; state.lastY = p.gy;
    stampBrush(p.gx, p.gy);
  });
  canvas.addEventListener('pointermove', function (e) {
    const p = toGrid(e);
    cursor.x = p.gx; cursor.y = p.gy; cursor.seen = true;
    if (!state.painting) return;
    state.moved = true;
    // 在上一点与当前点之间插值，避免断笔
    const steps = Math.max(1, Math.ceil(Math.hypot(p.gx - state.lastX, p.gy - state.lastY) / (state.brushSize * 0.4)));
    for (let s = 1; s <= steps; s++) {
      stampBrush(
        state.lastX + (p.gx - state.lastX) * s / steps,
        state.lastY + (p.gy - state.lastY) * s / steps
      );
    }
    state.lastX = p.gx; state.lastY = p.gy;
  });
  canvas.addEventListener('pointerup', function (e) {
    if (state.painting && !state.moved) {
      const p = toGrid(e);
      spawnPulse(p.gx, p.gy, 1);
    }
    state.painting = false;
    state.lastX = -1; state.lastY = -1;
  });
  canvas.addEventListener('pointerleave', function () {
    cursor.seen = false;
  });

  // === Cursor（光标柔光场）===
  const cursor = { x: -99, y: -99, seen: false, sx: -99, sy: -99 };

  // === Render Loop ===
  const FIELD_PARAMS = {
    calm:    { scale: 0.045, speed: 0.12, gain: 0.30 },
    breeze:  { scale: 0.080, speed: 0.35, gain: 0.55 },
    storm:   { scale: 0.140, speed: 0.90, gain: 0.85 }
  };
  let t = 0;
  let frame = 0;

  function render() {
    t += 0.016;
    frame++;
    const fp = FIELD_PARAMS[state.field];
    const flow = state.flow * fp.gain;
    const cursorDx = cursor.x - cursor.sx, cursorDy = cursor.y - cursor.sy;
    const cursorSpeed = cursor.seen ? Math.min(1, Math.hypot(cursorDx, cursorDy) * 0.12) : 0;
    cursor.sx += (cursor.x - cursor.sx) * 0.22;
    cursor.sy += (cursor.y - cursor.sy) * 0.22;

    // -- 1. 合成工作缓冲: 墨迹 + 流场 + 光标辉光 + 冲击波
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const i = y * GW + x;
        let v = ink[i];
        v += (vnoise(x * fp.scale + t * fp.speed, y * fp.scale) - 0.5) * flow * 0.5;
        if (cursor.seen) {
          const d = Math.hypot(x - cursor.sx, y - cursor.sy);
          const glowR = 10 + cursorSpeed * 16;
          if (d < glowR) v += (1 - d / glowR) * (0.10 + cursorSpeed * 0.30);
        }
        work[i] = v > 1 ? 1 : (v < 0 ? 0 : v);
      }
    }
    // 冲击波叠加（环形亮度扰动）
    for (let p = pulses.length - 1; p >= 0; p--) {
      const pl = pulses[p];
      pl.r += 2.2;
      pl.life -= 0.020;
      if (pl.life <= 0) { pulses.splice(p, 1); continue; }
      const r = pl.r, w = 5.5;
      const minx = Math.max(0, Math.floor(pl.x - r - w)), maxx = Math.min(GW - 1, Math.ceil(pl.x + r + w));
      const miny = Math.max(0, Math.floor(pl.y - r - w)), maxy = Math.min(GH - 1, Math.ceil(pl.y + r + w));
      for (let y = miny; y <= maxy; y++) {
        for (let x = minx; x <= maxx; x++) {
          const d = Math.hypot(x - pl.x, y - pl.y);
          const band = Math.exp(-((d - r) * (d - r)) / (w * 1.4));
          const i = y * GW + x;
          work[i] = Math.min(1, work[i] + band * 0.55 * pl.life * pl.strength);
        }
      }
    }

    // -- 2. 抖动量化并绘制
    const pal = PALETTES[state.paletteKey];
    const levels = pal.length - 1;
    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (state.algo === 'floyd') {
      // Floyd-Steinberg 误差扩散（在工作副本上）
      const err = new Float32Array(work); // 拷贝
      for (let y = 0; y < GH; y++) {
        for (let x = 0; x < GW; x++) {
          const i = y * GW + x;
          const old = err[i];
          let lev = Math.round(old * levels);
          if (lev < 0) lev = 0; if (lev > levels) lev = levels;
          const e = old - lev / levels;
          if (x + 1 < GW) err[i + 1] += e * 7 / 16;
          if (y + 1 < GH) {
            if (x > 0) err[i + GW - 1] += e * 3 / 16;
            err[i + GW] += e * 5 / 16;
            if (x + 1 < GW) err[i + GW + 1] += e * 1 / 16;
          }
          if (lev > 0) drawCell(x, y, pal[lev]);
        }
      }
    } else {
      let mat, mn;
      if (state.algo === 'bayer2') { mat = BAYER[2]; mn = 4; }
      else if (state.algo === 'bayer4') { mat = BAYER[4]; mn = 16; }
      else if (state.algo === 'bayer8') { mat = BAYER[8]; mn = 64; }
      for (let y = 0; y < GH; y++) {
        for (let x = 0; x < GW; x++) {
          const i = y * GW + x;
          let th;
          if (state.algo === 'blue') {
            th = blue[y % BLUE_SIZE][x % BLUE_SIZE];
          } else {
            th = (mat[y % mat.length][x % mat.length] + 0.5) / mn;
          }
          let lev = Math.floor(work[i] * levels + (th - 0.5) + 0.5);
          if (lev < 0) lev = 0; if (lev > levels) lev = levels;
          if (lev > 0) drawCell(x, y, pal[lev]);
        }
      }
    }

    // -- 3. HUD（低频刷新）
    if (frame % 20 === 0) {
      let sum = 0;
      for (let i = 0; i < N; i += 7) sum += ink[i];
      hudInk.textContent = Math.round(sum / (N / 7) * 100) + '%';
    }
    requestAnimationFrame(render);
  }

  function drawCell(x, y, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
  }

  // === Actions ===
  function seedNoise() {
    for (let k = 0; k < 26; k++) {
      const cx = Math.random() * GW, cy = Math.random() * GH;
      const r = 8 + Math.random() * 22;
      const amp = 0.3 + Math.random() * 0.6;
      for (let y = Math.max(0, cy - r | 0); y < Math.min(GH, cy + r | 0); y++) {
        for (let x = Math.max(0, cx - r | 0); x < Math.min(GW, cx + r | 0); x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d < r) {
            const i = y * GW + x;
            ink[i] = Math.min(1, ink[i] + (1 - d / r) * amp * vnoise(x * 0.09, y * 0.09));
          }
        }
      }
    }
    spawnPulse(GW / 2, GH / 2, 0.8);
    showToast('NOISE SEEDED · 噪声已播种');
  }
  function invert() {
    for (let i = 0; i < N; i++) ink[i] = 1 - ink[i];
    showToast('PHASE INVERTED · 已反相');
  }
  function clearBoard() {
    for (let i = 0; i < N; i++) ink[i] = 0;
    pulses.length = 0;
    showToast('BOARD CLEARED · 画板已清空');
  }
  function exportPNG() {
    // 2× 高清导出
    const out = document.createElement('canvas');
    out.width = GW * CELL * 2; out.height = GH * CELL * 2;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = false;
    octx.drawImage(canvas, 0, 0, out.width, out.height);
    const a = document.createElement('a');
    a.download = 'dither-pixel-board-' + Date.now() + '.png';
    a.href = out.toDataURL('image/png');
    a.click();
    showToast('PNG EXPORTED · 导出完成');
  }

  // === Toast ===
  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 1800);
  }

  // === Title Scramble Reveal（乱码揭示）===
  const GLYPHS = '▚▞█▓▒░/#@%&*+=~';
  function scrambleTitle() {
    const target = 'DITHER PIXEL BOARD';
    let iter = 0;
    const total = 26;
    const tick = setInterval(function () {
      iter++;
      let out = '';
      for (let c = 0; c < target.length; c++) {
        if (target[c] === ' ') { out += ' '; continue; }
        if (c < iter * target.length / total * 0.75) out += target[c];
        else out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      titleEl.textContent = out;
      if (iter >= total) { clearInterval(tick); titleEl.textContent = target; }
    }, 42);
  }

  // === UI Bindings ===
  function bindChipRow(rowId, attr, cb) {
    const row = document.getElementById(rowId);
    row.addEventListener('click', function (e) {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      row.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('active'); });
      btn.classList.add('active');
      cb(btn.dataset[attr]);
    });
  }
  const ALGO_NAMES = { bayer2: 'BAYER-2', bayer4: 'BAYER-4', bayer8: 'BAYER-8', floyd: 'FLOYD ▲ STEINBERG', blue: 'BLUE NOISE' };
  const PAL_NAMES = { mono: '1-BIT INK', gameboy: 'GAME BOY', amber: 'AMBER CRT', cga: 'CGA CYAN', vapor: 'VAPORWAVE' };

  bindChipRow('algoRow', 'algo', function (v) { state.algo = v; hudAlgo.textContent = ALGO_NAMES[v]; });
  bindChipRow('paletteRow', 'palette', function (v) { state.paletteKey = v; hudPalette.textContent = PAL_NAMES[v]; });
  bindChipRow('brushRow', 'brush', function (v) { state.brush = v; });
  bindChipRow('fieldRow', 'field', function (v) { state.field = v; });
  bindChipRow('themeRow', 'theme', function (v) {
    document.documentElement.setAttribute('data-theme', v);
  });

  document.getElementById('btnNoise').addEventListener('click', seedNoise);
  document.getElementById('btnInvert').addEventListener('click', invert);
  document.getElementById('btnClear').addEventListener('click', clearBoard);
  document.getElementById('btnExport').addEventListener('click', exportPNG);

  const brushSize = document.getElementById('brushSize');
  const brushSizeVal = document.getElementById('brushSizeVal');
  brushSize.addEventListener('input', function () {
    state.brushSize = +brushSize.value;
    brushSizeVal.textContent = brushSize.value;
  });
  const flowAmt = document.getElementById('flowAmt');
  const flowAmtVal = document.getElementById('flowAmtVal');
  flowAmt.addEventListener('input', function () {
    state.flow = +flowAmt.value / 100;
    flowAmtVal.textContent = flowAmt.value;
  });

  // === Keyboard Shortcuts ===
  window.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT') return;
    switch (e.code) {
      case 'Space': e.preventDefault(); spawnPulse(GW / 2, GH / 2, 1.4); break;
      case 'KeyC': clearBoard(); break;
      case 'KeyN': seedNoise(); break;
      case 'KeyS': exportPNG(); break;
    }
  });

  // === Boot ===
  scrambleTitle();
  seedNoise(); // 初始播种一幅氛围底纹
  requestAnimationFrame(render);
})();

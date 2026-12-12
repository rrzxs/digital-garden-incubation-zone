/* ============================================================
   Monet Immerse 莫奈浸境 — 交互逻辑
   免构建 Vanilla JS：程序化印象派绘画 + 弹簧光标 + 非线性微交互
   ============================================================ */
(function () {
  'use strict';

  // === DOM Elements ===
  const canvas = document.getElementById('paint');
  const ctx = canvas.getContext('2d');
  const atelier = document.getElementById('atelier');
  const brushCursor = document.getElementById('brushCursor');
  const sceneRow = document.getElementById('sceneRow');
  const brushRow = document.getElementById('brushRow');
  const paletteEl = document.getElementById('palette');
  const sizeRange = document.getElementById('sizeRange');
  const flowRange = document.getElementById('flowRange');
  const sizeVal = document.getElementById('sizeVal');
  const flowVal = document.getElementById('flowVal');
  const strokeCounter = document.getElementById('strokeCounter');
  const sceneLabel = document.getElementById('sceneLabel');
  const footMode = document.getElementById('footMode');
  const footHint = document.getElementById('footHint');
  const hint = document.getElementById('hint');

  // === 场景定义（莫奈四画境） ===
  const SCENES = {
    lily: {
      label: 'Nymphéas', hint: 'les nymphéas, 1906',
      sky: ['#dfe8d4', '#cfe0c3', '#bcd4b5'],
      water: ['#7fa886', '#5d8a78', '#497a6b', '#8fb694'],
      accent: ['#f2b5c9', '#f7d4de', '#e893ae', '#fff3f6'],
      ink: ['#3d5a4e', '#2c443c']
    },
    sunrise: {
      label: 'Impression', hint: 'impression, soleil levant, 1872',
      sky: ['#e8b98a', '#d9925f', '#a9b8c9', '#7189a3'],
      water: ['#5d7391', '#7d8ba0', '#4a5f7a', '#c98a5f'],
      accent: ['#f4a15d', '#ffd9a0', '#e2633f', '#ffefd0'],
      ink: ['#3a4658', '#2b3342']
    },
    willow: {
      label: 'Saules', hint: 'saules pleureurs, 1918',
      sky: ['#e6d9a8', '#d4c17e', '#b5a95f'],
      water: ['#8aa583', '#6d8f74', '#577a63', '#a5bf8e'],
      accent: ['#e8d47a', '#f5e6ae', '#c9b458', '#fffbe0'],
      ink: ['#4a5438', '#353e28']
    },
    dusk: {
      label: 'Crépuscule', hint: 'jardin au crépuscule, 1897',
      sky: ['#8d7ba8', '#6b5c8e', '#4a4270'],
      water: ['#5a5578', '#453f61', '#6d5f85', '#8a6f88'],
      accent: ['#e08e79', '#f2b8a0', '#b58fc4', '#ffd9cc'],
      ink: ['#332d4a', '#241f36']
    }
  };

  const BRUSH_NAMES = { stroke: 'STROKE · 落笔', point: 'POINT · 点彩', splash: 'SPLASH · 溅彩', mist: 'MIST · 薄雾' };
  const GLYPHS = '!<>-_\\/[]{}—=+*^?#________';

  // === State ===
  const state = {
    scene: 'lily',
    brush: 'stroke',
    brushSize: 18,
    flow: 0.6,
    colorIdx: -1,          // -1 = 自动调色板轮换
    dabs: 0,
    painting: false,
    last: { x: 0, y: 0 },
    seededRand: null,
    revealQueue: [],       // 场景揭示动画队列
    ripples: [],           // 点击涟漪环
    motes: []              // 漂浮光尘
  };

  // === 工具：种子随机（mulberry32） ===
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, mi, ma) => Math.min(ma, Math.max(mi, v));
  const rand = (mi, ma) => mi + Math.random() * (ma - mi);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  function autoColor(x, y) {
    if (state.colorIdx >= 0) return currentPalette()[state.colorIdx];
    const pal = currentPalette();
    return pal[(Math.random() * pal.length) | 0];
  }

  function currentPalette() {
    const s = SCENES[state.scene];
    return s.accent.concat(s.water.slice(0, 2));
  }

  // === Canvas 尺寸 ===
  let W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    const rect = atelier.getBoundingClientRect();
    W = rect.width; H = rect.height;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    regenerate(false);
  }

  // ============================================================
  // 程序化印象派场景生成：数千枚椭圆笔触分层铺陈
  // ============================================================
  function generateSceneDabs(seed) {
    const rnd = mulberry32(seed);
    const s = SCENES[state.scene];
    const dabs = [];
    const horizon = H * (0.34 + rnd() * 0.14);

    // -- 天空层：水平长触 --
    const skyCount = Math.floor(W * H / 900);
    for (let i = 0; i < skyCount; i++) {
      const y = rnd() * horizon;
      const depth = 1 - y / horizon;
      dabs.push({
        x: rnd() * W, y,
        rx: 18 + rnd() * 46, ry: 5 + rnd() * 10,
        rot: (rnd() - 0.5) * 0.22,
        color: pick2(s.sky, rnd),
        alpha: 0.28 + rnd() * 0.3,
        depth
      });
    }

    // -- 水面层：横向碎触 --
    const waterCount = Math.floor(W * H / 620);
    for (let i = 0; i < waterCount; i++) {
      const y = horizon + rnd() * (H - horizon);
      const depth = (y - horizon) / (H - horizon);
      dabs.push({
        x: rnd() * W, y,
        rx: 10 + rnd() * 34 * (0.6 + depth), ry: 3.5 + rnd() * 8,
        rot: (rnd() - 0.5) * 0.16,
        color: pick2(s.water, rnd),
        alpha: 0.26 + rnd() * 0.34,
        depth
      });
    }

    // -- 高光/倒影碎金 --
    for (let i = 0; i < waterCount / 5; i++) {
      const y = horizon + rnd() * (H - horizon);
      dabs.push({
        x: rnd() * W, y,
        rx: 14 + rnd() * 30, ry: 2.4 + rnd() * 4,
        rot: (rnd() - 0.5) * 0.1,
        color: pick2(s.accent, rnd),
        alpha: 0.2 + rnd() * 0.3,
        depth: (y - horizon) / (H - horizon)
      });
    }

    // -- 场景专属主体 --
    if (state.scene === 'lily') {
      // 睡莲浮萍群 + 花朵
      const clusters = 6 + (rnd() * 4) | 0;
      for (let c = 0; c < clusters; c++) {
        const cx = rnd() * W, cy = horizon + rnd() * (H - horizon) * 0.85;
        const r = 40 + rnd() * 90;
        for (let i = 0; i < 26 + rnd() * 30; i++) {
          const ang = rnd() * Math.PI * 2;
          const rr = r * Math.sqrt(rnd());
          dabs.push({
            x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr * 0.45,
            rx: 9 + rnd() * 20, ry: 4 + rnd() * 8,
            rot: ang,
            color: pick2(['#5f8f6d', '#7fae82', '#4a7a5e', '#93bd90'], rnd),
            alpha: 0.55 + rnd() * 0.35,
            depth: 0.8
          });
        }
        if (rnd() > 0.35) {
          for (let i = 0; i < 14; i++) {
            const ang = rnd() * Math.PI * 2, rr = rnd() * 16;
            dabs.push({
              x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr * 0.5 - 3,
              rx: 4 + rnd() * 7, ry: 3 + rnd() * 5,
              rot: rnd() * Math.PI,
              color: pick2(s.accent, rnd),
              alpha: 0.75 + rnd() * 0.25,
              depth: 0.9
            });
          }
        }
      }
    } else if (state.scene === 'sunrise') {
      // 太阳 + 橙色倒影柱
      const sunX = W * (0.28 + rnd() * 0.3), sunY = horizon - H * 0.06;
      for (let i = 0; i < 90; i++) {
        const ang = rnd() * Math.PI * 2, rr = rnd() * 34;
        dabs.push({
          x: sunX + Math.cos(ang) * rr, y: sunY + Math.sin(ang) * rr,
          rx: 4 + rnd() * 9, ry: 4 + rnd() * 8,
          rot: rnd() * Math.PI,
          color: pick2(['#f2683c', '#ff8a4d', '#ffb066', '#ffd9a0'], rnd),
          alpha: 0.7 + rnd() * 0.3,
          depth: 0.2
        });
      }
      for (let i = 0; i < 130; i++) {
        const y = horizon + rnd() * (H - horizon);
        dabs.push({
          x: sunX + (rnd() - 0.5) * (36 + (y - horizon) * 0.7), y,
          rx: 8 + rnd() * 20, ry: 2.6 + rnd() * 4,
          rot: (rnd() - 0.5) * 0.1,
          color: pick2(['#e2633f', '#f4a15d', '#c9754a'], rnd),
          alpha: 0.35 + rnd() * 0.35,
          depth: (y - horizon) / (H - horizon)
        });
      }
      // 剪影小舟
      const boatX = W * (0.55 + rnd() * 0.25), boatY = horizon + (H - horizon) * 0.28;
      for (let i = 0; i < 26; i++) {
        dabs.push({
          x: boatX + (rnd() - 0.5) * 80, y: boatY + (rnd() - 0.5) * 12,
          rx: 8 + rnd() * 14, ry: 2.4 + rnd() * 3,
          rot: (rnd() - 0.5) * 0.2,
          color: pick2(s.ink, rnd),
          alpha: 0.7 + rnd() * 0.3,
          depth: 0.5
        });
      }
    } else if (state.scene === 'willow') {
      // 垂柳枝帘
      const trees = 2 + (rnd() * 2) | 0;
      for (let t = 0; t < trees; t++) {
        const tx = rnd() * W;
        for (let i = 0; i < 170; i++) {
          const y = rnd() * horizon * 1.1;
          const sway = Math.sin(y * 0.02 + t) * 26;
          dabs.push({
            x: tx + sway + (rnd() - 0.5) * 44, y,
            rx: 3 + rnd() * 7, ry: 8 + rnd() * 20,
            rot: 0.1 + (rnd() - 0.5) * 0.2,
            color: pick2(['#8aa55e', '#a5bd6c', '#c9b458', '#6d8f52'], rnd),
            alpha: 0.4 + rnd() * 0.4,
            depth: 0.3
          });
        }
      }
    } else {
      // 暮色花圃团簇
      const flowers = 10 + (rnd() * 8) | 0;
      for (let f = 0; f < flowers; f++) {
        const fx = rnd() * W, fy = horizon * 0.4 + rnd() * (H - horizon * 0.4);
        for (let i = 0; i < 20; i++) {
          const ang = rnd() * Math.PI * 2, rr = rnd() * 26;
          dabs.push({
            x: fx + Math.cos(ang) * rr, y: fy + Math.sin(ang) * rr,
            rx: 4 + rnd() * 8, ry: 4 + rnd() * 7,
            rot: rnd() * Math.PI,
            color: pick2(s.accent, rnd),
            alpha: 0.5 + rnd() * 0.4,
            depth: 0.7
          });
        }
      }
    }
    return dabs;
  }

  function pick2(arr, rnd) { return arr[(rnd() * arr.length) | 0]; }

  // === 绘制一枚笔触（椭圆淡彩） ===
  function drawDab(d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot || 0);
    ctx.globalAlpha = d.alpha;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, d.rx, d.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // === 重新生成画境（reveal = 逐笔揭示动画） ===
  function regenerate(reveal) {
    ctx.clearRect(0, 0, W, H);
    // 底色
    const s = SCENES[state.scene];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, s.sky[0]);
    g.addColorStop(0.5, s.sky[s.sky.length - 1]);
    g.addColorStop(1, s.water[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const seed = (Date.now() & 0xffff) ^ (state.scene.charCodeAt(0) * 7919);
    const dabs = generateSceneDabs(seed);
    state.dabs = dabs.length;

    if (reveal) {
      state.revealQueue = dabs;
      state.revealTick = 0;
    } else {
      dabs.forEach(drawDab);
      state.revealQueue = [];
    }
    updateCounter();
  }

  // ============================================================
  // 用户笔触引擎
  // ============================================================
  function userDab(x, y, dx, dy) {
    const speed = Math.hypot(dx, dy);
    const size = state.brushSize;
    const s = SCENES[state.scene];

    if (state.brush === 'mist') {
      // 薄雾：巨大半透明柔触
      drawDab({
        x: x + rand(-8, 8), y: y + rand(-8, 8),
        rx: size * (1.8 + Math.random() * 1.4), ry: size * (0.9 + Math.random() * 0.8),
        rot: rand(-0.4, 0.4),
        color: autoColor(),
        alpha: 0.06 + state.flow * 0.1
      });
      state.dabs++;
    } else if (state.brush === 'point') {
      // 点彩：密集小圆点
      for (let i = 0; i < 3; i++) {
        drawDab({
          x: x + rand(-size, size), y: y + rand(-size * 0.6, size * 0.6),
          rx: rand(2.5, 6), ry: rand(2.5, 6),
          rot: rand(0, Math.PI),
          color: autoColor(),
          alpha: 0.4 + state.flow * 0.5
        });
        state.dabs++;
      }
    } else {
      // 落笔：速度感长触（快=细长，慢=圆润）
      const elong = clamp(speed * 0.24, 1, 5.5);
      drawDab({
        x, y,
        rx: size * (0.5 + elong * 0.42), ry: size * rand(0.32, 0.5),
        rot: Math.atan2(dy, dx),
        color: autoColor(),
        alpha: 0.3 + state.flow * 0.5
      });
      state.dabs++;
    }
    updateCounter();
  }

  function splashBurst(x, y) {
    // 溅彩：径向迸射 + 涟漪环
    const n = 26 + (Math.random() * 18) | 0;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
      const rr = rand(12, 90);
      drawDab({
        x: x + Math.cos(ang) * rr, y: y + Math.sin(ang) * rr * 0.7,
        rx: rand(3, 11), ry: rand(2.4, 8),
        rot: ang,
        color: autoColor(),
        alpha: rand(0.4, 0.9)
      });
      state.dabs++;
    }
    state.ripples.push({ x, y, r: 6, life: 1 });
    updateCounter();
  }

  // ============================================================
  // 涟漪环 & 光尘粒子
  // ============================================================
  const rippleCanvas = document.createElement('canvas');
  const rctx = rippleCanvas.getContext('2d');

  function drawRipples(dt) {
    rctx.clearRect(0, 0, W, H);
    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const rp = state.ripples[i];
      rp.r += dt * 0.42 * (1 + rp.r * 0.004);
      rp.life -= dt * 0.0016;
      if (rp.life <= 0) { state.ripples.splice(i, 1); continue; }
      const ease = 1 - Math.pow(1 - rp.life, 3);
      rctx.beginPath();
      rctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      rctx.strokeStyle = `rgba(255,255,255,${0.4 * rp.life})`;
      rctx.lineWidth = 1.6 * rp.life + 0.4;
      rctx.stroke();
      rctx.beginPath();
      rctx.arc(rp.x, rp.y, rp.r * 0.62, 0, Math.PI * 2);
      rctx.strokeStyle = `rgba(255,255,255,${0.22 * rp.life * ease})`;
      rctx.lineWidth = 1;
      rctx.stroke();
    }
    // 光尘
    for (const m of state.motes) {
      m.x += m.vx; m.y += m.vy;
      m.vx += Math.sin(m.y * 0.008 + m.phase) * 0.008;
      m.vy += Math.cos(m.x * 0.008 + m.phase) * 0.006;
      m.vx *= 0.985; m.vy *= 0.985;
      if (m.x < -20) m.x = W + 20; if (m.x > W + 20) m.x = -20;
      if (m.y < -20) m.y = H + 20; if (m.y > H + 20) m.y = -20;
      m.phase += 0.02;
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(m.phase));
      rctx.beginPath();
      rctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      rctx.fillStyle = `rgba(255,250,235,${0.28 * tw})`;
      rctx.fill();
    }
  }

  // ============================================================
  // 弹簧光标（非线性跟随）
  // ============================================================
  const cursor = { x: innerWidth / 2, y: innerHeight / 2, tx: 0, ty: 0, vx: 0, vy: 0, size: 44, targetSize: 44 };

  function updateCursor(dt) {
    // 弹簧-阻尼
    const k = 0.09, damp = 0.72;
    const ax = (cursor.tx - cursor.x) * k;
    const ay = (cursor.ty - cursor.y) * k;
    cursor.vx = (cursor.vx + ax) * damp;
    cursor.vy = (cursor.vy + ay) * damp;
    cursor.x += cursor.vx;
    cursor.y += cursor.vy;
    cursor.size = lerp(cursor.size, cursor.targetSize, 0.14);

    brushCursor.style.transform =
      `translate(${cursor.x - cursor.size / 2}px, ${cursor.y - cursor.size / 2}px)`;
    brushCursor.style.width = cursor.size + 'px';
    brushCursor.style.height = cursor.size + 'px';
  }

  // ============================================================
  // 主循环
  // ============================================================
  let lastTime = performance.now();

  function loop(now) {
    const dt = Math.min(now - lastTime, 50);
    lastTime = now;

    // 场景逐笔揭示（每帧铺陈一批，2s 内完成）
    if (state.revealQueue.length) {
      const batch = Math.max(6, Math.ceil(state.revealQueue.length * 0.035));
      for (let i = 0; i < batch && state.revealQueue.length; i++) {
        drawDab(state.revealQueue.shift());
      }
    }

    drawRipples(dt);
    updateCursor(dt);
    requestAnimationFrame(loop);
  }

  // ============================================================
  // 交互事件
  // ============================================================
  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  let hoverAcc = 0;

  atelier.addEventListener('pointermove', (e) => {
    cursor.tx = e.clientX; cursor.ty = e.clientY;
    const p = canvasPos(e);
    const dx = p.x - state.last.x, dy = p.y - state.last.y;
    state.last = p;

    if (state.brush === 'point') {
      hoverAcc += 1;
      if (hoverAcc > 3) { userDab(p.x, p.y, dx * 0.3, dy * 0.3); hoverAcc = 0; }
    } else if (state.painting) {
      userDab(p.x, p.y, dx, dy);
    }
    hideHint();
  });

  atelier.addEventListener('pointerdown', (e) => {
    const p = canvasPos(e);
    state.last = p;
    if (state.brush === 'splash') {
      splashBurst(p.x, p.y);
    } else {
      state.painting = true;
      userDab(p.x, p.y, 0, 0);
    }
    brushCursor.classList.add('pressed');
    cursor.targetSize = state.brushSize * 1.6;
  });

  window.addEventListener('pointerup', () => {
    state.painting = false;
    brushCursor.classList.remove('pressed');
    cursor.targetSize = 44;
  });

  window.addEventListener('pointermove', (e) => {
    cursor.tx = e.clientX; cursor.ty = e.clientY;
  });

  // === 控制台事件 ===
  sceneRow.addEventListener('click', (e) => {
    const btn = e.target.closest('.scene-btn');
    if (!btn) return;
    sceneRow.querySelectorAll('.scene-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.scene = btn.dataset.scene;
    document.body.dataset.mood = state.scene;
    sceneLabel.textContent = SCENES[state.scene].label;
    footHint.textContent = SCENES[state.scene].hint;
    buildPalette();
    regenerate(true);
    scrambleTitle();
  });

  brushRow.addEventListener('click', (e) => {
    const btn = e.target.closest('.brush-btn');
    if (!btn) return;
    brushRow.querySelectorAll('.brush-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.brush = btn.dataset.brush;
    footMode.textContent = BRUSH_NAMES[state.brush];
  });

  sizeRange.addEventListener('input', () => {
    state.brushSize = +sizeRange.value;
    sizeVal.textContent = sizeRange.value;
    cursor.targetSize = state.brushSize * 1.6;
  });
  flowRange.addEventListener('input', () => {
    state.flow = +flowRange.value;
    flowVal.textContent = (+flowRange.value).toFixed(2);
  });

  document.getElementById('regenBtn').addEventListener('click', () => regenerate(true));

  document.getElementById('clearBtn').addEventListener('click', () => {
    state.revealQueue = [];
    ctx.clearRect(0, 0, W, H);
    const s = SCENES[state.scene];
    ctx.fillStyle = s.sky[1];
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    state.dabs = 0;
    updateCounter();
  });

  document.getElementById('saveBtn').addEventListener('click', () => {
    // 合成：画布 + 涟漪层 → PNG
    const out = document.createElement('canvas');
    out.width = canvas.width; out.height = canvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#0c0f14';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    octx.drawImage(rippleCanvas, 0, 0, out.width / DPR, out.height / DPR);
    const a = document.createElement('a');
    a.download = `monet-immerse-${state.scene}-${Date.now()}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  });

  // === 调色板 ===
  function buildPalette() {
    paletteEl.innerHTML = '';
    const pal = currentPalette();
    const auto = document.createElement('div');
    auto.className = 'pd active';
    auto.title = '自动轮换';
    auto.style.background = 'conic-gradient(from 0deg, ' + pal.join(', ') + ')';
    auto.addEventListener('click', () => {
      state.colorIdx = -1;
      paletteEl.querySelectorAll('.pd').forEach(p => p.classList.remove('active'));
      auto.classList.add('active');
    });
    paletteEl.appendChild(auto);
    pal.forEach((c, i) => {
      const d = document.createElement('div');
      d.className = 'pd';
      d.style.background = c;
      d.title = c;
      d.addEventListener('click', () => {
        state.colorIdx = i;
        paletteEl.querySelectorAll('.pd').forEach(p => p.classList.remove('active'));
        d.classList.add('active');
      });
      paletteEl.appendChild(d);
    });
  }

  // === 计数器 ===
  function updateCounter() {
    strokeCounter.textContent = String(Math.min(state.dabs, 9999)).padStart(4, '0') + ' dabs';
  }

  // === 标题乱码揭示 ===
  function scrambleTitle() {
    const el = document.querySelector('[data-scramble]');
    const target = 'Monet Immerse';
    let frame = 0;
    const total = 26;
    clearInterval(el._tick);
    el._tick = setInterval(() => {
      frame++;
      const revealed = Math.floor((frame / total) * target.length);
      let out = '';
      for (let i = 0; i < target.length; i++) {
        out += i < revealed ? target[i]
          : (target[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0]);
      }
      el.textContent = out;
      if (frame >= total) { el.textContent = target; clearInterval(el._tick); }
    }, 34);
  }

  // === 提示隐藏 ===
  let hintHidden = false;
  function hideHint() {
    if (hintHidden) return;
    hintHidden = true;
    setTimeout(() => hint.classList.add('hidden'), 1600);
  }

  // === 键盘快捷键（1-4 笔触） ===
  window.addEventListener('keydown', (e) => {
    const map = { '1': 'stroke', '2': 'point', '3': 'splash', '4': 'mist' };
    if (map[e.key]) {
      brushRow.querySelector(`[data-brush="${map[e.key]}"]`).click();
    }
  });

  // ============================================================
  // 启动
  // ============================================================
  function init() {
    // 涟漪覆盖层（与主画布同尺寸，叠加其上）
    rippleCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    atelier.insertBefore(rippleCanvas, canvas.nextSibling);
    rctx.setTransform(1, 0, 0, 1, 0, 0);

    // 光尘
    for (let i = 0; i < 36; i++) {
      state.motes.push({
        x: Math.random() * 2000, y: Math.random() * 1200,
        vx: rand(-0.3, 0.3), vy: rand(-0.2, 0.2),
        r: rand(0.8, 2.4), phase: rand(0, Math.PI * 2)
      });
    }

    buildPalette();
    resize();
    scrambleTitle();

    let resizeT;
    window.addEventListener('resize', () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => {
        rctx.setTransform(1, 0, 0, 1, 0, 0);
        resize();
      }, 180);
    });

    requestAnimationFrame(loop);
  }

  init();
})();

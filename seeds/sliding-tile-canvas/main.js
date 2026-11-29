/* ============================================================
   Sliding Tile Canvas · 滑块拼图画布
   弹簧-阻尼物理驱动的 Canvas 十五格谜题
   维护者: EDEN
   ============================================================ */

(() => {
  'use strict';

  // === 配置与主题 ===
  const THEMES = [
    {
      name: '霓虹深空',
      accent: '#7df9ff', accent2: '#b16cea',
      bg0: '#06080f', bg1: '#0b1020',
      tileA: '#12203a', tileB: '#0a1526',
      ink: '#eef2ff', glow: 'rgba(125, 249, 255, 0.5)'
    },
    {
      name: '翡翠潟湖',
      accent: '#5ef2b0', accent2: '#1f8f8f',
      bg0: '#04100c', bg1: '#082018',
      tileA: '#0e2e24', tileB: '#072019',
      ink: '#eafff5', glow: 'rgba(94, 242, 176, 0.5)'
    },
    {
      name: '熔金暮色',
      accent: '#ffb35c', accent2: '#e0565c',
      bg0: '#120806', bg1: '#221008',
      tileA: '#33200f', tileB: '#20120a',
      ink: '#fff3e4', glow: 'rgba(255, 179, 92, 0.5)'
    },
    {
      name: '冰川蓝调',
      accent: '#9db8ff', accent2: '#6f7dff',
      bg0: '#070a16', bg1: '#101628',
      tileA: '#1a2340', tileB: '#101631',
      ink: '#f0f4ff', glow: 'rgba(157, 184, 255, 0.5)'
    }
  ];

  const SPRING_K = 0.16;   // 弹簧刚度
  const SPRING_D = 0.72;   // 阻尼系数
  const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

  // === DOM Elements ===
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const statMoves = document.getElementById('statMoves');
  const statTime = document.getElementById('statTime');
  const statBest = document.getElementById('statBest');
  const themeDots = document.getElementById('themeDots');
  const sizeSeg = document.getElementById('sizeSeg');
  const btnShuffle = document.getElementById('btnShuffle');
  const btnReset = document.getElementById('btnReset');
  const btnAgain = document.getElementById('btnAgain');
  const winVeil = document.getElementById('winVeil');
  const winDetail = document.getElementById('winDetail');

  // === 游戏状态 ===
  const state = {
    size: 4,
    grid: [],          // grid[row][col] = tile 对象或 null
    tiles: [],         // 所有滑块
    moves: 0,
    solved: false,
    startedAt: null,
    timerId: null,
    best: { 3: null, 4: null, 5: null },
    themeIdx: 0,
    hoverTile: null,
    particles: [],
    ripple: null,      // 点击涟漪 { x, y, r, life }
    wobble: 0          // 胜利时的全场波能
  };

  let boardPx = 0;
  let dpr = 1;

  // === 工具函数 ===
  const lerp = (a, b, t) => a + (b - a) * t;
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  };

  // === 棋盘构建 ===
  function buildBoard(size, layoutOnly) {
    state.size = size;
    state.grid = Array.from({ length: size }, () => Array(size).fill(null));
    state.tiles = [];
    state.moves = 0;
    state.solved = false;
    state.hoverTile = null;
    state.particles = [];
    stopTimer();
    updateHUD();

    const cell = boardPx / size;
    for (let i = 0; i < size * size - 1; i++) {
      const row = Math.floor(i / size);
      const col = i % size;
      const tx = col * cell;
      const ty = row * cell;
      const tile = {
        value: i + 1,
        row, col,
        x: layoutOnly ? tx : -boardPx * 0.5, // 新局从场外弹簧入场
        y: layoutOnly ? ty : -boardPx * 0.5,
        vx: 0, vy: 0,
        tx, ty
      };
      if (layoutOnly) { tile.x = tx; tile.y = ty; }
      state.grid[row][col] = tile;
      state.tiles.push(tile);
    }
    state.grid[size - 1][size - 1] = null; // 空位
  }

  // === 洗牌（随机合法走步，保证可解） ===
  function shuffle() {
    hideWin();
    const n = state.size;
    const steps = n * n * n * 2;
    let lastDir = null;
    for (let i = 0; i < steps; i++) {
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(d => d !== lastDir);
      const d = dirs[Math.floor(Math.random() * dirs.length)];
      lastDir = [-d[0], -d[1]];
      const blank = findBlank();
      const r = blank.row + d[0];
      const c = blank.col + d[1];
      if (r < 0 || r >= n || c < 0 || c >= n) { i--; continue; }
      const t = state.grid[r][c];
      state.grid[blank.row][blank.col] = t;
      state.grid[r][c] = null;
      t.row = blank.row; t.col = blank.col;
      t.tx = t.col * (boardPx / n);
      t.ty = t.row * (boardPx / n);
    }
    state.moves = 0;
    state.solved = false;
    state.startedAt = null;
    stopTimer();
    updateHUD();
    burstAt(boardPx / 2, boardPx / 2, 26);
  }

  function findBlank() {
    for (let r = 0; r < state.size; r++)
      for (let c = 0; c < state.size; c++)
        if (!state.grid[r][c]) return { row: r, col: c };
  }

  // === 移动逻辑（同行/同列整排推移） ===
  function tryMove(tile) {
    if (state.solved || !tile) return false;
    const blank = findBlank();
    if (tile.row !== blank.row && tile.col !== blank.col) return false;

    if (tile.row === blank.row) {
      const step = tile.col < blank.col ? 1 : -1;
      for (let c = blank.col; c !== tile.col; c -= step) {
        const t = state.grid[tile.row][c - step];
        state.grid[tile.row][c] = t;
        t.col = c;
        t.tx = c * (boardPx / state.size);
      }
      state.grid[tile.row][tile.col] = null;
    } else {
      const step = tile.row < blank.row ? 1 : -1;
      for (let r = blank.row; r !== tile.row; r -= step) {
        const t = state.grid[r - step][tile.col];
        state.grid[r][tile.col] = t;
        t.row = r;
        t.ty = r * (boardPx / state.size);
      }
      state.grid[tile.row][tile.col] = null;
    }
    onMoved(tile);
    return true;
  }

  function moveFromDirection(dr, dc) {
    // 方向键：把空位相对侧的滑块推入空位
    const blank = findBlank();
    const r = blank.row + dr;
    const c = blank.col + dc;
    if (r < 0 || r >= state.size || c < 0 || c >= state.size) return;
    tryMove(state.grid[r][c]);
  }

  function onMoved(tile) {
    state.moves++;
    if (!state.startedAt) { state.startedAt = performance.now(); startTimer(); }
    bumpStat(statMoves, String(state.moves));
    const cell = boardPx / state.size;
    burstAt(tile.tx + cell / 2, tile.ty + cell / 2, 8);
    checkSolved();
  }

  function checkSolved() {
    const n = state.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const t = state.grid[r][c];
        const expected = r * n + c + 1;
        if (t ? t.value !== expected : expected !== n * n) return;
      }
    }
    state.solved = true;
    stopTimer();
    const elapsed = state.startedAt ? performance.now() - state.startedAt : 0;
    if (!state.best[n] || state.moves < state.best[n]) state.best[n] = state.moves;
    updateHUD();
    state.wobble = 1;
    // 胜利粒子礼花
    for (let i = 0; i < 5; i++) {
      setTimeout(() => burstAt(
        Math.random() * boardPx, Math.random() * boardPx * 0.6, 22
      ), i * 140);
    }
    setTimeout(() => showWin(elapsed), 750);
  }

  // === 计时器 ===
  function startTimer() {
    stopTimer();
    state.timerId = setInterval(() => {
      statTime.textContent = fmtTime(performance.now() - state.startedAt);
    }, 500);
  }

  function stopTimer() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = null;
    statTime.textContent = '00:00';
  }

  // === HUD ===
  function updateHUD() {
    statMoves.textContent = String(state.moves);
    statBest.textContent = state.best[state.size] ? String(state.best[state.size]) : '—';
  }

  function bumpStat(el, text) {
    el.textContent = text;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 320);
  }

  function showWin(elapsed) {
    winDetail.textContent = `${state.moves} moves · ${fmtTime(elapsed)}`;
    winVeil.classList.add('is-shown');
  }

  function hideWin() {
    winVeil.classList.remove('is-shown');
  }

  // === 粒子系统 ===
  function burstAt(x, y, count) {
    const theme = THEMES[state.themeIdx];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 3.5;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.2,
        life: 1,
        decay: 0.012 + Math.random() * 0.02,
        size: 1.5 + Math.random() * 3,
        color: Math.random() > 0.5 ? theme.accent : theme.accent2
      });
    }
  }

  function stepParticles() {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      p.vx *= 0.985;
      p.life -= p.decay;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  // === 渲染 ===
  function render() {
    const theme = THEMES[state.themeIdx];
    const n = state.size;
    const cell = boardPx / n;

    ctx.clearRect(0, 0, boardPx, boardPx);

    // 底盘
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    roundRect(0, 0, boardPx, boardPx, 14);
    ctx.fill();

    // 空位微光指示
    const blank = findBlank();
    if (blank) {
      const t = performance.now() / 1000;
      const pulse = 0.06 + Math.sin(t * 2.4) * 0.03;
      ctx.fillStyle = hexToRgba(theme.accent, pulse);
      roundRect(blank.col * cell + 4, blank.row * cell + 4, cell - 8, cell - 8, 10);
      ctx.fill();
    }

    // 滑块
    for (const tile of state.tiles) {
      // 弹簧-阻尼积分
      const ax = (tile.tx - tile.x) * SPRING_K - tile.vx * SPRING_D;
      const ay = (tile.ty - tile.y) * SPRING_K - tile.vy * SPRING_D;
      tile.vx += ax;
      tile.vy += ay;
      tile.x += tile.vx;
      tile.y += tile.vy;

      drawTile(tile, theme, cell, blank);
    }

    // 点击涟漪
    if (state.ripple) {
      const r = state.ripple;
      r.r += 6;
      r.life -= 0.04;
      if (r.life > 0) {
        ctx.globalAlpha = r.life * 0.5;
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        state.ripple = null;
      }
    }

    stepParticles();
    drawParticles();

    // 胜利波能衰减
    if (state.wobble > 0) state.wobble = Math.max(0, state.wobble - 0.008);

    requestAnimationFrame(render);
  }

  function drawTile(tile, theme, cell, blank) {
    const inLine = blank && (tile.row === blank.row || tile.col === blank.col);
    const isHover = state.hoverTile === tile;
    const inset = 4;
    const wob = state.wobble > 0
      ? Math.sin(performance.now() / 90 + tile.value * 1.3) * state.wobble * 4
      : 0;

    ctx.save();
    ctx.translate(tile.x + wob, tile.y);

    // 可推动滑块的呼吸提示
    let alpha = inLine ? 1 : 0.55;
    if (isHover && inLine) {
      ctx.shadowColor = theme.accent;
      ctx.shadowBlur = 22;
    }

    // 玻璃态滑块主体
    const g = ctx.createLinearGradient(0, 0, cell, cell);
    g.addColorStop(0, hexToRgba(theme.accent, inLine ? 0.16 : 0.07));
    g.addColorStop(1, theme.tileB);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    roundRect(inset, inset, cell - inset * 2, cell - inset * 2, 12);
    ctx.fill();

    // 发光描边
    ctx.strokeStyle = inLine
      ? hexToRgba(theme.accent, isHover ? 0.9 : 0.35)
      : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = isHover && inLine ? 2 : 1;
    roundRect(inset, inset, cell - inset * 2, cell - inset * 2, 12);
    ctx.stroke();

    // 顶部高光
    ctx.globalAlpha = alpha * 0.5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    roundRect(inset, inset, cell - inset * 2, (cell - inset * 2) * 0.42, 12);
    ctx.fill();

    // 序号
    ctx.globalAlpha = inLine ? 1 : 0.45;
    ctx.fillStyle = inLine ? theme.ink : 'rgba(255, 255, 255, 0.4)';
    ctx.font = `${Math.floor(cell * (state.size > 4 ? 0.3 : 0.34))}px 'Share Tech Mono', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'transparent';
    if (inLine) {
      ctx.shadowColor = theme.accent;
      ctx.shadowBlur = isHover ? 14 : 4;
    }
    ctx.fillText(String(tile.value), cell / 2, cell / 2 + cell * 0.02);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function hexToRgba(hex, a) {
    const v = hex.replace('#', '');
    return `rgba(${parseInt(v.slice(0, 2), 16)}, ${parseInt(v.slice(2, 4), 16)}, ${parseInt(v.slice(4, 6), 16)}, ${a})`;
  }

  // === 指针交互（点击 + 拖拽滑动） ===
  let dragStart = null;

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * boardPx,
      y: (e.clientY - rect.top) / rect.height * boardPx
    };
  }

  function tileAt(x, y) {
    const cell = boardPx / state.size;
    const r = Math.floor(y / cell);
    const c = Math.floor(x / cell);
    if (r < 0 || r >= state.size || c < 0 || c >= state.size) return null;
    return state.grid[r][c];
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    dragStart = canvasPos(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = canvasPos(e);
    state.hoverTile = tileAt(p.x, p.y);
    if (dragStart) {
      const dx = p.x - dragStart.x;
      const dy = p.y - dragStart.y;
      const cell = boardPx / state.size;
      const thresh = cell * 0.35;
      if (Math.abs(dx) > thresh || Math.abs(dy) > thresh) {
        const t = tileAt(dragStart.x, dragStart.y);
        state.ripple = { x: dragStart.x, y: dragStart.y, r: 4, life: 1 };
        if (Math.abs(dx) > Math.abs(dy)) {
          // 水平拖拽：交换指针落点行整排
          const target = tileAt(dragStart.x + Math.sign(dx) * cell * 0.6, dragStart.y);
          tryMove(target);
        } else {
          const target = tileAt(dragStart.x, dragStart.y + Math.sign(dy) * cell * 0.6);
          tryMove(target);
        }
        dragStart = canvasPos(e);
      }
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (dragStart) {
      const p = canvasPos(e);
      state.ripple = { x: p.x, y: p.y, r: 4, life: 1 };
      tryMove(tileAt(p.x, p.y));
    }
    dragStart = null;
  });

  canvas.addEventListener('pointerleave', () => {
    state.hoverTile = null;
    dragStart = null;
  });

  // === 键盘 ===
  window.addEventListener('keydown', (e) => {
    const map = {
      ArrowUp: [1, 0],    // 空位下方的滑块向上推
      ArrowDown: [-1, 0],
      ArrowLeft: [0, 1],
      ArrowRight: [0, -1]
    };
    if (map[e.key]) {
      e.preventDefault();
      moveFromDirection(...map[e.key]);
    }
  });

  // === 主题切换 ===
  function applyTheme(idx) {
    state.themeIdx = idx;
    const t = THEMES[idx];
    const root = document.documentElement.style;
    root.setProperty('--c-accent', t.accent);
    root.setProperty('--c-accent-2', t.accent2);
    root.setProperty('--c-bg-0', t.bg0);
    root.setProperty('--c-bg-1', t.bg1);
    root.setProperty('--c-ink', t.ink);
    root.setProperty('--c-glass', 'rgba(255, 255, 255, 0.05)');
    root.setProperty('--dot-glow', t.glow);
    themeDots.querySelectorAll('.theme-dot').forEach((d, i) => {
      d.classList.toggle('is-active', i === idx);
    });
  }

  THEMES.forEach((t, i) => {
    const dot = document.createElement('button');
    dot.className = 'theme-dot' + (i === 0 ? ' is-active' : '');
    dot.title = t.name;
    dot.style.background = `linear-gradient(135deg, ${t.accent}, ${t.accent2})`;
    dot.addEventListener('click', () => applyTheme(i));
    themeDots.appendChild(dot);
  });

  // === 尺寸切换 ===
  sizeSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    sizeSeg.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    hideWin();
    buildBoard(Number(btn.dataset.size), false);
  });

  btnShuffle.addEventListener('click', shuffle);
  btnAgain.addEventListener('click', shuffle);
  btnReset.addEventListener('click', () => {
    hideWin();
    buildBoard(state.size, false);
  });

  // === 尺寸自适应 ===
  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    boardPx = Math.round(rect.width);
    canvas.width = boardPx * dpr;
    canvas.height = boardPx * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 重排目标位置
    const cell = boardPx / state.size;
    for (const t of state.tiles) {
      t.tx = t.col * cell;
      t.ty = t.row * cell;
    }
  }

  // === 启动 ===
  function init() {
    resize();
    buildBoard(4, false);
    requestAnimationFrame(render);
    // 首屏观感：入场后自动打乱
    setTimeout(() => {
      buildBoard(4, true);
      shuffle();
    }, 1400);
  }

  window.addEventListener('resize', resize);
  init();
})();

/**
 * Panel Grid Poster — 面板海报矩阵
 * 弹簧-阻尼物理驱动的面板网格微交互
 */
(() => {
  'use strict';

  // === 配置 ===
  const COLS = 10;
  const ROWS = 6;
  const COUNT = COLS * ROWS;
  const GLYPHS = ['◇', '◈', '◉', '⬡', '⋎', '⟐', '≋', '⊞', '✦', '◐', '⌘', '▦', '⊚', '⌗', '❋'];
  const WORDS = ['FORM', 'RHYTHM', 'GRID', 'SIGNAL', 'BLOOM', 'DRIFT', 'ECHO', 'PRISM', 'FLUX', 'MERIDIAN', 'NOVA', 'QUANTA'];
  const TONES = ['--tone-a', '--tone-b', '--tone-c', '--tone-d', '--tone-e'];
  const FIELD_RADIUS = 220;   // 光标力场半径 (px)
  const PALETTES = ['obsidian', 'aurora', 'ember', 'frost'];

  // === DOM 元素 ===
  const grid = document.getElementById('panel-grid');
  const stage = document.getElementById('poster-stage');
  const cursorGlow = document.getElementById('cursor-glow');
  const teleMode = document.getElementById('tele-mode');
  const telePulses = document.getElementById('tele-pulses');
  const teleFocus = document.getElementById('tele-focus');
  const teleEnergy = document.getElementById('tele-energy');
  const telePanels = document.getElementById('tele-panels');
  const metaCoord = document.getElementById('meta-coord');
  const metaClock = document.getElementById('meta-clock');
  const metaEdition = document.getElementById('meta-edition');

  // === 状态 ===
  const state = {
    mode: 'magnet',          // magnet | repel | wave
    mouseX: -9999,
    mouseY: -9999,
    hasCursor: false,
    pulses: 0,
    energy: 0,
    featured: null,
    edition: 1,
    time: 0,
  };

  const panels = [];

  // === 面板生成 ===
  function randomTone() { return TONES[Math.floor(Math.random() * TONES.length)]; }

  function createPanel(i) {
    const el = document.createElement('div');
    el.className = 'panel';
    el.dataset.index = i;
    el.style.setProperty('--enter-delay', `${(i % COLS + Math.floor(i / COLS)) * 0.028}s`);
    fillPanel(el, i);
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFeatured(el);
      emitShockwave(el);
    });
    grid.appendChild(el);
    return {
      el,
      col: i % COLS,
      row: Math.floor(i / COLS),
      sx: 0, sy: 0, sv: 0,      // 弹簧位移与速度
      lift: 0, liftV: 0,         // 抬升系数与速度
    };
  }

  function fillPanel(el, i) {
    const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    const word = WORDS[Math.floor(Math.random() * WORDS.length)];
    el.style.setProperty('--tone', `var(${randomTone()})`);
    el.innerHTML = `
      <span class="panel-idx">${String(i + 1).padStart(2, '0')}</span>
      <span class="panel-word">${word}</span>
      <span class="panel-glyph">${glyph}</span>`;
  }

  function buildGrid() {
    for (let i = 0; i < COUNT; i++) panels.push(createPanel(i));
    telePanels.textContent = COUNT;
  }

  // === 弹簧-阻尼物理循环 ===
  function physicsLoop(now) {
    const dt = Math.min((now - (physicsLoop.last || now)) / 1000, 0.05);
    physicsLoop.last = now;
    state.time += dt;

    let totalEnergy = 0;

    for (const p of panels) {
      const r = p.el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = cx - state.mouseX;
      const dy = cy - state.mouseY;
      const dist = Math.hypot(dx, dy);

      // 邻近强度（光标在场且在半径内）
      let prox = state.hasCursor ? Math.max(0, 1 - dist / FIELD_RADIUS) : 0;
      prox = prox * prox; // 平滑衰减曲线

      let targetLift = prox;
      let tx = 0, ty = 0;

      if (state.hasCursor && prox > 0.001) {
        if (state.mode === 'magnet') {
          // 磁吸：向光标方向轻微吸附 + 抬升
          const pull = prox * 26;
          const len = dist || 1;
          tx = (dx / len) * -pull;
          ty = (dy / len) * -pull;
        } else if (state.mode === 'repel') {
          // 斥力：远离光标方向推开
          const push = prox * 34;
          const len = dist || 1;
          tx = (dx / len) * push;
          ty = (dy / len) * push;
        } else {
          // 波场：邻近区域内垂直起伏
          ty = Math.sin(state.time * 2.4 + (p.col + p.row) * 0.7) * prox * 18;
          targetLift = prox * (0.6 + 0.4 * Math.sin(state.time * 3 + p.col));
        }
      }

      // 波场模式下全场保持轻微呼吸
      if (state.mode === 'wave') {
        const ambient = 0.12 + 0.1 * Math.sin(state.time * 1.6 + (p.col * 0.55 + p.row * 0.35));
        targetLift = Math.max(targetLift, ambient);
      }

      // 弹簧求解：位移 + 抬升系数
      p.sx = solveAxis(p, 'x', tx, dt);
      p.sy = solveAxis(p, 'y', ty, dt);
      p.lift = solveLift(p, targetLift, dt);

      const scale = 1 + p.lift * 0.09;
      p.el.style.transform = `translate(${p.sx.toFixed(2)}px, ${p.sy.toFixed(2)}px) scale(${scale.toFixed(3)})`;
      p.el.style.setProperty('--lift', p.lift.toFixed(3));
      p.el.style.zIndex = p.lift > 0.05 ? String(1 + Math.round(p.lift * 10)) : '';

      totalEnergy += Math.abs(p.sx) + Math.abs(p.sy) + p.lift * 10;
    }

    state.energy += (totalEnergy / COUNT - state.energy) * 0.08;
    if (teleEnergy) teleEnergy.textContent = (state.energy / 10).toFixed(2);

    requestAnimationFrame(physicsLoop);
  }

  // 双轴弹簧求解（每个面板独立的 x/y 速度分量）
  const axisState = new WeakMap();
  function solveAxis(p, axis, target, dt) {
    let store = axisState.get(p);
    if (!store) { store = { vx: 0, vy: 0 }; axisState.set(p, store); }
    const key = axis === 'x' ? 'sx' : 'sy';
    const vKey = axis === 'x' ? 'vx' : 'vy';
    const stiffness = 0.09, damping = 0.86;
    store[vKey] += (target - p[key]) * stiffness;
    store[vKey] *= damping;
    return p[key] + store[vKey];
  }

  function solveLift(p, target, dt) {
    p.liftV += (target - p.lift) * 0.1;
    p.liftV *= 0.82;
    return p.lift + p.liftV;
  }

  // === 冲击波 ===
  function emitShockwave(originEl) {
    const or = originEl.getBoundingClientRect();
    const ox = or.left + or.width / 2;
    const oy = or.top + or.height / 2;
    sweepFrom(ox, oy);
  }

  function sweepFrom(x, y) {
    state.pulses++;
    telePulses.textContent = state.pulses;
    for (const p of panels) {
      const r = p.el.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      const delay = d * 0.55; // 距离即延迟 → 行进波前
      setTimeout(() => {
        p.el.classList.remove('pulse');
        void p.el.offsetWidth; // 重启动画
        p.el.classList.add('pulse');
        // 波前瞬时抬升
        p.liftV += 0.9;
      }, delay);
    }
  }

  // === 聚焦面板 ===
  function toggleFeatured(el) {
    if (state.featured === el) {
      el.classList.remove('featured');
      state.featured = null;
      teleFocus.textContent = '—';
      return;
    }
    if (state.featured) state.featured.classList.remove('featured');
    el.classList.add('featured');
    state.featured = el;
    const idx = el.dataset.index;
    const word = el.querySelector('.panel-word').textContent;
    teleFocus.textContent = `#${String(Number(idx) + 1).padStart(2, '0')} ${word}`;
    scrambleReveal(el.querySelector('.panel-word'), word);
  }

  // === 洗牌 ===
  function shuffle() {
    const btn = document.getElementById('shuffle-btn');
    btn.classList.remove('spinning');
    void btn.offsetWidth;
    btn.classList.add('spinning');

    if (state.featured) { state.featured.classList.remove('featured'); state.featured = null; teleFocus.textContent = '—'; }

    panels.forEach((p, i) => {
      setTimeout(() => {
        p.el.classList.add('shuffle-out');
        setTimeout(() => {
          fillPanel(p.el, Number(p.el.dataset.index));
          p.el.classList.remove('shuffle-out');
          p.el.style.setProperty('--enter-delay', '0s');
          p.el.style.animation = 'none';
          void p.el.offsetWidth;
          p.el.style.animation = '';
        }, 420);
      }, i * 6);
    });

    state.edition++;
    metaEdition.textContent = `EDITION ${String(state.edition).padStart(3, '0')} — GENERATIVE POSTER`;
    scrambleReveal(metaEdition, metaEdition.textContent);
  }

  // === 乱码揭示 ===
  const SCRAMBLE_CHARS = '█▓▒░◇◈⌗⌘≡#%&@$§';
  function scrambleReveal(el, finalText) {
    const start = performance.now();
    const dur = 700;
    function tick(now) {
      const t = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const revealed = Math.floor(eased * finalText.length);
      let out = finalText.slice(0, revealed);
      for (let i = revealed; i < finalText.length; i++) {
        out += finalText[i] === ' ' ? ' ' : SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
      }
      el.textContent = out;
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // === 模式与配色切换 ===
  function bindModeButtons() {
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.mode = btn.dataset.mode;
        teleMode.textContent = state.mode.toUpperCase();
        scrambleReveal(teleMode, teleMode.textContent);
      });
    });
  }

  function bindPalette() {
    document.querySelectorAll('.swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
        sw.classList.add('active');
        document.body.dataset.theme = sw.dataset.theme;
        sweepFrom(window.innerWidth / 2, window.innerHeight / 2);
      });
    });
  }

  // === 光标与指针 ===
  function bindPointer() {
    window.addEventListener('pointermove', (e) => {
      state.mouseX = e.clientX;
      state.mouseY = e.clientY;
      state.hasCursor = true;
      cursorGlow.style.left = `${e.clientX}px`;
      cursorGlow.style.top = `${e.clientY}px`;
      metaCoord.textContent = `x:${String(Math.round(e.clientX)).padStart(4, '0')} y:${String(Math.round(e.clientY)).padStart(4, '0')}`;
    });

    window.addEventListener('pointerleave', () => { state.hasCursor = false; });

    // 点击舞台空白处：以点击点为圆心发射冲击波
    stage.addEventListener('click', (e) => {
      sweepFrom(e.clientX, e.clientY);
    });
  }

  // === 时钟 ===
  function startClock() {
    setInterval(() => {
      const d = new Date();
      metaClock.textContent = [d.getHours(), d.getMinutes(), d.getSeconds()]
        .map((n) => String(n).padStart(2, '0')).join(':');
    }, 1000);
  }

  // === 初始化 ===
  function init() {
    buildGrid();
    bindModeButtons();
    bindPalette();
    bindPointer();
    document.getElementById('shuffle-btn').addEventListener('click', shuffle);
    startClock();
    scrambleReveal(document.querySelector('.brand-title'), 'PANEL GRID.');
    requestAnimationFrame(physicsLoop);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

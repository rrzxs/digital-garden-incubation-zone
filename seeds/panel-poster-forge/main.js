/* ============================================================
   Panel Poster Forge · 面板海报锻炉
   弹簧-阻尼物理驱动 · 光标力场 · 冲击波级联 · 乱码揭示
   Maintainer: EDEN
   ============================================================ */
(function () {
  'use strict';

  // === DOM Elements ===
  const grid = document.getElementById('posterGrid');
  const headlineInput = document.getElementById('headlineInput');
  const castBtn = document.getElementById('castBtn');
  const shuffleBtn = document.getElementById('shuffleBtn');
  const modeGroup = document.getElementById('modeGroup');
  const themeGroup = document.getElementById('themeGroup');
  const editionValue = document.getElementById('editionValue');
  const fieldReadout = document.getElementById('fieldReadout');
  const shell = document.getElementById('posterShell');

  // === Config ===
  const COLS = 12;
  const ROWS = 6;
  const PANEL_COUNT = COLS * ROWS;
  const GLYPHS = '⧉◇△□▽○⬡⌁≋⌘⊚⊞⊟⊕⧖⧗⋈⌗';
  const SCRAMBLE = '▚▞▛#%&@$§¥∑∆◊¤░▒▓';
  const FIELD_RADIUS = 190;
  const SPRING_K = 0.09;
  const SPRING_D = 0.82;
  const THEMES = ['obsidian', 'aurora', 'ember', 'abyss'];

  // === State ===
  let mode = 'magnet';
  let edition = 1;
  const panels = [];
  const mouse = { x: -9999, y: -9999, inside: false };
  const shockwaves = [];
  let fieldEnergy = 0;

  // === Utils ===
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  function mapGlyphsToPanels(text) {
    const chars = (text || 'FORGE').toUpperCase().replace(/\s+/g, ' ').split('');
    const layout = new Array(PANEL_COUNT).fill('');
    if (!chars.length) return layout;
    // 居中排布：字符行从中间行开始
    const textRows = Math.ceil(chars.length / COLS);
    const startRow = Math.max(0, ((ROWS - textRows) / 2) | 0);
    chars.forEach((ch, i) => {
      const row = startRow + ((i / COLS) | 0);
      if (row < ROWS) layout[row * COLS + i] = ch;
    });
    return layout;
  }

  // === Panel Factory ===
  function createPanels() {
    grid.innerHTML = '';
    panels.length = 0;
    const layout = mapGlyphsToPanels(headlineInput.value);
    const frag = document.createDocumentFragment();

    for (let i = 0; i < PANEL_COUNT; i++) {
      const el = document.createElement('div');
      el.className = 'panel cast-in';
      el.style.animationDelay = (i % COLS) * 28 + ((i / COLS) | 0) * 55 + 'ms';
      const glyph = document.createElement('span');
      glyph.className = 'glyph';
      glyph.textContent = layout[i] || pick(GLYPHS);
      el.appendChild(glyph);
      // 光泽追踪点
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--lx', ((e.clientX - r.left) / r.width) * 100 + '%');
        el.style.setProperty('--ly', ((e.clientY - r.top) / r.height) * 100 + '%');
      });
      frag.appendChild(el);
      panels.push({
        el,
        glyph,
        target: glyph.textContent,
        home: { x: 0, y: 0, r: 0, s: 1 },
        pos: { x: 0, y: 0, r: 0, s: 1 },
        vel: { x: rand(-2, 2), y: rand(-2, 2), r: 0, s: 0 },
        scrambleUntil: 0,
        scrambled: false
      });
    }
    grid.appendChild(frag);
  }

  // === 乱码揭示 ===
  function scrambleReveal(text) {
    const layout = mapGlyphsToPanels(text);
    const now = performance.now();
    panels.forEach((p, i) => {
      p.target = layout[i] || pick(GLYPHS);
      p.scrambleUntil = now + rand(300, 1400);
      p.scrambled = true;
    });
  }

  // === 冲击波 ===
  function detonate(x, y) {
    shockwaves.push({ x, y, t: 0, max: 620 });
  }

  // === 物理循环 ===
  function tick() {
    const now = performance.now();
    let energyAcc = 0;
    const gridRect = grid.getBoundingClientRect();

    for (let w = shockwaves.length - 1; w >= 0; w--) {
      shockwaves[w].t += 16;
      if (shockwaves[w].t > shockwaves[w].max) shockwaves.splice(w, 1);
    }

    panels.forEach((p) => {
      // 乱码阶段
      if (p.scrambled) {
        if (now < p.scrambleUntil) {
          p.glyph.textContent = Math.random() < 0.4 ? pick(SCRAMBLE) : p.glyph.textContent;
        } else {
          p.glyph.textContent = p.target;
          p.scrambled = false;
        }
      }

      const r = p.el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;

      // 光标力场
      let fx = 0, fy = 0;
      if (mouse.inside) {
        const dx = cx - mouse.x;
        const dy = cy - mouse.y;
        const dist = Math.hypot(dx, dy);
        if (dist < FIELD_RADIUS && dist > 0.5) {
          const fall = 1 - dist / FIELD_RADIUS;
          const force = fall * fall * 26;
          switch (mode) {
            case 'magnet':
              fx -= (dx / dist) * force;
              fy -= (dy / dist) * force;
              break;
            case 'repel':
              fx += (dx / dist) * force;
              fy += (dy / dist) * force;
              break;
            case 'wave':
              fx += Math.sin(dist * 0.05 + now * 0.004) * force * (dx / dist);
              fy += Math.sin(dist * 0.05 + now * 0.004) * force * (dy / dist);
              break;
            case 'vortex': {
              const tangential = force * 1.4;
              const pull = force * 0.35;
              fx += (-dy / dist) * tangential - (dx / dist) * pull;
              fy += (dx / dist) * tangential - (dy / dist) * pull;
              break;
            }
          }
          energyAcc += fall;
        }
      }

      // 冲击波
      shockwaves.forEach((w) => {
        const dx = cx - w.x;
        const dy = cy - w.y;
        const dist = Math.hypot(dx, dy);
        const front = (w.t / w.max) * 640;
        const band = Math.abs(dist - front);
        if (band < 90 && dist > 1) {
          const push = (1 - band / 90) * (1 - w.t / w.max) * 42;
          fx += (dx / dist) * push;
          fy += (dy / dist) * push;
        }
      });

      // 弹簧-阻尼积分
      p.vel.x = (p.vel.x + (p.home.x + fx - p.pos.x) * SPRING_K) * SPRING_D;
      p.vel.y = (p.vel.y + (p.home.y + fy - p.pos.y) * SPRING_K) * SPRING_D;
      p.vel.r = (p.vel.r + (-p.pos.r - p.pos.r * 0.02) * SPRING_K) * SPRING_D;
      p.pos.x += p.vel.x;
      p.pos.y += p.vel.y;
      p.pos.r = (p.pos.r += p.vel.r);

      const speed = Math.hypot(p.vel.x, p.vel.y);
      const lift = Math.min(1, speed * 0.04);
      p.pos.s = 1 + lift * 0.28;
      const bright = 1 + lift * 1.1;
      const blur = Math.min(2.2, lift * 2.2);

      p.el.style.transform =
        `translate3d(${p.pos.x.toFixed(2)}px, ${p.pos.y.toFixed(2)}px, 0) ` +
        `rotate(${p.pos.r.toFixed(2)}deg) scale(${p.pos.s.toFixed(3)})`;
      p.el.style.filter = `brightness(${bright.toFixed(2)}) blur(${blur.toFixed(2)}px)`;
      p.el.style.zIndex = lift > 0.12 ? 2 : 1;
    });

    fieldEnergy += (Math.min(1, energyAcc / PANEL_COUNT * 3) - fieldEnergy) * 0.08;
    fieldReadout.textContent =
      `FIELD ${fieldEnergy.toFixed(2)} · PANELS ${PANEL_COUNT} · MODE ${mode.toUpperCase()}`;

    requestAnimationFrame(tick);
  }

  // === 事件绑定 ===
  shell.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.inside = true;
  });
  shell.addEventListener('pointerleave', () => { mouse.inside = false; });

  shell.addEventListener('pointerdown', (e) => {
    detonate(e.clientX, e.clientY);
  });

  castBtn.addEventListener('click', () => {
    scrambleReveal(headlineInput.value);
    bumpEdition();
  });

  headlineInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') castBtn.click();
  });

  shuffleBtn.addEventListener('click', () => {
    shuffle();
    bumpEdition();
  });

  function shuffle() {
    // 洗牌：面板乱序交换目标字符并重演铸造动画
    const texts = panels.map((p) => p.target);
    for (let i = texts.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [texts[i], texts[j]] = [texts[j], texts[i]];
    }
    const now = performance.now();
    panels.forEach((p, i) => {
      p.target = texts[i];
      p.scrambleUntil = now + rand(200, 1200);
      p.scrambled = true;
      p.vel.x = rand(-14, 14);
      p.vel.y = rand(-14, 14);
      p.el.classList.remove('cast-in');
      void p.el.offsetWidth; // reflow 重启动画
      p.el.classList.add('cast-in');
      p.el.style.animationDelay = rand(0, 400) + 'ms';
    });
  }

  function bumpEdition() {
    edition = (edition % 999) + 1;
    editionValue.textContent = '#' + String(edition).padStart(3, '0');
    editionValue.classList.add('tick');
    setTimeout(() => editionValue.classList.remove('tick'), 450);
  }

  modeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    mode = btn.dataset.mode;
    modeGroup.querySelectorAll('.seg').forEach((s) => s.classList.toggle('active', s === btn));
  });

  themeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme]');
    if (!btn) return;
    document.body.dataset.theme = btn.dataset.theme;
    themeGroup.querySelectorAll('.seg').forEach((s) => s.classList.toggle('active', s === btn));
  });

  // === Keyboard: 数字键切换主题 ===
  window.addEventListener('keydown', (e) => {
    const idx = parseInt(e.key, 10) - 1;
    if (idx >= 0 && idx < THEMES.length) {
      document.body.dataset.theme = THEMES[idx];
      themeGroup.querySelectorAll('.seg').forEach((s) =>
        s.classList.toggle('active', s.dataset.theme === THEMES[idx]));
    }
  });

  // === Boot ===
  createPanels();
  setTimeout(() => scrambleReveal(headlineInput.value), 600);
  requestAnimationFrame(tick);
})();

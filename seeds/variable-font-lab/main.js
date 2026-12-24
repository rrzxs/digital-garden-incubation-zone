/* ============================================================
   Variable Font Lab — 可变字体实验室
   每个字形都是弹簧振子：光标力场 / 波浪 / 呼吸 / 静默
   弹簧-阻尼物理 + 冲击波行进波前 + 粒子流场 + 乱码揭示
   ============================================================ */
(function () {
  'use strict';

  // === DOM Elements ===
  const specimenEl = document.getElementById('specimen');
  const stageEl = document.getElementById('stage');
  const textInput = document.getElementById('text-input');
  const btnApply = document.getElementById('btn-apply');
  const btnShock = document.getElementById('btn-shock');
  const btnCopy = document.getElementById('btn-copy');
  const familyGroup = document.getElementById('family-group');
  const modeGroup = document.getElementById('mode-group');
  const themeGroup = document.getElementById('theme-group');
  const sliderBase = document.getElementById('slider-base');
  const sliderAmp = document.getElementById('slider-amp');
  const sliderSize = document.getElementById('slider-size');
  const sliderTrack = document.getElementById('slider-track');
  const valBase = document.getElementById('val-base');
  const valAmp = document.getElementById('val-amp');
  const valSize = document.getElementById('val-size');
  const valTrack = document.getElementById('val-track');
  const hudMode = document.getElementById('hud-mode');
  const hudFamily = document.getElementById('hud-family');
  const hudGlyphs = document.getElementById('hud-glyphs');
  const titleEl = document.getElementById('title-text');
  const toastEl = document.getElementById('toast');
  const fieldCanvas = document.getElementById('field-canvas');
  const fieldCtx = fieldCanvas.getContext('2d');

  // === State ===
  const state = {
    family: 'Inter',
    mode: 'proximity',
    base: 400,
    amp: 500,
    size: 72,
    tracking: 0,
    mouse: { x: -9999, y: -9999, inside: false },
    time: 0
  };

  const GLYPH_POOL = '▚▞█▓▒░#%&@$*+=<>/\\|';
  const glyphs = []; // { el, text, wght, vel, target }

  // === Utilities ===
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // === Glyph Construction ===
  function buildGlyphs(text) {
    specimenEl.textContent = '';
    glyphs.length = 0;
    const chars = Array.from(text.slice(0, 42));
    chars.forEach((ch) => {
      const span = document.createElement('span');
      span.className = 'glyph';
      span.textContent = ch;
      specimenEl.appendChild(span);
      glyphs.push({
        el: span,
        text: ch,
        wght: state.base,
        vel: 0,
        target: state.base,
        shock: 0
      });
    });
    hudGlyphs.textContent = glyphs.length + ' GLYPHS';
  }

  // === Spring Physics Loop ===
  const STIFF = 0.09;
  const DAMP = 0.82;

  function computeTargets() {
    const t = state.time;
    const rect = specimenEl.getBoundingClientRect();
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i];
      if (state.mode === 'proximity') {
        g.target = state.base;
        if (state.mouse.inside) {
          const r = g.el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const d = Math.hypot(cx - state.mouse.x, cy - state.mouse.y);
          const R = Math.max(rect.width, 220) * 0.32;
          if (d < R) {
            const f = Math.pow(1 - d / R, 1.6);
            g.target = clamp(state.base + state.amp * f, 100, 900);
          }
        }
      } else if (state.mode === 'wave') {
        const phase = (i / Math.max(glyphs.length, 1)) * Math.PI * 4 + t * 0.0022;
        g.target = clamp(state.base + Math.sin(phase) * state.amp * 0.5, 100, 900);
      } else if (state.mode === 'breath') {
        const pulse = (Math.sin(t * 0.0014) + 1) * 0.5;
        g.target = clamp(state.base + (pulse - 0.5) * state.amp, 100, 900);
      } else {
        g.target = state.base;
      }
    }
  }

  function stepPhysics() {
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i];
      // 弹簧-阻尼积分
      g.vel += (g.target - g.wght) * STIFF;
      g.vel *= DAMP;
      g.wght += g.vel;
      // 冲击波衰减
      if (g.shock > 0.01) g.shock *= 0.94;
      const w = clamp(g.wght + g.shock, 100, 900);
      g.el.style.fontVariationSettings = "'wght' " + w.toFixed(1);
      g.el.style.opacity = (0.72 + 0.28 * (w - 100) / 800).toFixed(3);
    }
  }

  // === Shockwave (点击冲击波 · 行进波前) ===
  function triggerShockwave(px, py) {
    const origin = { x: px, y: py, t: performance.now() };
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i];
      const r = g.el.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py);
      const delay = d * 0.55; // 波前传播延迟 ms
      g.el.classList.add('shocking');
      setTimeout(() => {
        g.shock += rand(150, 420);
        g.vel += rand(-60, 60);
      }, delay);
      setTimeout(() => g.el.classList.remove('shocking'), delay + 500);
    }
    ripples.push({ x: origin.x, y: origin.y, t: origin.t });
    if (typeof FieldParticles !== 'undefined') FieldParticles.burst(origin.x, origin.y);
  }

  // === Canvas: Ripples + Particle Field ===
  const ripples = [];
  const FieldParticles = (function () {
    const particles = [];
    function spawn() {
      particles.push({
        x: Math.random() * fieldCanvas.width,
        y: Math.random() * fieldCanvas.height,
        vx: rand(-0.15, 0.15),
        vy: rand(-0.15, 0.15),
        life: 1,
        r: rand(0.6, 1.8)
      });
    }
    for (let i = 0; i < 70; i++) spawn();

    function burst(x, y) {
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = rand(1.5, 5);
        particles.push({
          x: x * dpr, y: y * dpr,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 1, r: rand(1, 2.4), decay: rand(0.012, 0.03)
        });
      }
    }

    function step() {
      const w = fieldCanvas.width, h = fieldCanvas.height;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        if (p.decay) {
          p.life -= p.decay;
          p.vx *= 0.96; p.vy *= 0.96;
          if (p.life <= 0) { particles.splice(i, 1); continue; }
        } else {
          if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
          if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;
        }
        fieldCtx.globalAlpha = p.life * 0.5;
        fieldCtx.beginPath();
        fieldCtx.arc(p.x, p.y, p.r * dpr, 0, Math.PI * 2);
        fieldCtx.fill();
      }
      fieldCtx.globalAlpha = 1;
    }

    return { particles, step, burst, spawn };
  })();

  let dpr = 1;

  function resizeCanvas() {
    dpr = window.devicePixelRatio || 1;
    fieldCanvas.width = window.innerWidth * dpr;
    fieldCanvas.height = window.innerHeight * dpr;
  }

  function drawRipples(now) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      const age = now - rp.t;
      const life = age / 900;
      if (life >= 1) { ripples.splice(i, 1); continue; }
      const ease = 1 - Math.pow(1 - life, 3);
      fieldCtx.strokeStyle = cssAccent();
      fieldCtx.globalAlpha = (1 - life) * 0.45;
      fieldCtx.lineWidth = (2 * (1 - life) + 0.3) * dpr;
      fieldCtx.beginPath();
      fieldCtx.arc(rp.x * dpr, rp.y * dpr, ease * 320 * dpr, 0, Math.PI * 2);
      fieldCtx.stroke();
    }
    fieldCtx.globalAlpha = 1;
  }

  function cssAccent() {
    return getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#6ea8ff';
  }

  // === Main Loop ===
  function loop(now) {
    state.time = now;
    fieldCtx.clearRect(0, 0, fieldCanvas.width, fieldCanvas.height);
    computeTargets();
    stepPhysics();
    drawRipples(now);
    FieldParticles.step();
    requestAnimationFrame(loop);
  }

  // === Scramble Reveal (乱码揭示) ===
  function scrambleReveal(el, finalText, duration) {
    const start = performance.now();
    const chars = Array.from(finalText);
    (function tick(now) {
      const p = clamp((now - start) / duration, 0, 1);
      const reveal = Math.floor(p * chars.length);
      let out = '';
      for (let i = 0; i < chars.length; i++) {
        if (chars[i] === ' ') { out += ' '; continue; }
        out += i < reveal ? chars[i] : GLYPH_POOL[(Math.random() * GLYPH_POOL.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = finalText;
    })(start);
  }

  // === Events ===
  window.addEventListener('mousemove', (e) => {
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
    const r = stageEl.getBoundingClientRect();
    state.mouse.inside = e.clientX >= r.left && e.clientX <= r.right &&
      e.clientY >= r.top && e.clientY <= r.bottom;
  });

  stageEl.addEventListener('click', (e) => {
    if (window.getSelection().toString().length > 0) return;
    triggerShockwave(e.clientX, e.clientY);
  });

  btnShock.addEventListener('click', () => {
    const r = stageEl.getBoundingClientRect();
    triggerShockwave(r.left + r.width / 2, r.top + r.height / 2);
  });

  btnApply.addEventListener('click', applyInput);
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyInput();
  });

  function applyInput() {
    const text = textInput.value.trim() || ' ';
    buildGlyphs(text);
    scrambleReveal(specimenEl, text, 700);
    setTimeout(() => {
      // 乱码揭示完成后重建（scramble 直接操作 textContent）
      buildGlyphs(text);
      glyphs.forEach((g, i) => {
        g.wght = clamp(state.base + rand(-200, 200), 100, 900);
      });
    }, 720);
  }

  // contenteditable 同步（失焦或回车时吸收编辑结果）
  specimenEl.addEventListener('blur', () => {
    const text = specimenEl.textContent.replace(/\n/g, ' ');
    textInput.value = text.slice(0, 42);
    buildGlyphs(text);
  });

  specimenEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); specimenEl.blur(); }
  });

  // 分段选择器：字体家族
  familyGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg');
    if (!btn) return;
    familyGroup.querySelectorAll('.seg').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    state.family = btn.dataset.family;
    specimenEl.style.fontFamily = "'" + state.family + "'";
    hudFamily.textContent = state.family.toUpperCase();
    glyphs.forEach((g) => { g.wght = state.base; g.vel = rand(-80, 80); });
    scrambleReveal(titleEl, 'VARIABLE FONT LAB', 600);
  });

  // 分段选择器：力场模式
  modeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg');
    if (!btn) return;
    modeGroup.querySelectorAll('.seg').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
    hudMode.textContent = 'MODE·' + state.mode.toUpperCase();
  });

  // 主题切换
  themeGroup.addEventListener('click', (e) => {
    const dot = e.target.closest('.theme-dot');
    if (!dot) return;
    themeGroup.querySelectorAll('.theme-dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    document.body.dataset.theme = dot.dataset.theme;
  });

  // 滑杆
  function bindSlider(slider, label, key, fmt) {
    const update = () => {
      state[key] = parseFloat(slider.value);
      label.textContent = fmt(state[key]);
      if (key === 'size') specimenEl.style.fontSize = state.size + 'px';
      if (key === 'tracking') specimenEl.style.letterSpacing = (state.tracking / 100).toFixed(3) + 'em';
    };
    slider.addEventListener('input', update);
    update();
  }
  bindSlider(sliderBase, valBase, 'base', (v) => v.toFixed(0));
  bindSlider(sliderAmp, valAmp, 'amp', (v) => v.toFixed(0));
  bindSlider(sliderSize, valSize, 'size', (v) => v.toFixed(0) + 'px');
  bindSlider(sliderTrack, valTrack, 'tracking', (v) => (v / 100).toFixed(2) + 'em');

  // 复制 CSS
  btnCopy.addEventListener('click', () => {
    const css = [
      "font-family: '" + state.family + "';",
      "font-variation-settings: 'wght' " + state.base + ";",
      'font-size: ' + state.size + 'px;',
      'letter-spacing: ' + (state.tracking / 100).toFixed(3) + 'em;',
      'transition: font-variation-settings 0.4s cubic-bezier(0.16, 1, 0.3, 1);'
    ].join('\n');
    navigator.clipboard.writeText(css).then(showToast).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = css; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy');
      ta.remove(); showToast();
    });
  });

  let toastTimer = null;
  function showToast() {
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
  }

  window.addEventListener('resize', resizeCanvas);

  // === Init ===
  resizeCanvas();
  buildGlyphs(textInput.value);
  scrambleReveal(titleEl, 'VARIABLE FONT LAB', 900);
  requestAnimationFrame(loop);
})();

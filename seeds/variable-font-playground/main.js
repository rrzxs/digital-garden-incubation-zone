/**
 * Variable Font Playground · 可变字体游乐场
 * 每个字形 = 一个弹簧-阻尼振子（wght 轴实时呼吸）
 * 免构建 Vanilla JS · maintained by EDEN
 */
(function () {
  'use strict';

  // === DOM Elements ===
  const stage = document.getElementById('stage');
  const specimen = document.getElementById('specimen');
  const textInput = document.getElementById('text-input');
  const btnApply = document.getElementById('btn-apply');
  const btnShock = document.getElementById('btn-shockwave');
  const btnCopy = document.getElementById('btn-copy');
  const familyGroup = document.getElementById('family-group');
  const modeGroup = document.getElementById('mode-group');
  const themeGroup = document.getElementById('theme-group');
  const presetGroup = document.getElementById('preset-group');
  const cssOut = document.getElementById('css-out');
  const hudMode = document.getElementById('hud-mode');
  const hudFamily = document.getElementById('hud-family');
  const hudGlyphs = document.getElementById('hud-glyphs');
  const hudWght = document.getElementById('hud-wght');
  const titleText = document.getElementById('title-text');
  const canvas = document.getElementById('field-canvas');

  const axes = {
    wght: document.getElementById('ax-wght'),
    size: document.getElementById('ax-size'),
    track: document.getElementById('ax-track'),
    amp: document.getElementById('ax-amp'),
  };
  const vals = {
    wght: document.getElementById('val-wght'),
    size: document.getElementById('val-size'),
    track: document.getElementById('val-track'),
    amp: document.getElementById('val-amp'),
  };

  // === State ===
  const state = {
    family: 'Inter',
    mode: 'proximity', // proximity | wave | pulse | freeze
    base: { wght: 400, size: 84, track: 0, amp: 100 },
    pointer: { x: -9999, y: -9999, inside: false },
    time: 0,
  };

  const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#@%&*+=/\\<>{}';
  const glyphs = []; // { el, char, home, wght, vel, target, scramble }

  // === Utilities ===
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (arr) => arr[(Math.random() * arr.length) | 0];

  function easeSpring(current, target, velocity, dt, stiffness, damping) {
    // 半隐式欧拉积分弹簧-阻尼模型
    const force = (target - current) * stiffness - velocity * damping;
    velocity += force * dt;
    return [current + velocity * dt, velocity];
  }

  // === Glyph Rendering ===
  function buildGlyphs(text) {
    specimen.innerHTML = '';
    glyphs.length = 0;
    const chars = [...text];
    chars.forEach((ch) => {
      const el = document.createElement('span');
      el.className = 'glyph' + (ch === ' ' ? ' space' : '');
      el.textContent = ch === ' ' ? '\u00A0' : ch;
      specimen.appendChild(el);
      glyphs.push({
        el,
        char: ch,
        wght: state.base.wght,
        vel: 0,
        target: state.base.wght,
        phase: Math.random() * Math.PI * 2,
        scrambleUntil: 0,
      });
    });
    hudGlyphs.textContent = glyphs.length + ' GLYPHS';
  }

  function applyStaticStyles() {
    glyphs.forEach((g) => {
      g.el.style.fontSize = state.base.size + 'px';
      g.el.style.letterSpacing = state.base.track + 'px';
      if (state.family === 'Share Tech Mono') {
        g.el.style.fontFamily = "'Share Tech Mono', monospace";
        g.el.style.fontVariationSettings = "normal";
        g.el.style.fontWeight = 400;
      } else {
        g.el.style.fontFamily = `'${state.family}', sans-serif`;
      }
    });
  }

  // === 乱码揭示 ===
  function applyWithScramble(text) {
    buildGlyphs(text);
    applyStaticStyles();
    const now = performance.now();
    glyphs.forEach((g, i) => {
      if (g.char === ' ') return;
      g.scrambleUntil = now + 300 + i * 55 + Math.random() * 200;
      g.el.classList.add('scrambling');
    });
  }

  // === 力场计算（每个字形的目标 wght） ===
  function computeTargets(now) {
    const t = now / 1000;
    const amp = state.base.amp / 100;
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i];
      let target = state.base.wght;

      if (state.mode === 'proximity' && state.pointer.inside) {
        const r = g.el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const d = Math.hypot(cx - state.pointer.x, cy - state.pointer.y);
        const radius = 260;
        if (d < radius) {
          const influence = Math.pow(1 - d / radius, 1.6);
          target = lerp(state.base.wght, state.family === 'Share Tech Mono'
            ? state.base.wght // mono 无可变轴，目标保持
            : 900, influence * amp);
          // 邻近时字号微涨，制造“呼吸”层次
          g.el.style.transform = `scale(${1 + influence * 0.06 * amp})`;
        } else {
          g.el.style.transform = '';
        }
      } else if (state.mode === 'wave') {
        const phase = t * 2.4 - i * 0.38;
        target = state.base.wght + Math.sin(phase) * 180 * amp;
        g.el.style.transform = `translateY(${Math.sin(phase - 0.6) * 6 * amp}px)`;
      } else if (state.mode === 'pulse') {
        const phase = Math.sin(t * 1.4 + g.phase);
        target = state.base.wght + phase * 200 * amp;
        g.el.style.transform = `scale(${1 + phase * 0.03 * amp})`;
      } else {
        g.el.style.transform = '';
      }

      g.target = clamp(target, 100, 900);
    }
  }

  // === 冲击波：踢一脚弹簧 ===
  function shockwave(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    const ripple = document.createElement('div');
    ripple.className = 'shock-ripple';
    ripple.style.left = (clientX - rect.left) + 'px';
    ripple.style.top = (clientY - rect.top) + 'px';
    stage.appendChild(ripple);
    setTimeout(() => ripple.remove(), 950);

    glyphs.forEach((g, i) => {
      const r = g.el.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - clientX, r.top + r.height / 2 - clientY);
      const kick = Math.max(0, 1 - d / 520);
      setTimeout(() => {
        g.vel += kick * 2200 * (state.base.amp / 100);
      }, d * 0.9); // 行进波前：距离越远越晚到达
      void i;
    });
  }

  // === 主循环 ===
  let lastT = performance.now();
  function tick(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.05);
    lastT = now;
    state.time += dt;

    // 乱码揭示刷新
    let wghtSum = 0;
    for (const g of glyphs) {
      if (g.scrambleUntil > 0) {
        if (now >= g.scrambleUntil) {
          g.el.textContent = g.char === ' ' ? '\u00A0' : g.char;
          g.el.classList.remove('scrambling');
          g.scrambleUntil = 0;
          g.vel += 1200; // 揭示完成时弹一下
        } else if (Math.random() < 0.4) {
          g.el.textContent = rand(SCRAMBLE_CHARS);
        }
      }
    }

    computeTargets(now);

    for (const g of glyphs) {
      [g.wght, g.vel] = easeSpring(g.wght, g.target, g.vel, dt, 90, 12);
      const w = clamp(g.wght, 100, 900);
      wghtSum += w;
      if (state.family !== 'Share Tech Mono') {
        g.el.style.fontVariationSettings = `'wght' ${w.toFixed(1)}`;
        g.el.style.fontWeight = w.toFixed(0);
      }
    }

    if (glyphs.length) {
      hudWght.textContent = 'wght ' + Math.round(wghtSum / glyphs.length);
    }

    drawField(dt);
    requestAnimationFrame(tick);
  }

  // === 粒子流场背景 ===
  const ctx = canvas.getContext('2d');
  const particles = [];

  function resizeCanvas() {
    canvas.width = innerWidth * devicePixelRatio;
    canvas.height = innerHeight * devicePixelRatio;
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  }

  function seedParticles() {
    particles.length = 0;
    const count = Math.min(70, Math.floor((innerWidth * innerHeight) / 22000));
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * innerWidth,
        y: Math.random() * innerHeight,
        vx: 0,
        vy: 0,
        r: 0.6 + Math.random() * 1.6,
        hue: Math.random(),
      });
    }
  }

  function drawField(dt) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const accent = getComputedStyle(document.body).getPropertyValue('--c-accent').trim() || '#6ee7ff';
    for (const p of particles) {
      const t = state.time;
      // 简易 curl 风场
      const a = Math.sin(p.x * 0.0016 + t * 0.24) + Math.cos(p.y * 0.0021 - t * 0.18);
      p.vx = lerp(p.vx, Math.cos(a * Math.PI) * 22, 0.04);
      p.vy = lerp(p.vy, Math.sin(a * Math.PI) * 22, 0.04);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -20) p.x = innerWidth + 20;
      if (p.x > innerWidth + 20) p.x = -20;
      if (p.y < -20) p.y = innerHeight + 20;
      if (p.y > innerHeight + 20) p.y = -20;
      ctx.globalAlpha = 0.16 + p.hue * 0.14;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // === CSS 输出 ===
  function refreshCssOut() {
    const w = Math.round(state.base.wght);
    const css = `font-family: '${state.family}', sans-serif;\nfont-variation-settings: 'wght' ${w};\nfont-size: ${Math.round(state.base.size)}px;\nletter-spacing: ${state.base.track}px;`;
    cssOut.textContent = css;
    return css;
  }

  // === Events ===
  stage.addEventListener('pointermove', (e) => {
    state.pointer.x = e.clientX;
    state.pointer.y = e.clientY;
    state.pointer.inside = true;
  });
  stage.addEventListener('pointerleave', () => { state.pointer.inside = false; });
  stage.addEventListener('click', (e) => shockwave(e.clientX, e.clientY));
  btnShock.addEventListener('click', () => {
    const r = stage.getBoundingClientRect();
    shockwave(r.left + r.width / 2, r.top + r.height / 2);
  });

  btnApply.addEventListener('click', () => {
    const text = textInput.value.trim() || 'Type something';
    applyWithScramble(text);
  });
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btnApply.click();
  });

  familyGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg');
    if (!btn) return;
    familyGroup.querySelectorAll('.seg').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    state.family = btn.dataset.family;
    hudFamily.textContent = state.family === 'Share Tech Mono' ? 'TECH MONO' : state.family.toUpperCase();
    applyStaticStyles();
    refreshCssOut();
  });

  modeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg');
    if (!btn) return;
    modeGroup.querySelectorAll('.seg').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
    hudMode.textContent = 'MODE·' + state.mode.toUpperCase();
  });

  themeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.theme-dot');
    if (!btn) return;
    themeGroup.querySelectorAll('.seg').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    document.body.dataset.theme = btn.dataset.theme;
  });

  presetGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    const p = btn.dataset.preset;
    const map = {
      whisper: { wght: 100, size: 96, track: 14 },
      editorial: { wght: 400, size: 84, track: 0 },
      poster: { wght: 900, size: 110, track: -2 },
      spaced: { wght: 300, size: 64, track: 28 },
    };
    Object.assign(state.base, map[p]);
    for (const key of ['wght', 'size', 'track']) {
      axes[key].value = state.base[key];
      syncSliderFill(axes[key]);
      vals[key].textContent = fmtVal(key, state.base[key]);
    }
    applyStaticStyles();
    refreshCssOut();
    // 预设切换时全体字形弹一下
    glyphs.forEach((g) => { g.vel += 900; });
  });

  btnCopy.addEventListener('click', async () => {
    const css = refreshCssOut();
    try {
      await navigator.clipboard.writeText(css);
      cssOut.classList.add('copied');
      setTimeout(() => cssOut.classList.remove('copied'), 900);
    } catch (_) { /* 剪贴板不可用时静默 */ }
  });

  function fmtVal(key, v) {
    return key === 'track' ? Number(v).toFixed(1) : String(Math.round(v));
  }

  function syncSliderFill(input) {
    const min = +input.min;
    const max = +input.max;
    const pct = ((+input.value - min) / (max - min)) * 100;
    input.style.setProperty('--fill', pct + '%');
  }

  for (const key of Object.keys(axes)) {
    axes[key].addEventListener('input', () => {
      state.base[key] = +axes[key].value;
      vals[key].textContent = fmtVal(key, axes[key].value);
      syncSliderFill(axes[key]);
      applyStaticStyles();
      refreshCssOut();
    });
    syncSliderFill(axes[key]);
    vals[key].textContent = fmtVal(key, axes[key].value);
  }

  window.addEventListener('resize', () => {
    resizeCanvas();
    seedParticles();
  });

  // === Title 乱码揭示 ===
  function scrambleTitle() {
    const target = titleText.textContent;
    const chars = [...target];
    let frame = 0;
    const totalFrames = chars.length * 3 + 14;
    const timer = setInterval(() => {
      frame++;
      let out = '';
      chars.forEach((c, i) => {
        const revealAt = i * 3 + 8;
        out += frame >= revealAt ? c : rand(SCRAMBLE_CHARS);
      });
      titleText.textContent = out;
      if (frame >= totalFrames) {
        clearInterval(timer);
        titleText.textContent = target;
      }
    }, 42);
  }

  // === Init ===
  function init() {
    resizeCanvas();
    seedParticles();
    buildGlyphs(textInput.value);
    applyStaticStyles();
    refreshCssOut();
    scrambleTitle();
    requestAnimationFrame(tick);
  }

  init();
})();

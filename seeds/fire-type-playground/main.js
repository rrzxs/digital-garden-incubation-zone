/* ═══════════════════════════════════════════════════════════════
   Fire Type Playground · 火系精灵游乐场
   火灵 = 弹簧-阻尼驱动的活体焰核 + 余烬粒子发射器
  maintainer: EDEN
   ═══════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  // === DOM Elements ===
  const canvas = document.getElementById('fire-canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const cursorRing = document.getElementById('cursor-ring');
  const cursorDot = document.getElementById('cursor-dot');
  const whisperLayer = document.getElementById('whisper-layer');
  const glyphLayer = document.getElementById('glyph-layer');
  const roMode = document.getElementById('ro-mode');
  const roSprites = document.getElementById('ro-sprites');
  const roEmbers = document.getElementById('ro-embers');
  const roHeat = document.getElementById('ro-heat');
  const modeGroup = document.getElementById('mode-group');
  const paletteGroup = document.getElementById('palette-group');
  const sliderIntensity = document.getElementById('slider-intensity');
  const sliderPopulation = document.getElementById('slider-population');
  const valIntensity = document.getElementById('val-intensity');
  const valPopulation = document.getElementById('val-population');
  const btnIgnite = document.getElementById('btn-ignite');
  const btnWhisper = document.getElementById('btn-whisper');
  const titleEl = document.getElementById('title-target');
  const body = document.body;

  // === State ===
  const state = {
    mode: 'follow',            // follow | wander | orbit | frenzy
    palette: 'ember',
    intensity: 0.62,           // 0.1 ~ 1 全局能量
    population: 5,             // 火灵数量
    time: 0,
    heat: 36.5,                // 读数（伪温度）
    pointer: { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0, down: false, downAt: 0 },
    ring: { x: innerWidth / 2, y: innerHeight / 2 },
    dpr: Math.min(devicePixelRatio || 1, 2),
  };

  const PALETTES = {
    ember:  { core: '#fff6e0', mid: '#ffb347', outer: '#ff5e3a', deep: '#d61c3c' },
    ghost:  { core: '#eafcff', mid: '#7fd8ff', outer: '#3a7bff', deep: '#6a2bff' },
    witch:  { core: '#f2fff0', mid: '#a8f5a0', outer: '#2fd977', deep: '#0f8f6b' },
    violet: { core: '#fdf4ff', mid: '#e3a8ff', outer: '#c04dff', deep: '#7a1fd6' },
  };

  const WHISPERS = [
    '火从不问归宿', '灰烬里也住着光', '再微弱的焰也烧穿黑夜',
    '我在等风，也在等你', '燃烧是一种诚实的活法', '别怕，暖着呢',
    '每颗火星都是句号，也是逗号', '低一点，再低一点，火在说话',
  ];

  const sprites = [];   // 火灵
  const embers = [];    // 余烬粒子
  const waves = [];     // 冲击波

  // === Utilities ===
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  // 轻量伪噪声（多正弦叠加，够火用）
  function noise(t, seed = 0) {
    return (
      Math.sin(t * 1.7 + seed * 13.37) * 0.5 +
      Math.sin(t * 3.1 + seed * 7.77) * 0.3 +
      Math.sin(t * 5.9 + seed * 3.14) * 0.2
    );
  }

  function resize() {
    canvas.width = innerWidth * state.dpr;
    canvas.height = innerHeight * state.dpr;
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  // === FireSprite · 火系精灵 ===
  class FireSprite {
    constructor(index) {
      this.index = index;
      this.seed = Math.random() * 100;
      this.x = rand(innerWidth * 0.2, innerWidth * 0.8);
      this.y = rand(innerHeight * 0.25, innerHeight * 0.7);
      this.vx = 0;
      this.vy = 0;
      this.scale = rand(0.8, 1.25);
      this.breath = rand(0, TAU);
      this.wobble = rand(0, TAU);
      this.spawnT = state.time; // 出生时刻（入场绽放）
    }

    target() {
      const p = state.pointer;
      const t = state.time;
      switch (state.mode) {
        case 'follow': {
          // 循迹：围绕光标呈柔和环布
          const a = (this.index / Math.max(state.population, 1)) * TAU + t * 0.25;
          const r = 92 + noise(t * 0.6, this.seed) * 26;
          return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.72 };
        }
        case 'wander': {
          // 漫游：各自的利萨如领地
          const cx = innerWidth * (0.3 + 0.4 * (0.5 + 0.5 * Math.sin(this.seed)));
          const cy = innerHeight * (0.32 + 0.3 * (0.5 + 0.5 * Math.cos(this.seed * 2)));
          return {
            x: cx + Math.sin(t * 0.32 + this.seed) * innerWidth * 0.18,
            y: cy + Math.sin(t * 0.47 + this.seed * 2.3) * innerHeight * 0.14,
          };
        }
        case 'orbit': {
          // 环绕：全体绕光标公转
          const a = t * (0.55 + this.index * 0.05) + this.seed;
          const r = 130 + Math.sin(t * 0.8 + this.seed) * 34;
          return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.8 };
        }
        case 'frenzy': {
          // 狂燃：高频抖动 + 被光标斥力驱赶
          const dx = this.x - p.x, dy = this.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          const push = 190 / Math.max(d * 0.02, 1);
          return {
            x: this.x + (dx / d) * push + noise(t * 4, this.seed) * 60,
            y: this.y + (dy / d) * push + noise(t * 4.6, this.seed + 5) * 46,
          };
        }
      }
    }

    update(dt) {
      const tgt = this.target();
      // 弹簧-阻尼（非线性追随，带惯性 overshoot）
      const k = state.mode === 'frenzy' ? 5.2 : 2.4;
      const damp = state.mode === 'frenzy' ? 4.6 : 5.4;
      this.vx += ((tgt.x - this.x) * k - this.vx * damp) * dt;
      this.vy += ((tgt.y - this.y) * k - this.vy * damp) * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.breath += dt * (1.6 + state.intensity * 2.2);
      this.wobble += dt * 6;
    }

    draw(ctx, pal) {
      const t = state.time;
      // 出生入场：0.9s 绽放
      const birth = Math.min((t - this.spawnT) / 0.9, 1);
      const eased = 1 - Math.pow(1 - birth, 3);

      const breath = 1 + Math.sin(this.breath) * 0.14;
      const flick = 1 + noise(t * 7, this.seed) * 0.08;
      const R = 34 * this.scale * breath * flick * (0.55 + state.intensity * 0.6) * eased;
      const swayX = noise(t * 2.2, this.seed + 3) * R * 0.24;
      const swayY = -Math.abs(noise(t * 1.9, this.seed + 8)) * R * 0.5;

      ctx.save();
      ctx.translate(this.x + swayX, this.y + swayY);

      // —— 外焰（形变椭圆，火舌拖尾向上）——
      ctx.globalCompositeOperation = 'lighter';
      const layers = [
        { r: R * 1.85, c: pal.deep,  a: 0.34 },
        { r: R * 1.35, c: pal.outer, a: 0.5 },
        { r: R * 0.92, c: pal.mid,   a: 0.62 },
        { r: R * 0.5,  c: pal.core,  a: 0.85 },
      ];
      for (const L of layers) {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L.r * 2);
        g.addColorStop(0, rgba(L.c, L.a));
        g.addColorStop(0.55, rgba(L.c, L.a * 0.42));
        g.addColorStop(1, rgba(L.c, 0));
        ctx.save();
        ctx.rotate(noise(t * 3.4, this.seed) * 0.22);
        ctx.scale(1 / (1 + Math.abs(swayX) / (R * 6)), 1 + R * 0.006); // 拖尾纵向拉伸
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, L.r * 2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // —— 内核亮点 ——
      const coreG = ctx.createRadialGradient(0, -R * 0.18, 0, 0, -R * 0.18, R * 0.6);
      coreG.addColorStop(0, rgba(pal.core, 0.95));
      coreG.addColorStop(1, rgba(pal.core, 0));
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.arc(0, -R * 0.18, R * 0.6, 0, TAU);
      ctx.fill();
      ctx.restore();

      // 发射余烬
      if (Math.random() < (0.24 + state.intensity * 0.5) * eased) {
        embers.push(new Ember(this.x + swayX + rand(-R * 0.4, R * 0.4), this.y + swayY, pal));
      }
    }
  }

  // === Ember · 余烬粒子 ===
  class Ember {
    constructor(x, y, pal) {
      this.x = x; this.y = y;
      this.vx = rand(-16, 16);
      this.vy = rand(-70, -26) * (0.5 + state.intensity);
      this.life = 1;
      this.decay = rand(0.5, 1.15);
      this.r = rand(1, 2.8);
      this.c = Math.random() < 0.6 ? pal.mid : pal.outer;
      this.seed = Math.random() * 10;
    }
    update(dt) {
      this.x += (this.vx + noise(state.time * 2.5, this.seed) * 22) * dt;
      this.y += this.vy * dt;
      this.vy *= (1 - dt * 0.35);
      this.life -= this.decay * dt;
    }
    draw(ctx) {
      const a = Math.max(this.life, 0);
      ctx.fillStyle = rgba(this.c, a * 0.9);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r * (0.4 + a * 0.6), 0, TAU);
      ctx.fill();
    }
  }

  // === Shockwave · 点燃冲击波 ===
  class Shockwave {
    constructor(x, y, big = false) {
      this.x = x; this.y = y;
      this.r = 0;
      this.max = big ? 460 : 220;
      this.life = 1;
      this.speed = big ? 900 : 520;
    }
    update(dt) {
      this.r += this.speed * dt;
      this.life = 1 - this.r / this.max;
    }
    draw(ctx, pal) {
      if (this.life <= 0) return;
      ctx.strokeStyle = rgba(pal.mid, this.life * 0.55);
      ctx.lineWidth = 2.4 * this.life + 0.4;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgba(pal.outer, this.life * 0.3);
      ctx.lineWidth = 8 * this.life;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r * 0.94, 0, TAU);
      ctx.stroke();
    }
  }

  // === 焰字（键入升腾） ===
  function launchGlyph(ch) {
    if (!ch || ch.length !== 1) return;
    const el = document.createElement('span');
    el.className = 'fire-glyph';
    el.textContent = ch;
    const size = rand(20, 44);
    el.style.fontSize = size + 'px';
    el.style.left = state.pointer.x + 'px';
    el.style.top = state.pointer.y + 'px';
    el.style.setProperty('--dur', rand(2.2, 3.2).toFixed(2) + 's');
    el.style.setProperty('--rot', rand(-14, 14).toFixed(1) + 'deg');
    glyphLayer.appendChild(el);
    setTimeout(() => el.remove(), 3400);
    // 焰字同时迸射余烬
    const pal = PALETTES[state.palette];
    for (let i = 0; i < 7; i++) embers.push(new Ember(state.pointer.x, state.pointer.y, pal));
  }

  // === 火语低吟 ===
  function whisper() {
    const el = document.createElement('span');
    el.className = 'whisper';
    el.textContent = WHISPERS[Math.floor(Math.random() * WHISPERS.length)];
    el.style.left = rand(innerWidth * 0.12, innerWidth * 0.78) + 'px';
    el.style.top = rand(innerHeight * 0.2, innerHeight * 0.72) + 'px';
    whisperLayer.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  // === 乱码揭示（标题） ===
  function scrambleReveal(el, finalText, dur = 1100) {
    const CH = '!<>-_\\/[]{}—=+*^?#01';
    const start = performance.now();
    (function tick() {
      const p = Math.min((performance.now() - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const reveal = Math.floor(finalText.length * eased);
      let out = '';
      for (let i = 0; i < finalText.length; i++) {
        const c = finalText[i];
        out += (i < reveal || c === ' ') ? c : CH[Math.floor(Math.random() * CH.length)];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(tick);
      else el.innerHTML = 'Fire Type <em>Playground</em>';
    })();
  }

  // === 全场点燃 ===
  function igniteAll() {
    const pal = PALETTES[state.palette];
    waves.push(new Shockwave(state.pointer.x, state.pointer.y, true));
    for (const s of sprites) {
      s.spawnT = state.time; // 重绽放
      for (let i = 0; i < 16; i++) embers.push(new Ember(s.x, s.y, pal));
    }
    for (let i = 0; i < 60; i++) {
      const e = new Ember(state.pointer.x, state.pointer.y, pal);
      e.vx = rand(-260, 260); e.vy = rand(-320, -60);
      embers.push(e);
    }
    state.heat = Math.min(state.heat + rand(8, 16), 99);
    whisper();
  }

  // === Population 同步 ===
  function syncPopulation() {
    while (sprites.length < state.population) sprites.push(new FireSprite(sprites.length));
    while (sprites.length > state.population) sprites.pop();
    sprites.forEach((s, i) => { s.index = i; });
  }

  // === Input ===
  addEventListener('pointermove', (e) => {
    const p = state.pointer;
    p.vx = e.clientX - p.x;
    p.vy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    cursorDot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  }, { passive: true });

  addEventListener('pointerdown', (e) => {
    if (e.target.closest('.hud')) return;
    state.pointer.down = true;
    state.pointer.downAt = state.time;
    body.classList.add('is-pressing');
  });

  addEventListener('pointerup', (e) => {
    if (!state.pointer.down) return;
    state.pointer.down = false;
    body.classList.remove('is-pressing');
    // 蓄力时长决定冲击波规模
    const held = state.time - state.pointer.downAt;
    waves.push(new Shockwave(e.clientX, e.clientY, held > 0.7));
    const pal = PALETTES[state.palette];
    const n = held > 0.7 ? 46 : 18;
    for (let i = 0; i < n; i++) {
      const em = new Ember(e.clientX, e.clientY, pal);
      const a = rand(0, TAU), sp = rand(60, held > 0.7 ? 420 : 240);
      em.vx = Math.cos(a) * sp; em.vy = Math.sin(a) * sp - 60;
      embers.push(em);
    }
    state.heat = Math.min(state.heat + rand(1.5, 4), 99);
  });

  // 长按蓄力：持续 0.7s 后自动全燃
  setInterval(() => {
    if (state.pointer.down && state.time - state.pointer.downAt > 0.7 && state.time - (state.pointer._lastAuto || 0) > 1.4) {
      state.pointer._lastAuto = state.time;
      waves.push(new Shockwave(state.pointer.x, state.pointer.y, true));
      const pal = PALETTES[state.palette];
      for (let i = 0; i < 26; i++) embers.push(new Ember(state.pointer.x, state.pointer.y, pal));
    }
  }, 120);

  addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    if (e.key.length === 1) launchGlyph(e.key);
  });

  // === UI Bindings ===
  modeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    modeGroup.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('is-active', b === btn));
    state.mode = btn.dataset.mode;
    body.dataset.mode = state.mode;
    roMode.textContent = state.mode.toUpperCase();
  });

  paletteGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.swatch');
    if (!btn) return;
    paletteGroup.querySelectorAll('.swatch').forEach(b => b.classList.toggle('is-active', b === btn));
    state.palette = btn.dataset.palette;
    body.dataset.palette = state.palette;
  });

  sliderIntensity.addEventListener('input', () => {
    state.intensity = sliderIntensity.value / 100;
    valIntensity.textContent = sliderIntensity.value;
  });

  sliderPopulation.addEventListener('input', () => {
    state.population = +sliderPopulation.value;
    valPopulation.textContent = sliderPopulation.value;
    syncPopulation();
  });

  btnIgnite.addEventListener('click', igniteAll);
  btnWhisper.addEventListener('click', whisper);

  // === Render Loop ===
  let last = performance.now();
  let statTimer = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    state.time += dt;

    // 光标环弹簧追随
    state.ring.x = lerp(state.ring.x, state.pointer.x, 1 - Math.pow(0.001, dt));
    state.ring.y = lerp(state.ring.y, state.pointer.y, 1 - Math.pow(0.001, dt));
    cursorRing.style.transform = `translate(${state.ring.x}px, ${state.ring.y}px)`;

    // 更新
    for (const s of sprites) s.update(dt);
    for (let i = embers.length - 1; i >= 0; i--) {
      embers[i].update(dt);
      if (embers[i].life <= 0) embers.splice(i, 1);
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      waves[i].update(dt);
      if (waves[i].life <= 0) waves.splice(i, 1);
    }
    // 余烬上限保护
    if (embers.length > 900) embers.splice(0, embers.length - 900);

    // 绘制（lighter 混合出光的加色感）
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const pal = PALETTES[state.palette];
    for (const w of waves) w.draw(ctx, pal);
    for (const s of sprites) s.draw(ctx, pal);
    ctx.globalCompositeOperation = 'lighter';
    for (const e of embers) e.draw(ctx);
    ctx.globalCompositeOperation = 'source-over';

    // 读数节流更新 + 温度缓慢回落
    state.heat = Math.max(36.5, state.heat - dt * 1.6);
    statTimer += dt;
    if (statTimer > 0.25) {
      statTimer = 0;
      roSprites.textContent = sprites.length;
      roEmbers.textContent = embers.length;
      roHeat.textContent = state.heat.toFixed(1) + '°';
    }

    requestAnimationFrame(frame);
  }

  // === Boot ===
  addEventListener('resize', resize);
  resize();
  syncPopulation();
  scrambleReveal(titleEl, 'Fire Type Playground');
  // 开场自动点火 + 首句火语
  setTimeout(() => { waves.push(new Shockwave(innerWidth / 2, innerHeight / 2, true)); whisper(); }, 600);
  setInterval(whisper, 11000);

  requestAnimationFrame(frame);
})();

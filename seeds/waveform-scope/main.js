/* ============================================================
   Waveform Scope · 波形示波镜
   光标即探针：移动调制信号，点击注入冲击波
   免构建 Vanilla JS · Canvas 渲染 · 弹簧物理
   maintainer: EDEN
   ============================================================ */
(function () {
  'use strict';

  // === 配置与状态 ===
  const TAU = Math.PI * 2;

  const MODE_META = {
    scope: { title: 'OSCILLOSCOPE', sub: '移动光标调制信号 · 点击注入冲击波' },
    lissajous: { title: 'LISSAJOUS XY', sub: '双通道相位干涉 · 光标改写频率比' },
    spectrum: { title: 'SPECTRUM', sub: '谐波瀑布 · 光标偏移谱窗' },
    particles: { title: 'PARTICLE FIELD', sub: '信号驱动粒子流场 · 点击脉冲扩散' }
  };

  const state = {
    mode: 'scope',
    wave: 'sine',
    theme: 'abyss',
    freq: 220,
    amp: 0.64,
    harmonics: 4,
    drift: 0.2,
    frozen: false,
    toneOn: false,
    time: 0,
    phase: 0,
    energy: 0,
    // 光标（视口坐标，CSS 像素）
    cursor: { x: 0, y: 0, inside: false, down: false },
    // 弹簧探针
    probe: { x: 0, y: 0, vx: 0, vy: 0 },
    // 冲击波列表
    ripples: [],
    // 粒子流场
    particles: []
  };

  // === DOM 元素 ===
  const canvas = document.getElementById('scopeCanvas');
  const ctx = canvas.getContext('2d');
  const viewport = canvas.parentElement;
  const probeEl = document.getElementById('probe');
  const probeLabel = document.getElementById('probeLabel');
  const scopeTitle = document.getElementById('scopeTitle');
  const scopeSub = document.getElementById('scopeSub');
  const rdFreq = document.getElementById('rdFreq');
  const rdAmp = document.getElementById('rdAmp');
  const rdPhase = document.getElementById('rdPhase');
  const energyBar = document.getElementById('energyBar');
  const energyVal = document.getElementById('energyVal');
  const logList = document.getElementById('logList');
  const freezeLabel = document.getElementById('freezeLabel');
  const toneLabel = document.getElementById('toneLabel');
  const btnFreeze = document.getElementById('btnFreeze');
  const btnTone = document.getElementById('btnTone');

  let cssW = 0;
  let cssH = 0;

  // === 主题色彩缓存 ===
  const palette = { ink: '#e8edf7', accent: '#4ea8ff', accent2: '#9d7bff', accent3: '#37f0c2' };

  function refreshPalette() {
    const s = getComputedStyle(document.body);
    palette.ink = s.getPropertyValue('--ink').trim();
    palette.accent = s.getPropertyValue('--accent').trim();
    palette.accent2 = s.getPropertyValue('--accent-2').trim();
    palette.accent3 = s.getPropertyValue('--accent-3').trim();
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  // === 工具 ===
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function log(msg) {
    const li = document.createElement('li');
    li.textContent = `> ${msg}`;
    logList.appendChild(li);
    while (logList.children.length > 7) logList.removeChild(logList.firstChild);
  }

  // === 画布尺寸 ===
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = viewport.getBoundingClientRect();
    cssW = rect.width;
    cssH = rect.height;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  // === 波形引擎 ===
  function sampleWave(t) {
    switch (state.wave) {
      case 'square':
        return Math.sign(Math.sin(t)) * 0.82;
      case 'saw':
        return (((t / TAU) % 1) * 2 - 1) * 0.9;
      case 'triangle':
        return Math.asin(Math.sin(t)) / (Math.PI / 2) * 0.9;
      case 'noise':
        return (Math.random() * 2 - 1) * 0.7;
      case 'sine':
      default:
        return Math.sin(t);
    }
  }

  // 谐波叠加：主波形 + n 次衰减谐波
  function sampleHarmonic(t) {
    let v = 0;
    for (let i = 1; i <= state.harmonics; i++) {
      v += sampleWave(t * i) / (i * 1.6);
    }
    return clamp(v, -1, 1);
  }

  // 冲击波对波形值的扰动（距离衰减的正弦脉冲）
  function rippleDistort(x, y, now) {
    let d = 0;
    for (const r of state.ripples) {
      const dist = Math.hypot(x - r.x, y - r.y);
      const age = now - r.t0;
      const front = age * 0.55; // 波前半径（px）
      const band = Math.abs(dist - front);
      if (band < 60) {
        const strength = (1 - age / r.life) * (1 - band / 60);
        d += Math.sin(dist * 0.08 - age * 0.02) * strength * r.power;
      }
    }
    return d;
  }

  // === 渲染：示波模式 ===
  function renderScope(now) {
    const { freq, amp } = state;
    const cycles = clamp(freq / 90, 1.5, 9);
    const points = Math.min(Math.floor(cssW / 2), 720);
    const midY = cssH / 2;
    const trace = [];

    for (let i = 0; i <= points; i++) {
      const px = (i / points) * cssW;
      const t = (i / points) * TAU * cycles + state.phase;
      let v = sampleHarmonic(t) * amp * (cssH * 0.3);
      v += rippleDistort(px, midY + v, now) * 46;
      trace.push([px, midY + v]);
    }

    // 主迹线（多层辉光）
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const passes = [
      { w: 10, c: rgba(palette.accent, 0.06) },
      { w: 5, c: rgba(palette.accent, 0.16) },
      { w: 2, c: rgba(palette.accent, 0.95) }
    ];
    for (const p of passes) {
      ctx.beginPath();
      ctx.moveTo(trace[0][0], trace[0][1]);
      for (let i = 1; i < trace.length; i++) ctx.lineTo(trace[i][0], trace[i][1]);
      ctx.strokeStyle = p.c;
      ctx.lineWidth = p.w;
      ctx.stroke();
    }

    // 采样亮点（沿迹线闪烁的采样点）
    for (let i = 0; i < 6; i++) {
      const idx = Math.floor(((now * 0.0004 + i / 6) % 1) * points);
      const [px, py] = trace[clamp(idx, 0, points)];
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, TAU);
      ctx.fillStyle = rgba(palette.accent3, 0.9);
      ctx.shadowColor = palette.accent3;
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // 触发线（左侧扫描起点标记）
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(26, midY);
    ctx.strokeStyle = rgba(palette.accent3, 0.5);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // === 渲染：利萨如模式 ===
  function renderLissajous(now) {
    const cx = cssW / 2;
    const cy = cssH / 2;
    const scale = Math.min(cssW, cssH) * 0.34;
    const ratioA = clamp(1 + Math.floor(state.cursor.x / Math.max(cssW, 1) * 5), 1, 6);
    const ratioB = clamp(1 + Math.floor(state.cursor.y / Math.max(cssH, 1) * 5), 1, 6);
    const points = 900;

    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const t = (i / points) * TAU;
      const wob = rippleDistort(cx, cy, now) * 0.4;
      const x = cx + Math.sin(t * ratioA + state.phase + wob) * scale * state.amp;
      const y = cy + Math.sin(t * ratioB + state.phase * 1.31) * scale * state.amp;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(palette.accent, 0.85);
    ctx.lineWidth = 1.6;
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 频率比徽标
    ctx.font = '13px "Share Tech Mono", monospace';
    ctx.fillStyle = rgba(palette.accent3, 0.85);
    ctx.fillText(`FX:FY = ${ratioA}:${ratioB}`, cx - 44, 30);
  }

  // === 渲染：频谱模式 ===
  function renderSpectrum(now) {
    const bars = 48;
    const gap = 4;
    const bw = (cssW - gap * (bars + 1)) / bars;
    const baseY = cssH - 36;
    const windowShift = (state.cursor.x / Math.max(cssW, 1)) * 0.5;

    for (let i = 0; i < bars; i++) {
      const t = (i / bars) * TAU * 2 + state.phase + windowShift;
      let h = Math.abs(sampleHarmonic(t)) * state.amp * (cssH * 0.55);
      h += Math.abs(rippleDistort(i * (bw + gap), baseY, now)) * 90;
      h = clamp(h, 6, cssH * 0.7);
      const x = gap + i * (bw + gap);
      const grad = ctx.createLinearGradient(0, baseY - h, 0, baseY);
      grad.addColorStop(0, rgba(palette.accent3, 0.95));
      grad.addColorStop(0.6, rgba(palette.accent, 0.85));
      grad.addColorStop(1, rgba(palette.accent2, 0.35));
      ctx.fillStyle = grad;
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 12;
      roundRect(x, baseY - h, bw, h, Math.min(4, bw / 2));
      ctx.fill();
      ctx.shadowBlur = 0;
      // 峰值帽
      ctx.fillStyle = rgba(palette.accent3, 0.9);
      ctx.fillRect(x, baseY - h - 3, bw, 2);
    }

    ctx.font = '11px "Share Tech Mono", monospace';
    ctx.fillStyle = rgba(palette.ink, 0.4);
    ctx.fillText('20 Hz', gap, cssH - 14);
    ctx.textAlign = 'right';
    ctx.fillText('20 kHz', cssW - gap, cssH - 14);
    ctx.textAlign = 'left';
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

  // === 渲染：粒子流场 ===
  function ensureParticles() {
    const target = 140;
    while (state.particles.length < target) {
      state.particles.push({
        x: Math.random() * cssW,
        y: Math.random() * cssH,
        vx: 0,
        vy: 0,
        size: 1 + Math.random() * 2.2,
        hue: Math.random()
      });
    }
    while (state.particles.length > target) state.particles.pop();
  }

  function renderParticles(dt, now) {
    ensureParticles();
    const speed = 0.4 + state.amp * 1.4;
    for (const p of state.particles) {
      // 波形流场驱动速度
      const t = (p.x / Math.max(cssW, 1)) * TAU * clamp(state.freq / 120, 2, 8) + state.phase;
      const field = sampleHarmonic(t);
      p.vx = lerp(p.vx, field * speed * 90, 0.06);
      p.vy = lerp(p.vy, Math.cos(t * 0.7) * speed * 34, 0.06);

      // 光标力场
      if (state.cursor.inside) {
        const dx = p.x - state.probe.x;
        const dy = p.y - state.probe.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 130 && dist > 0.5) {
          const f = (1 - dist / 130) * 60;
          p.vx += (dx / dist) * f * dt;
          p.vy += (dy / dist) * f * dt;
        }
      }

      // 冲击波推挤
      for (const r of state.ripples) {
        const dx = p.x - r.x;
        const dy = p.y - r.y;
        const dist = Math.hypot(dx, dy);
        const age = now - r.t0;
        const front = age * 0.55;
        if (Math.abs(dist - front) < 50 && dist > 0.5) {
          const f = (1 - age / r.life) * r.power * 220;
          p.vx += (dx / dist) * f * dt;
          p.vy += (dy / dist) * f * dt;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // 环绕包裹
      if (p.x < -10) p.x = cssW + 10;
      if (p.x > cssW + 10) p.x = -10;
      if (p.y < -10) p.y = cssH + 10;
      if (p.y > cssH + 10) p.y = -10;

      // 绘制（按 hue 在双色间插值）
      const c = p.hue < 0.5 ? palette.accent : palette.accent2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fillStyle = rgba(c, 0.5 + Math.abs(Math.sin(t)) * 0.4);
      ctx.fill();
    }
  }

  // === 渲染：冲击波环 ===
  function renderRipples(now) {
    for (const r of state.ripples) {
      const age = now - r.t0;
      const k = age / r.life;
      if (k > 1) continue;
      const ease = 1 - Math.pow(1 - k, 3); // easeOutCubic 出峰
      const rad = ease * r.radius;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, TAU);
      ctx.strokeStyle = rgba(palette.accent3, (1 - k) * 0.55);
      ctx.lineWidth = 2 * (1 - k) + 0.5;
      ctx.stroke();
      // 内辉环
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad * 0.82, 0, TAU);
      ctx.strokeStyle = rgba(palette.accent, (1 - k) * 0.3);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    state.ripples = state.ripples.filter((r) => now - r.t0 < r.life);
  }

  // === 主循环 ===
  let lastT = performance.now();

  function frame(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.05);
    lastT = now;

    // 时间推进（冻结时静止）
    if (!state.frozen) {
      state.time += dt;
      state.phase += dt * (0.6 + state.drift * 3.4);
    }

    // 探针弹簧物理（欠阻尼）
    const px = state.cursor.inside ? state.cursor.x : cssW / 2;
    const py = state.cursor.inside ? state.cursor.y : cssH / 2;
    const stiff = 120;
    const damp = 16;
    state.probe.vx += (px - state.probe.x) * stiff * dt;
    state.probe.vy += (py - state.probe.y) * stiff * dt;
    state.probe.vx *= Math.exp(-damp * dt);
    state.probe.vy *= Math.exp(-damp * dt);
    state.probe.x += state.probe.vx * dt;
    state.probe.y += state.probe.vy * dt;

    // 探针 DOM 同步（subpixel 平滑）
    probeEl.style.transform = `translate(${state.probe.x}px, ${state.probe.y}px)`;

    // 光标调制：x → 频率微调、y → 幅值微调（呼吸式插值）
    if (state.cursor.inside && !state.frozen) {
      const targetFreq = clamp(40 + (state.cursor.x / Math.max(cssW, 1)) * 760, 20, 880);
      const targetAmp = clamp(1 - state.cursor.y / Math.max(cssH, 1), 0.05, 1);
      state.freq = lerp(state.freq, targetFreq, 1 - Math.exp(-3 * dt));
      state.amp = lerp(state.amp, targetAmp, 1 - Math.exp(-3 * dt));
      syncCtrlUI();
    }

    // 清屏（带轻微拖影）
    ctx.clearRect(0, 0, cssW, cssH);

    // 按模式渲染
    if (state.mode === 'scope') renderScope(now);
    else if (state.mode === 'lissajous') renderLissajous(now);
    else if (state.mode === 'spectrum') renderSpectrum(now);
    else if (state.mode === 'particles') renderParticles(dt, now);

    renderRipples(now);

    // 能量读数（光标速度 + 冲击波活跃度）
    const speed = Math.hypot(state.probe.vx, state.probe.vy) / 1000;
    const targetEnergy = clamp(speed + state.ripples.length * 0.18 + state.amp * 0.25, 0, 1);
    state.energy = lerp(state.energy, targetEnergy, 1 - Math.exp(-4 * dt));

    // HUD 更新（限频）
    if (Math.floor(now / 100) !== Math.floor((now - dt * 1000) / 100)) {
      rdFreq.textContent = state.freq.toFixed(1);
      rdAmp.textContent = state.amp.toFixed(2);
      rdPhase.textContent = (((state.phase * 180 / Math.PI) % 360 + 360) % 360).toFixed(1);
      energyBar.style.width = `${(state.energy * 100).toFixed(1)}%`;
      energyVal.textContent = (state.energy * 9.99).toFixed(2);
      if (state.cursor.inside) {
        probeLabel.textContent = `PROBE · ${(state.cursor.x / Math.max(cssW, 1)).toFixed(2)} / ${(state.cursor.y / Math.max(cssH, 1)).toFixed(2)}`;
      }
    }

    requestAnimationFrame(frame);
  }

  // === 控件同步 ===
  const ctrlFreq = document.getElementById('ctrlFreq');
  const ctrlAmp = document.getElementById('ctrlAmp');
  const ctrlHarm = document.getElementById('ctrlHarm');
  const ctrlDrift = document.getElementById('ctrlDrift');
  const freqVal = document.getElementById('freqVal');
  const ampVal = document.getElementById('ampVal');
  const harmVal = document.getElementById('harmVal');
  const driftVal = document.getElementById('driftVal');

  function syncCtrlUI() {
    ctrlFreq.value = Math.round(state.freq);
    ctrlAmp.value = state.amp.toFixed(2);
    freqVal.textContent = `${Math.round(state.freq)} Hz`;
    ampVal.textContent = `${state.amp.toFixed(2)} Vpp`;
  }

  ctrlFreq.addEventListener('input', () => {
    state.freq = parseFloat(ctrlFreq.value);
    freqVal.textContent = `${Math.round(state.freq)} Hz`;
    if (state.toneOn) audio.setFreq(state.freq);
  });
  ctrlAmp.addEventListener('input', () => {
    state.amp = parseFloat(ctrlAmp.value);
    ampVal.textContent = `${state.amp.toFixed(2)} Vpp`;
  });
  ctrlHarm.addEventListener('input', () => {
    state.harmonics = parseInt(ctrlHarm.value, 10);
    harmVal.textContent = ctrlHarm.value;
  });
  ctrlDrift.addEventListener('input', () => {
    state.drift = parseFloat(ctrlDrift.value);
    driftVal.textContent = state.drift.toFixed(2);
  });

  // === 模式切换 ===
  document.querySelectorAll('.nav-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelector('.nav-chip.is-active').classList.remove('is-active');
      chip.classList.add('is-active');
      state.mode = chip.dataset.mode;
      const meta = MODE_META[state.mode];
      scopeTitle.textContent = meta.title;
      scopeSub.textContent = meta.sub;
      state.particles.length = 0;
      log(`mode.shift → ${state.mode}`);
    });
  });

  // === 波形切换 ===
  document.querySelectorAll('.wave-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelector('.wave-tab.is-active').classList.remove('is-active');
      tab.classList.add('is-active');
      state.wave = tab.dataset.wave;
      log(`signal.wave → ${state.wave.toUpperCase()}`);
    });
  });

  // === 主题切换 ===
  document.querySelectorAll('.theme-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      document.querySelector('.theme-dot.is-active').classList.remove('is-active');
      dot.classList.add('is-active');
      state.theme = dot.dataset.theme;
      document.body.dataset.theme = state.theme;
      refreshPalette();
      log(`palette → ${state.theme}`);
    });
  });

  // === 冻结 / 音调 ===
  btnFreeze.addEventListener('click', () => {
    state.frozen = !state.frozen;
    btnFreeze.classList.toggle('is-on', state.frozen);
    freezeLabel.textContent = state.frozen ? 'HOLD' : 'RUN';
    log(state.frozen ? 'sweep.hold — trace frozen' : 'sweep.run — trace resumed');
  });

  btnTone.addEventListener('click', () => {
    state.toneOn = !state.toneOn;
    btnTone.classList.toggle('is-on', state.toneOn);
    toneLabel.textContent = state.toneOn ? 'TONE ON' : 'TONE OFF';
    if (state.toneOn) audio.start();
    else audio.stop();
    log(state.toneOn ? `monitor.on — ${Math.round(state.freq)} Hz` : 'monitor.off');
  });

  // === 指针交互 ===
  viewport.addEventListener('pointermove', (e) => {
    const rect = viewport.getBoundingClientRect();
    state.cursor.x = clamp(e.clientX - rect.left, 0, rect.width);
    state.cursor.y = clamp(e.clientY - rect.top, 0, rect.height);
    state.cursor.inside = true;
  });
  viewport.addEventListener('pointerleave', () => {
    state.cursor.inside = false;
  });
  viewport.addEventListener('pointerdown', (e) => {
    const rect = viewport.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, rect.width);
    const y = clamp(e.clientY - rect.top, 0, rect.height);
    state.ripples.push({ x, y, t0: performance.now(), life: 1400, radius: 220, power: 1 });
    // 双击触发巨浪
    if (e.detail >= 2) {
      state.ripples.push({ x, y, t0: performance.now(), life: 2000, radius: 480, power: 1.8 });
      log('surge.inject — double impact');
    } else {
      log(`ripple.inject @ ${x.toFixed(0)},${y.toFixed(0)}`);
    }
  });

  // === Web Audio 监听音 ===
  const audio = {
    ctx: null,
    osc: null,
    gain: null,
    start() {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.osc = this.ctx.createOscillator();
        this.gain = this.ctx.createGain();
        this.osc.type = 'sine';
        this.osc.frequency.value = state.freq;
        this.gain.gain.value = 0;
        this.osc.connect(this.gain).connect(this.ctx.destination);
        this.osc.start();
      }
      this.ctx.resume();
      this.gain.gain.linearRampToValueAtTime(0.05, this.ctx.currentTime + 0.3);
    },
    stop() {
      if (!this.ctx) return;
      this.gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.2);
    },
    setFreq(f) {
      if (this.osc) this.osc.frequency.linearRampToValueAtTime(f, this.ctx.currentTime + 0.08);
    }
  };

  // === 启动 ===
  function boot() {
    refreshPalette();
    resize();
    state.probe.x = cssW / 2;
    state.probe.y = cssH / 2;
    document.querySelector(`.theme-dot[data-theme="${state.theme}"]`).classList.add('is-active');
    setTimeout(() => log('probe.linked — spring physics engaged'), 400);
    setTimeout(() => log('hint: move cursor · click · double click'), 900);
    requestAnimationFrame((t) => {
      lastT = t;
      frame(t);
    });
  }

  boot();
})();

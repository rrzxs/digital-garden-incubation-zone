/* ============================================================
   Audio Logo Kinetoscope 声波徽标活动镜
   —— 名字的确定性哈希同时铸造「音动机」与「形徽标」，
      手摇曲柄驱动一切：停摇即停摆。
   ============================================================ */
(function () {
  'use strict';

  // === DOM Elements ===
  const canvas = document.getElementById('lens-canvas');
  const ctx = canvas.getContext('2d');
  const lensFrame = document.querySelector('.lens-frame');
  const brandInput = document.getElementById('brand-input');
  const brandMark = document.getElementById('brand-mark');
  const scrambleTitle = document.getElementById('scramble-title');
  const modeSeg = document.getElementById('mode-seg');
  const themeSwatches = document.getElementById('theme-swatches');
  const tempoSlider = document.getElementById('tempo-slider');
  const tempoReadout = document.getElementById('tempo-readout');
  const spaceSlider = document.getElementById('space-slider');
  const spaceReadout = document.getElementById('space-readout');
  const teleRpm = document.getElementById('tele-rpm');
  const teleNote = document.getElementById('tele-note');
  const teleRms = document.getElementById('tele-rms');
  const teleFps = document.getElementById('tele-fps');
  const motifStrip = document.getElementById('motif-strip');
  const btnStrike = document.getElementById('btn-strike');
  const btnShuffle = document.getElementById('btn-shuffle');
  const crankEl = document.getElementById('crank');
  const crankArm = document.getElementById('crank-arm');

  // === State ===
  const state = {
    brand: 'AURORA',
    salt: 0,
    mode: 'breathe',
    tempo: 92,
    space: 0.35,
    seed: 0,
    motif: [],            // { degree, oct, dur(beats), accent }
    harmonics: [],        // 视觉谐波 { k, amp, phase }
    noteEnv: 0,           // 音符触发包络 (0..1)
    lastNoteIdx: -1,
    rms: 0,
    crankAngle: 0,        // 曲柄当前角度 rad
    crankVel: 0,          // rad/s
    crankRate: 0,         // 平滑后的转速 (0..1+)
    rotation: 0,          // 镜内累计旋转
    pointer: { x: 0, y: 0, in: false },
    shocks: [],           // 冲击波 { r, life }
    particles: [],
    palette: null,
    time: 0
  };

  const TAU = Math.PI * 2;

  // === Themes (canvas palettes) ===
  const THEMES = {
    aurora: ['#6ee7ff', '#a78bfa', '#f0abfc', '#0a0f1e'],
    abyss:  ['#22d3ee', '#3b82f6', '#34d399', '#04121c'],
    ember:  ['#fbbf24', '#fb7185', '#e879f9', '#1a0a12'],
    moss:   ['#a3e635', '#34d399', '#fcd34d', '#0a1408']
  };

  // === Utils: hash / prng / noise ===
  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 紧凑 2D Simplex 噪声
  const noise2D = (function () {
    const GRAD = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
    const p = new Uint8Array(512);
    const rnd = mulberry32(1337);
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
    return function (xin, yin) {
      let n0 = 0, n1 = 0, n2 = 0;
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s), j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const x0 = xin - (i - t), y0 = yin - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
      const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 >= 0) { t0 *= t0; const g = GRAD[p[ii + p[jj]] & 7]; n0 = t0 * t0 * (g[0] * x0 + g[1] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 >= 0) { t1 *= t1; const g = GRAD[p[ii + i1 + p[jj + j1]] & 7]; n1 = t1 * t1 * (g[0] * x1 + g[1] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 >= 0) { t2 *= t2; const g = GRAD[p[ii + 1 + p[jj + 1]] & 7]; n2 = t2 * t2 * (g[0] * x2 + g[1] * y2); }
      return 70 * (n0 + n1 + n2);
    };
  })();

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

  // === Scramble Reveal ===
  const GLYPHS = 'ABCDEFGHKMNPRSTUVXYZ0123456789#%&@+=/\\';
  function scrambleReveal(el, text) {
    let frame = 0;
    const total = text.length;
    const timer = setInterval(() => {
      frame++;
      const solved = Math.floor(frame * 0.55);
      let out = '';
      for (let i = 0; i < total; i++) {
        if (text[i] === ' ') { out += ' '; continue; }
        out += i < solved ? text[i] : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      el.textContent = out;
      if (solved >= total) clearInterval(timer);
    }, 34);
  }

  // === Audio Engine (Web Audio) ===
  const AudioEngine = {
    ctx: null,
    master: null, analyser: null, dataArr: null,
    delay: null, feedback: null,
    nextNoteTime: 0, noteIdx: 0,
    SCALE: [0, 2, 4, 7, 9], // 大调五声
    BASE: 220,

    ensure() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.6;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 6;
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 512;
      this.dataArr = new Float32Array(this.analyser.fftSize);
      this.delay = c.createDelay(1.5);
      this.delay.delayTime.value = 0.32;
      this.feedback = c.createGain();
      this.feedback.gain.value = 0.3;
      this.delay.connect(this.feedback);
      this.feedback.connect(this.delay);
      this.master.connect(comp);
      this.master.connect(this.delay);
      this.delay.connect(comp);
      comp.connect(this.analyser);
      this.analyser.connect(c.destination);
      this.nextNoteTime = c.currentTime + 0.1;
    },

    setSpace(v) { if (this.feedback) this.feedback.gain.setTargetAtTime(v * 0.55, this.ctx.currentTime, 0.1); },

    freqOf(step) {
      const oct = Math.floor(step / this.SCALE.length);
      const deg = ((step % this.SCALE.length) + this.SCALE.length) % this.SCALE.length;
      return this.BASE * Math.pow(2, this.SCALE[deg] / 12 + oct);
    },

    playNote(freq, when, dur, accent) {
      const c = this.ctx;
      const g = c.createGain();
      const filt = c.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(accent ? 3400 : 2200, when);
      filt.frequency.exponentialRampToValueAtTime(600, when + dur);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      for (const det of [-6, 6]) {
        const o = c.createOscillator();
        o.type = accent ? 'triangle' : 'sine';
        o.frequency.value = freq;
        o.detune.value = det;
        o.connect(filt);
        o.start(when); o.stop(when + dur + 0.1);
      }
      const sub = c.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = freq / 2;
      const sg = c.createGain();
      sg.gain.setValueAtTime(0.0001, when);
      sg.gain.exponentialRampToValueAtTime(accent ? 0.34 : 0.18, when + 0.03);
      sg.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      sub.connect(sg); sg.connect(filt);
      sub.start(when); sub.stop(when + dur + 0.1);
      filt.connect(g); g.connect(this.master);
    },

    // 由 crankRate 驱动的调度器：rate=0 时停摆
    schedule() {
      if (!this.ctx || state.crankRate < 0.04 || state.motif.length === 0) return;
      const c = this.ctx;
      const beat = 60 / (state.tempo * clamp(state.crankRate, 0.35, 1.6));
      while (this.nextNoteTime < c.currentTime + 0.18) {
        const note = state.motif[this.noteIdx % state.motif.length];
        const dur = beat * note.dur * 0.92;
        this.playNote(this.freqOf(note.degree), this.nextNoteTime, dur, note.accent);
        const idx = this.noteIdx % state.motif.length;
        const t = this.nextNoteTime;
        setTimeout(() => {
          state.noteEnv = 1;
          state.lastNoteIdx = idx;
          renderMotifStrip();
        }, Math.max(0, (t - c.currentTime) * 1000));
        this.nextNoteTime += beat * note.dur;
        this.noteIdx++;
      }
    },

    readRMS() {
      if (!this.analyser) return 0;
      this.analyser.getFloatTimeDomainData(this.dataArr);
      let sum = 0;
      for (let i = 0; i < this.dataArr.length; i++) sum += this.dataArr[i] * this.dataArr[i];
      return Math.sqrt(sum / this.dataArr.length);
    }
  };

  // === Generative Identity: 名字 → 动机 + 谐波 ===
  function rebuildIdentity() {
    state.seed = hashString(state.brand.toUpperCase() + '::' + state.salt);
    const rnd = mulberry32(state.seed);
    // 音动机：5~8 音，五声音阶漫步
    const len = 5 + Math.floor(rnd() * 4);
    let step = 5 + Math.floor(rnd() * 7);
    state.motif = [];
    for (let i = 0; i < len; i++) {
      step += Math.floor(rnd() * 5) - 2;
      step = clamp(step, 2, 14);
      state.motif.push({
        degree: step,
        dur: rnd() < 0.3 ? 1.5 : 1,
        accent: i === 0 || (rnd() < 0.22)
      });
    }
    // 视觉谐波：3~5 个角向谐波
    state.harmonics = [];
    const hn = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < hn; i++) {
      state.harmonics.push({
        k: 2 + Math.floor(rnd() * 7),
        amp: 0.04 + rnd() * 0.09,
        phase: rnd() * TAU
      });
    }
    // 环绕粒子
    state.particles = [];
    const pn = 46 + Math.floor(rnd() * 30);
    for (let i = 0; i < pn; i++) {
      state.particles.push({
        a: rnd() * TAU,
        r: 0.62 + rnd() * 0.42,
        size: 0.6 + rnd() * 1.8,
        speed: (0.08 + rnd() * 0.3) * (rnd() < 0.5 ? -1 : 1),
        lift: rnd() * TAU
      });
    }
    state.lastNoteIdx = -1;
    AudioEngine.noteIdx = 0;
    brandMark.textContent = state.brand.toUpperCase() || '—';
    renderMotifStrip();
  }

  function renderMotifStrip() {
    const NOTE_NAMES = ['C', 'D', 'E', 'G', 'A'];
    motifStrip.innerHTML = '';
    state.motif.forEach((n, i) => {
      const cell = document.createElement('div');
      cell.className = 'motif-cell' + (i === state.lastNoteIdx ? ' on' : '');
      const oct = Math.floor(n.degree / 5);
      cell.textContent = NOTE_NAMES[((n.degree % 5) + 5) % 5] + (oct > 0 ? '+' + oct : '');
      cell.style.height = (30 + n.degree * 6) + 'px';
      motifStrip.appendChild(cell);
    });
  }

  // === Canvas Setup ===
  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = lensFrame.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);

  function readPalette() {
    state.palette = THEMES[document.body.dataset.theme] || THEMES.aurora;
  }

  // === Interaction: Crank ===
  let crankDragging = false, lastCrankAngle = null;
  function angleOf(e, rect) {
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
  }
  crankEl.querySelector('.crank-disc').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    AudioEngine.ensure();
    crankDragging = true;
    lastCrankAngle = angleOf(e, e.currentTarget.getBoundingClientRect());
    e.currentTarget.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (!crankDragging) return;
    const a = angleOf(e, crankEl.querySelector('.crank-disc').getBoundingClientRect());
    let d = a - lastCrankAngle;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    state.crankVel += d * 26; // 摇得越快 vel 越大
    state.crankAngle += d;
    lastCrankAngle = a;
  });
  window.addEventListener('pointerup', () => { crankDragging = false; });

  // === Interaction: Lens (pointer field + shockwave) ===
  lensFrame.addEventListener('pointermove', (e) => {
    const rect = lensFrame.getBoundingClientRect();
    state.pointer.x = e.clientX - rect.left;
    state.pointer.y = e.clientY - rect.top;
    state.pointer.in = true;
  });
  lensFrame.addEventListener('pointerleave', () => { state.pointer.in = false; });
  lensFrame.addEventListener('pointerdown', (e) => {
    AudioEngine.ensure();
    const rect = lensFrame.getBoundingClientRect();
    state.shocks.push({ r: 0, life: 1, x: e.clientX - rect.left, y: e.clientY - rect.top });
    // 敲击即重音
    const note = state.motif[0];
    if (note && AudioEngine.ctx) AudioEngine.playNote(AudioEngine.freqOf(note.degree), AudioEngine.ctx.currentTime, 0.5, true);
    state.noteEnv = 1;
  });

  // === Controls ===
  brandInput.addEventListener('input', () => {
    state.brand = brandInput.value.trim() || 'EDEN';
    rebuildIdentity();
  });
  brandInput.addEventListener('change', () => scrambleReveal(scrambleTitle, '声波徽标活动镜'));

  modeSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    modeSeg.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
    document.body.dataset.mode = state.mode;
  });

  themeSwatches.addEventListener('click', (e) => {
    const sw = e.target.closest('.swatch');
    if (!sw) return;
    themeSwatches.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    document.body.dataset.theme = sw.dataset.theme;
    readPalette();
  });

  tempoSlider.addEventListener('input', () => {
    state.tempo = +tempoSlider.value;
    tempoReadout.textContent = state.tempo;
  });
  spaceSlider.addEventListener('input', () => {
    state.space = +spaceSlider.value / 100;
    spaceReadout.textContent = spaceSlider.value;
    AudioEngine.setSpace(state.space);
  });

  btnStrike.addEventListener('click', () => {
    AudioEngine.ensure();
    const rect = lensFrame.getBoundingClientRect();
    state.shocks.push({ r: 0, life: 1, x: rect.width / 2, y: rect.height / 2 });
    state.noteEnv = 1;
    const note = state.motif[Math.floor(Math.random() * state.motif.length)];
    if (note && AudioEngine.ctx) AudioEngine.playNote(AudioEngine.freqOf(note.degree), AudioEngine.ctx.currentTime, 0.6, true);
  });

  btnShuffle.addEventListener('click', () => {
    AudioEngine.ensure();
    state.salt = Math.floor(Math.random() * 99999);
    rebuildIdentity();
    scrambleReveal(brandMark, state.brand.toUpperCase());
  });

  // === Render Loop ===
  let prevTime = performance.now();
  let fpsAcc = 0, fpsFrames = 0, fpsTimer = 0;

  function frame(now) {
    const dt = Math.min((now - prevTime) / 1000, 0.05);
    prevTime = now;
    state.time += dt;

    // fps
    fpsAcc += dt; fpsFrames++; fpsTimer += dt;
    if (fpsTimer > 0.5) {
      teleFps.textContent = Math.round(fpsFrames / fpsAcc);
      fpsAcc = 0; fpsFrames = 0; fpsTimer = 0;
    }

    // 曲柄物理：摩擦衰减 + 平滑
    state.crankVel *= Math.exp(-2.2 * dt);
    state.crankRate = damp(state.crankRate, clamp(state.crankVel / 9, 0, 1.6), 5, dt);
    state.rotation += (0.12 + state.crankRate * 1.6) * dt * (state.mode === 'spin' ? 2.4 : 1);
    crankArm.style.transform = `rotate(${state.crankAngle}rad)`;
    teleRpm.textContent = (Math.abs(state.crankVel) / TAU * 60).toFixed(1);

    // 音频调度与读数
    AudioEngine.schedule();
    state.rms = damp(state.rms, AudioEngine.readRMS(), 8, dt);
    state.noteEnv = Math.max(0, state.noteEnv - dt * 2.4);
    if (state.lastNoteIdx >= 0) {
      const n = state.motif[state.lastNoteIdx];
      if (n) {
        const NAMES = ['C', 'D', 'E', 'G', 'A'];
        teleNote.textContent = NAMES[((n.degree % 5) + 5) % 5] + Math.floor(n.degree / 5) + (n.accent ? '!' : '');
      }
    }
    teleRms.textContent = state.rms.toFixed(2);

    draw(dt);
    requestAnimationFrame(frame);
  }

  function draw(dt) {
    const W = lensFrame.clientWidth, H = lensFrame.clientHeight;
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.31;
    const pal = state.palette || THEMES.aurora;
    ctx.clearRect(0, 0, W, H);

    // 镜底微光
    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.2);
    bg.addColorStop(0, 'rgba(255,255,255,0.05)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const energy = state.rms * 3 + state.noteEnv * 0.5;
    const running = state.crankRate > 0.04;

    // 模式参数
    let noiseAmp = 0.06, breatheScale = 0.06, waveSpeed = 0.7;
    if (state.mode === 'breathe') { breatheScale = 0.1; }
    if (state.mode === 'spin') { waveSpeed = 1.8; }
    if (state.mode === 'pulse') { breatheScale = 0.02; }
    if (state.mode === 'liquid') { noiseAmp = 0.22; waveSpeed = 0.35; }

    // --- 徽标主体：谐波 + 噪声 + 冲击波扰动的活体闭合形 ---
    ctx.beginPath();
    const N = 200;
    const shockInfluence = (ang, dist) => {
      let inf = 0;
      for (const s of state.shocks) {
        const d = Math.abs(dist - s.r);
        if (d < 46) inf += s.life * (1 - d / 46) * 26;
      }
      return inf;
    };
    const pointerAng = state.pointer.in ? Math.atan2(state.pointer.y - cy, state.pointer.x - cx) : 0;
    const pointerDist = state.pointer.in ? Math.hypot(state.pointer.x - cx, state.pointer.y - cy) : 0;
    for (let i = 0; i <= N; i++) {
      const ang = (i / N) * TAU;
      let r = R * (1 + Math.sin(state.time * 1.4 * waveSpeed) * breatheScale + energy * 0.16);
      for (const h of state.harmonics) {
        r += R * h.amp * Math.sin(h.k * (ang + state.rotation) + h.phase + state.time * 0.9);
      }
      r += R * noiseAmp * noise2D(Math.cos(ang + state.rotation) * 1.6 + 10, Math.sin(ang + state.rotation) * 1.6 + state.time * 0.55);
      r += shockInfluence(ang, R);
      // 光标力场：推开邻近顶点
      if (state.pointer.in) {
        let da = Math.abs(ang - pointerAng);
        da = Math.min(da, TAU - da);
        if (da < 0.7) r += (1 - da / 0.7) * 22 * clamp(1 - Math.abs(pointerDist - r) / 140, 0, 1);
      }
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const bodyGrad = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R * 1.5);
    bodyGrad.addColorStop(0, pal[0] + 'cc');
    bodyGrad.addColorStop(0.55, pal[1] + '88');
    bodyGrad.addColorStop(1, pal[2] + '22');
    ctx.fillStyle = bodyGrad;
    ctx.shadowColor = pal[1];
    ctx.shadowBlur = 26 + energy * 40;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // --- 内核 ---
    const coreR = R * (0.2 + state.noteEnv * 0.14 + Math.sin(state.time * 2.2) * 0.03);
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.4);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(0.4, pal[0] + 'aa');
    core.addColorStop(1, 'transparent');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 2.4, 0, TAU);
    ctx.fill();

    // --- 环绕粒子 ---
    for (const pt of state.particles) {
      const spd = running ? pt.speed * (0.5 + state.crankRate) : pt.speed * 0.15;
      pt.a += spd * dt * 2;
      const wob = noise2D(Math.cos(pt.a) * 2 + pt.lift, Math.sin(pt.a) * 2 + state.time * 0.4) * 12;
      const rr = R * pt.r + wob + energy * 14;
      const x = cx + Math.cos(pt.a + state.rotation * 0.4) * rr;
      const y = cy + Math.sin(pt.a + state.rotation * 0.4) * rr;
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(pt.a * 2 + state.time * 2));
      ctx.fillStyle = pal[(Math.floor(pt.lift * 10)) % 3];
      ctx.beginPath();
      ctx.arc(x, y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // --- 冲击波环 ---
    for (const s of state.shocks) {
      s.r += 340 * dt;
      s.life -= dt * 1.15;
      if (s.life <= 0) continue;
      ctx.strokeStyle = pal[0];
      ctx.globalAlpha = s.life * 0.7;
      ctx.lineWidth = 2 + s.life * 2.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.stroke();
    }
    state.shocks = state.shocks.filter(s => s.life > 0);
    ctx.globalAlpha = 1;

    // --- 刻度环（kinetoscope 表盘感）---
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-state.rotation * 0.25);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const len = i % 4 === 0 ? 10 : 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 1.85, Math.sin(a) * R * 1.85);
      ctx.lineTo(Math.cos(a) * (R * 1.85 - len), Math.sin(a) * (R * 1.85 - len));
      ctx.stroke();
    }
    ctx.restore();

    // 停摆暗幕
    if (!running) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '11px "Share Tech Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('— CRANK TO AWAKEN · 摇动手柄唤醒 —', cx, H - 26);
    }
  }

  // === Boot ===
  readPalette();
  resizeCanvas();
  rebuildIdentity();
  scrambleReveal(scrambleTitle, '声波徽标活动镜');
  requestAnimationFrame(frame);
})();

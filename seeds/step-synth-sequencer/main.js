/* ============================================================
   Step Synth Sequencer · 步进合成音序器
   Vanilla JS · Web Audio 实时合成 · 免构建
   Maintainer: EDEN
   ============================================================ */
(function () {
  'use strict';

  // === DOM Elements ===
  const $ = (sel) => document.querySelector(sel);
  const tracksEl = $('#tracks');
  const btnPlay = $('#btnPlay');
  const btnRandom = $('#btnRandom');
  const btnClear = $('#btnClear');
  const bpmSlider = $('#bpm');
  const bpmVal = $('#bpmVal');
  const swingSlider = $('#swing');
  const swingVal = $('#swingVal');
  const stepsSlider = $('#stepsCount');
  const stepsVal = $('#stepsVal');
  const stepReadout = $('#stepReadout');
  const scopeCanvas = $('#scope');
  const particleCanvas = $('#particles');
  const heroTitle = $('#heroTitle');

  // === 轨道定义 ===
  const TRACKS = [
    { id: 'kick',  name: 'KICK',  sub: '底鼓 · SINE DROP',  color: '#f472b6' },
    { id: 'snare', name: 'SNARE', sub: '军鼓 · NOISE',      color: '#fbbf24' },
    { id: 'hat',   name: 'HAT',   sub: '踩镲 · HP NOISE',   color: '#34d399' },
    { id: 'bass',  name: 'BASS',  sub: '贝斯 · SAW',        color: '#60a5fa' },
    { id: 'lead',  name: 'LEAD',  sub: '主音 · SQUARE ARP', color: '#c084fc' }
  ];
  const MAX_STEPS = 16;
  const SCALES = [
    220.0, 246.94, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0,
    493.88, 523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77
  ];

  // === 状态 ===
  const state = {
    playing: false,
    bpm: 112,
    swing: 0.12,
    steps: 16,
    current: 0,
    nextNoteTime: 0,
    grid: {},       // grid[trackId] = Uint8Array-like arrays of 0/1
    muted: {},
    theme: 'aurora'
  };

  // === 弹簧物理（播放头平滑） ===
  function makeSpring(value, stiffness, damping) {
    return {
      value, target: value, vel: 0, stiffness, damping,
      step(dt) {
        const f = (this.target - this.value) * this.stiffness - this.vel * this.damping;
        this.vel += f * dt;
        this.value += this.vel * dt;
        return this.value;
      }
    };
  }

  // ============================================================
  // Audio Engine · Web Audio 实时合成
  // ============================================================
  const AudioEngine = {
    ctx: null,
    master: null,
    analyser: null,

    ensure() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.75;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 5;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.master.connect(comp);
      comp.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    },

    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },

    // --- 底鼓：正弦下坠 ---
    kick(time) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(160, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
      gain.gain.setValueAtTime(0.9, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);
      osc.connect(gain); gain.connect(this.master);
      osc.start(time); osc.stop(time + 0.35);
    },

    // --- 军鼓：噪声 + 短音 ---
    snare(time) {
      const ctx = this.ctx;
      const len = 0.22;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = 1800; filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.55, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + len);
      noise.connect(filter); filter.connect(gain); gain.connect(this.master);
      noise.start(time); noise.stop(time + len);
      const osc = ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.value = 190;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.3, time);
      og.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
      osc.connect(og); og.connect(this.master);
      osc.start(time); osc.stop(time + 0.13);
    },

    // --- 踩镲：高通噪声 ---
    hat(time, open) {
      const ctx = this.ctx;
      const len = open ? 0.3 : 0.06;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass'; filter.frequency.value = 7500;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.28, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + len);
      noise.connect(filter); filter.connect(gain); gain.connect(this.master);
      noise.start(time); noise.stop(time + len);
    },

    // --- 贝斯：锯齿 + 低通 ---
    bass(time, stepIndex) {
      const ctx = this.ctx;
      const notes = [55, 55, 65.41, 73.42, 55, 49, 58.27, 65.41];
      const freq = notes[stepIndex % notes.length];
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth'; osc.frequency.value = freq;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, time);
      filter.frequency.exponentialRampToValueAtTime(160, time + 0.25);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.42, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
      osc.connect(filter); filter.connect(gain); gain.connect(this.master);
      osc.start(time); osc.stop(time + 0.32);
    },

    // --- 主音：方波琶音 ---
    lead(time, stepIndex) {
      const ctx = this.ctx;
      const idx = (stepIndex * 3 + Math.floor(stepIndex / 4)) % SCALES.length;
      const osc = ctx.createOscillator();
      osc.type = 'square'; osc.frequency.value = SCALES[idx];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 3200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.16, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      const delay = ctx.createDelay();
      delay.delayTime.value = 0.19;
      const fb = ctx.createGain(); fb.gain.value = 0.3;
      osc.connect(filter); filter.connect(gain); gain.connect(this.master);
      gain.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(this.master);
      osc.start(time); osc.stop(time + 0.25);
    },

    trigger(trackId, time, stepIndex) {
      switch (trackId) {
        case 'kick': this.kick(time); break;
        case 'snare': this.snare(time); break;
        case 'hat': this.hat(time, stepIndex % 4 === 2); break;
        case 'bass': this.bass(time, stepIndex); break;
        case 'lead': this.lead(time, stepIndex); break;
      }
    }
  };

  // ============================================================
  // Scheduler · 前瞻式节拍调度
  // ============================================================
  const Scheduler = {
    timer: null,
    lookahead: 0.1,
    interval: 25,

    start() {
      state.nextNoteTime = AudioEngine.ctx.currentTime + 0.06;
      state.current = 0;
      this.timer = setInterval(() => this.tick(), this.interval);
    },

    stop() { clearInterval(this.timer); this.timer = null; },

    tick() {
      const ctx = AudioEngine.ctx;
      while (state.nextNoteTime < ctx.currentTime + this.lookahead) {
        this.scheduleStep(state.current, state.nextNoteTime);
        this.advance();
      }
    },

    scheduleStep(step, time) {
      TRACKS.forEach((track) => {
        if (state.muted[track.id]) return;
        if (state.grid[track.id][step]) {
          AudioEngine.trigger(track.id, time, step);
          const delay = Math.max(0, (time - AudioEngine.ctx.currentTime) * 1000);
          setTimeout(() => UI.flashPad(track.id, step), delay);
        }
      });
      const delay = Math.max(0, (time - AudioEngine.ctx.currentTime) * 1000);
      setTimeout(() => UI.setPlayhead(step), delay);
    },

    advance() {
      const base = 60 / state.bpm / 4; // 十六分音符
      const isOff = state.current % 2 === 1;
      const dur = base * (1 + (isOff ? state.swing : -state.swing));
      state.nextNoteTime += dur;
      state.current = (state.current + 1) % state.steps;
    }
  };

  // ============================================================
  // UI · 界面构建与微交互
  // ============================================================
  const UI = {
    pads: {}, // pads[trackId][step] = element
    playheadSpring: makeSpring(0, 170, 22),

    buildTracks() {
      TRACKS.forEach((track) => {
        state.grid[track.id] = new Array(MAX_STEPS).fill(0);
        state.muted[track.id] = false;

        const row = document.createElement('div');
        row.className = 'track';
        row.dataset.track = track.id;

        const head = document.createElement('div');
        head.className = 'track-head';
        head.innerHTML = `<span class="track-name">${track.name}</span><span class="track-sub">${track.sub}</span><span class="track-color" style="background:${track.color}"></span>`;
        head.addEventListener('click', () => this.toggleMute(track.id, row));
        row.appendChild(head);

        this.pads[track.id] = [];
        for (let s = 0; s < MAX_STEPS; s++) {
          const pad = document.createElement('div');
          pad.className = 'pad' + (s % 4 === 0 ? ' beat' : '');
          pad.style.setProperty('--track-c', track.color);
          pad.style.animationDelay = `${0.1 + s * 0.025 + TRACKS.indexOf(track) * 0.04}s`;
          pad.dataset.step = s;
          pad.addEventListener('pointerenter', () => {
            if (pad.classList.contains('on')) return;
            pad.style.background = `color-mix(in srgb, ${track.color} 8%, rgba(255,255,255,0.03))`;
          });
          pad.addEventListener('pointerleave', () => {
            if (!pad.classList.contains('on')) pad.style.background = '';
          });
          pad.addEventListener('click', (e) => {
            this.togglePad(track.id, s);
            FX.ripple(e.clientX, e.clientY, track.color);
            if (state.grid[track.id][s]) {
              AudioEngine.ensure(); AudioEngine.resume();
              AudioEngine.trigger(track.id, AudioEngine.ctx.currentTime, s);
            }
          });
          row.appendChild(pad);
          this.pads[track.id].push(pad);
        }

        const mute = document.createElement('button');
        mute.className = 'track-mute';
        mute.textContent = 'M';
        mute.title = '静音';
        mute.addEventListener('click', () => this.toggleMute(track.id, row));
        row.appendChild(mute);

        tracksEl.appendChild(row);
      });
    },

    togglePad(trackId, step) {
      state.grid[trackId][step] ^= 1;
      const pad = this.pads[trackId][step];
      pad.classList.toggle('on', !!state.grid[trackId][step]);
      if (state.grid[trackId][step]) {
        pad.classList.remove('flash');
        void pad.offsetWidth;
        pad.classList.add('flash');
      }
    },

    toggleMute(trackId, row) {
      state.muted[trackId] = !state.muted[trackId];
      row.classList.toggle('muted', state.muted[trackId]);
    },

    setPlayhead(step) {
      TRACKS.forEach((track) => {
        this.pads[track.id].forEach((pad, i) => {
          pad.classList.toggle('active', i === step);
        });
      });
      this.playheadSpring.target = step;
      stepReadout.textContent = `STEP ${String(step + 1).padStart(2, '0')} / ${String(state.steps).padStart(2, '0')}`;
    },

    flashPad(trackId, step) {
      const pad = this.pads[trackId][step];
      if (!pad || !pad.classList.contains('on')) return;
      pad.classList.remove('flash');
      void pad.offsetWidth;
      pad.classList.add('flash');
    },

    applySteps(count) {
      state.steps = count;
      TRACKS.forEach((track) => {
        this.pads[track.id].forEach((pad, i) => {
          pad.classList.toggle('disabled', i >= count);
          pad.classList.toggle('active', i === state.current && i < count);
        });
      });
      stepsVal.textContent = count;
      if (state.current >= count) state.current = 0;
    },

    randomize() {
      const patterns = {
        kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        hat: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0],
        bass: [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0],
        lead: [0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]
      };
      TRACKS.forEach((track) => {
        for (let s = 0; s < MAX_STEPS; s++) {
          const base = patterns[track.id][s];
          const chance = track.id === 'lead' ? 0.15 : 0.06;
          const on = base || Math.random() < chance;
          state.grid[track.id][s] = on ? 1 : 0;
          const pad = this.pads[track.id][s];
          pad.classList.toggle('on', on);
          if (on && s < state.steps) {
            setTimeout(() => {
              pad.classList.remove('flash');
              void pad.offsetWidth;
              pad.classList.add('flash');
            }, s * 28);
          }
        }
      });
    },

    clear() {
      TRACKS.forEach((track) => {
        for (let s = 0; s < MAX_STEPS; s++) {
          state.grid[track.id][s] = 0;
          this.pads[track.id][s].classList.remove('on', 'flash');
        }
      });
    },

    setPlaying(playing) {
      state.playing = playing;
      btnPlay.classList.toggle('playing', playing);
      btnPlay.setAttribute('aria-label', playing ? '暂停' : '播放');
      if (playing) { AudioEngine.ensure(); AudioEngine.resume(); Scheduler.start(); }
      else {
        Scheduler.stop();
        TRACKS.forEach((t) => this.pads[t.id].forEach((p) => p.classList.remove('active')));
      }
    }
  };

  // ============================================================
  // Scope · 主总线波形可视化
  // ============================================================
  const Scope = {
    data: null,
    draw() {
      const canvas = scopeCanvas;
      const w = canvas.width = canvas.offsetWidth * devicePixelRatio;
      const h = canvas.height = 90 * devicePixelRatio;
      const ctx = canvas.getContext('2d');
      const styles = getComputedStyle(document.documentElement);
      const c1 = styles.getPropertyValue('--c1').trim();
      const c2 = styles.getPropertyValue('--c2').trim();
      ctx.clearRect(0, 0, w, h);

      if (!AudioEngine.analyser) {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.5 * devicePixelRatio;
        ctx.beginPath();
        ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
        ctx.stroke();
        return;
      }
      if (!this.data || this.data.length !== AudioEngine.analyser.fftSize) {
        this.data = new Uint8Array(AudioEngine.analyser.fftSize);
      }
      AudioEngine.analyser.getByteTimeDomainData(this.data);
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, c1); grad.addColorStop(1, c2);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2 * devicePixelRatio;
      ctx.shadowColor = c1; ctx.shadowBlur = 10 * devicePixelRatio;
      ctx.beginPath();
      const len = this.data.length;
      for (let i = 0; i < len; i += 2) {
        const x = (i / len) * w;
        const y = (this.data[i] / 255) * h;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  };

  // ============================================================
  // FX · 粒子流场 + 涟漪冲击波 + 乱码揭示
  // ============================================================
  const FX = {
    particles: [],
    ripples: [],

    initParticles() {
      const canvas = particleCanvas;
      canvas.width = innerWidth * devicePixelRatio;
      canvas.height = innerHeight * devicePixelRatio;
      for (let i = 0; i < 60; i++) {
        this.particles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          r: (Math.random() * 1.6 + 0.5) * devicePixelRatio,
          vx: (Math.random() - 0.5) * 0.15 * devicePixelRatio,
          vy: (Math.random() - 0.5) * 0.15 * devicePixelRatio,
          tw: Math.random() * Math.PI * 2
        });
      }
    },

    ripple(cx, cy, color) {
      this.ripples.push({ x: cx * devicePixelRatio, y: cy * devicePixelRatio, r: 0, max: 130 * devicePixelRatio, alpha: 0.7, color });
    },

    drawFX(dt) {
      const canvas = particleCanvas;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const styles = getComputedStyle(document.documentElement);
      const c1 = styles.getPropertyValue('--c1').trim();

      // 粒子流场
      this.particles.forEach((p) => {
        p.x += p.vx; p.y += p.vy; p.tw += 0.02;
        if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
        const a = 0.14 + Math.sin(p.tw) * 0.1;
        ctx.globalAlpha = Math.max(0.02, a);
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // 涟漪冲击波
      this.ripples = this.ripples.filter((r) => r.alpha > 0.01);
      this.ripples.forEach((r) => {
        r.r += (r.max - r.r) * 0.09;
        r.alpha *= 0.93;
        ctx.globalAlpha = r.alpha;
        ctx.strokeStyle = r.color || c1;
        ctx.lineWidth = 1.6 * devicePixelRatio;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    },

    // 乱码揭示标题
    scramble(el, text, duration = 1400) {
      const glyphs = '!<>-_\\/[]{}—=+*^?#$%&@ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const start = performance.now();
      (function frame(now) {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const reveal = Math.floor(eased * text.length);
        let out = text.slice(0, reveal);
        for (let i = reveal; i < text.length; i++) {
          out += glyphs[Math.floor(Math.random() * glyphs.length)];
        }
        el.textContent = out;
        if (p < 1) requestAnimationFrame(frame);
        else el.textContent = text;
      })(start);
    }
  };

  // ============================================================
  // 主循环
  // ============================================================
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    UI.playheadSpring.step(dt);
    Scope.draw();
    FX.drawFX(dt);
    requestAnimationFrame(loop);
  }

  // === 事件绑定 ===
  btnPlay.addEventListener('click', () => UI.setPlaying(!state.playing));
  btnRandom.addEventListener('click', (e) => { UI.randomize(); FX.ripple(e.clientX, e.clientY); });
  btnClear.addEventListener('click', (e) => { UI.clear(); FX.ripple(e.clientX, e.clientY); });

  bpmSlider.addEventListener('input', () => {
    state.bpm = +bpmSlider.value;
    bpmVal.textContent = state.bpm;
  });
  swingSlider.addEventListener('input', () => {
    state.swing = +swingSlider.value / 100;
    swingVal.textContent = `${swingSlider.value}%`;
  });
  stepsSlider.addEventListener('input', () => UI.applySteps(+stepsSlider.value));

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); UI.setPlaying(!state.playing); }
    if (e.key === 'r' || e.key === 'R') UI.randomize();
    if (e.key === 'c' || e.key === 'C') UI.clear();
  });

  document.querySelectorAll('.theme-dot').forEach((dot) => {
    dot.addEventListener('click', (e) => {
      document.body.dataset.theme = dot.dataset.theme;
      state.theme = dot.dataset.theme;
      document.querySelectorAll('.theme-dot').forEach((d) => d.classList.toggle('is-active', d === dot));
      FX.ripple(e.clientX, e.clientY);
    });
  });

  window.addEventListener('resize', () => {
    particleCanvas.width = innerWidth * devicePixelRatio;
    particleCanvas.height = innerHeight * devicePixelRatio;
  });

  // === 启动 ===
  UI.buildTracks();
  UI.randomize();      // 预置一版节拍，即刻可听
  UI.applySteps(16);
  FX.initParticles();
  FX.scramble(heroTitle, heroTitle.dataset.text);
  requestAnimationFrame(loop);
})();

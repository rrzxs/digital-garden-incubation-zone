/* ============================================================
   Ribbon Type Racer — 缎带打字竞速
   键入即飞驰：弹簧物理缎带轨道 + 粒子迸射 + WPM 遥测
   ============================================================ */

(function () {
    'use strict';

    // === DOM Elements ===
    const stageArea = document.getElementById('stage-area');
    const canvas = document.getElementById('ribbon-canvas');
    const ctx = canvas.getContext('2d');
    const stripTrack = document.getElementById('strip-track');
    const stripChars = document.getElementById('strip-chars');
    const stripCursor = document.getElementById('strip-cursor');
    const ribbonBody = document.getElementById('ribbon-path-body');
    const ribbonEdge = document.getElementById('ribbon-path-edge');
    const cursorBoost = document.getElementById('cursor-boost');
    const comboBurst = document.getElementById('combo-burst');
    const stageHint = document.getElementById('stage-hint');
    const countdownVeil = document.getElementById('countdown-veil');
    const countdownNum = document.getElementById('countdown-num');
    const resultVeil = document.getElementById('result-veil');
    const btnAgain = document.getElementById('btn-again');
    const btnRestart = document.getElementById('btn-restart');
    const btnShuffle = document.getElementById('btn-shuffle');
    const statWpm = document.getElementById('stat-wpm');
    const statCombo = document.getElementById('stat-combo');
    const statProgress = document.getElementById('stat-progress');
    const statBest = document.getElementById('stat-best');
    const brandTitle = document.getElementById('brand-title');
    const cursorGlow = document.getElementById('cursor-glow');

    // === Palettes ===
    const PALETTES = {
        obsidian: { a1: '#6366f1', a2: '#8b5cf6', a3: '#ec48ec', glow: 'rgba(139,92,246,0.45)' },
        aurora: { a1: '#00d4ff', a2: '#a855f7', a3: '#00ff88', glow: 'rgba(168,85,247,0.42)' },
        ember: { a1: '#f97316', a2: '#ef4444', a3: '#fbbf24', glow: 'rgba(239,68,68,0.42)' },
        frost: { a1: '#67e8f9', a2: '#a5b4fc', a3: '#e0e7ff', glow: 'rgba(165,180,252,0.42)' }
    };
    let palette = PALETTES.obsidian;

    // === Race Passages ===
    const PASSAGES = [
        'the ribbon flows beneath your fingertips and every keystroke sends a pulse of light down the track',
        'speed is not about hurrying but about becoming one with the rhythm of the words you chase',
        'letters gather like stardust along the curve of the ribbon waiting for your hands to set them free',
        'a quiet mind types faster than a restless one so breathe in and let the current carry you forward',
        'each word you finish ignites the track behind you like a comet painting its own constellation',
        'muscle memory is the shortest path between intention and motion so trust your fingers and go',
        'the best racers do not read the words they feel them arriving like waves rolling toward the shore',
        'focus is a muscle and every race is a repetition that carves the groove a little deeper each time'
    ];

    // === Race State ===
    const state = {
        text: '',
        index: 0,
        typedCorrect: 0,
        errors: 0,
        combo: 0,
        maxCombo: 0,
        phase: 'idle', // idle | countdown | racing | done
        startTime: 0,
        wpm: 0,
        best: parseFloat(localStorage.getItem('rtr-best-wpm') || '0') || null
    };

    // === Spring Physics (track offset & cursor energy) ===
    const spring = {
        offset: 0,
        offsetV: 0,
        target: 0,
        energy: 0,
        energyV: 0
    };

    // === Config (sliders) ===
    const config = { baseSpeed: 24, amp: 18 };

    // === Ambient & Burst Particles ===
    const ambient = [];
    const bursts = [];
    const AMBIENT_COUNT = 46;

    // === Timing ===
    let time = 0;
    let lastFrame = performance.now();

    // ============================================================
    // Setup
    // ============================================================

    function resizeCanvas() {
        const rect = stageArea.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function initAmbient() {
        ambient.length = 0;
        const rect = stageArea.getBoundingClientRect();
        for (let i = 0; i < AMBIENT_COUNT; i++) {
            ambient.push({
                x: Math.random() * rect.width,
                y: Math.random() * rect.height,
                vx: (Math.random() - 0.5) * 0.3,
                vy: (Math.random() - 0.5) * 0.22,
                r: Math.random() * 2 + 0.7,
                phase: Math.random() * Math.PI * 2
            });
        }
    }

    function pickPassage() {
        const next = PASSAGES[Math.floor(Math.random() * PASSAGES.length)];
        state.text = next === state.text
            ? PASSAGES[(PASSAGES.indexOf(next) + 1) % PASSAGES.length]
            : next;
    }

    function buildStrip() {
        stripChars.innerHTML = '';
        state.text.split('').forEach((c) => {
            const span = document.createElement('span');
            span.className = 'ch' + (c === ' ' ? ' space-char' : '');
            span.textContent = c === ' ' ? '\u00A0' : c;
            stripChars.appendChild(span);
        });
        updateCharStates();
        spring.offset = spring.target = computeTargetOffset();
        spring.offsetV = 0;
    }

    function chars() {
        return stripChars.children;
    }

    function updateCharStates() {
        const list = chars();
        for (let i = 0; i < list.length; i++) {
            list[i].classList.toggle('done', i < state.index);
            list[i].classList.toggle('pending', i === state.index);
        }
    }

    function computeTargetOffset() {
        const list = chars();
        if (!list.length || state.index >= list.length) return spring.offset;
        const stripRect = stripTrack.getBoundingClientRect();
        const anchor = stripRect.width * 0.22;
        const maxOffset = Math.max(0, stripChars.scrollWidth - stripRect.width * 0.78);
        return -Math.min(list[state.index].offsetLeft - anchor, maxOffset);
    }

    // ============================================================
    // Race Flow
    // ============================================================

    function startRace() {
        state.index = 0;
        state.typedCorrect = 0;
        state.errors = 0;
        state.combo = 0;
        state.maxCombo = 0;
        state.wpm = 0;
        state.phase = 'countdown';
        resultVeil.classList.remove('show');
        stageHint.classList.add('hidden');
        buildStrip();
        runCountdown(() => {
            state.phase = 'racing';
            state.startTime = performance.now();
        });
    }

    function runCountdown(onGo) {
        countdownVeil.classList.add('show');
        let n = 3;
        showTick(n);
        const timer = setInterval(() => {
            n -= 1;
            if (n <= 0) {
                clearInterval(timer);
                countdownNum.textContent = 'GO';
                countdownNum.classList.remove('tick');
                void countdownNum.offsetWidth;
                countdownNum.classList.add('tick');
                setTimeout(() => {
                    countdownVeil.classList.remove('show');
                    onGo();
                }, 650);
            } else {
                showTick(n);
            }
        }, 950);
    }

    function showTick(n) {
        countdownNum.textContent = n;
        countdownNum.classList.remove('tick');
        void countdownNum.offsetWidth;
        countdownNum.classList.add('tick');
    }

    function finishRace() {
        state.phase = 'done';
        const elapsed = (performance.now() - state.startTime) / 1000;
        const minutes = Math.max(elapsed / 60, 1 / 60);
        state.wpm = Math.round((state.typedCorrect / 5) / minutes);
        if (!state.best || state.wpm > state.best) {
            state.best = state.wpm;
            localStorage.setItem('rtr-best-wpm', String(state.wpm));
        }
        statBest.textContent = state.best;
        document.getElementById('result-wpm-val').textContent = state.wpm;
        const total = state.typedCorrect + state.errors;
        const acc = total ? Math.round((state.typedCorrect / total) * 100) : 100;
        document.getElementById('result-meta').textContent =
            '准确率 ' + acc + '% · 最高连击 ' + state.maxCombo;
        document.getElementById('result-label').textContent = 'RACE COMPLETE';
        resultVeil.classList.add('show');
        spawnBurst(anchorCanvasX(), canvas.height / 2, 90, 3.4);
    }

    function restart() {
        pickPassage();
        startRace();
    }

    // ============================================================
    // Input
    // ============================================================

    function handleKey(e) {
        if (state.phase === 'idle' || state.phase === 'done') {
            if (e.key.length === 1 || e.key === 'Enter') restart();
            return;
        }
        if (state.phase !== 'racing' || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Backspace') return;
        if (e.key.length !== 1) return;

        const expected = state.text[state.index];
        if (e.key === expected) {
            state.typedCorrect += 1;
            state.combo += 1;
            state.maxCombo = Math.max(state.maxCombo, state.combo);
            spring.energyV += 2.6 + Math.min(state.combo * 0.06, 1.6);
            fireBoostRing();
            spawnBurst(anchorCanvasX(), canvas.height / 2, 5 + Math.min(state.combo, 14), 1.6);

            const list = chars();
            list[state.index].classList.remove('error');
            state.index += 1;
            updateCharStates();
            spring.target = computeTargetOffset();

            if (state.index >= state.text.length) {
                finishRace();
            } else if (expected === ' ') {
                showCombo();
                spawnBurst(anchorCanvasX(), canvas.height / 2, 26, 2.4);
            }
        } else {
            state.errors += 1;
            state.combo = 0;
            const list = chars();
            if (list[state.index]) {
                list[state.index].classList.remove('error');
                void list[state.index].offsetWidth;
                list[state.index].classList.add('error');
            }
            spring.offsetV -= 6;
        }
        updateStats();
    }

    function showCombo() {
        if (state.combo < 4) return;
        comboBurst.textContent = 'x' + state.combo;
        comboBurst.classList.remove('show');
        void comboBurst.offsetWidth;
        comboBurst.classList.add('show');
    }

    function fireBoostRing() {
        cursorBoost.classList.remove('fire');
        void cursorBoost.offsetWidth;
        cursorBoost.classList.add('fire');
    }

    function updateStats() {
        statCombo.textContent = state.combo;
        const prog = state.text.length
            ? Math.round((state.index / state.text.length) * 100)
            : 0;
        statProgress.textContent = prog + '%';
        if (state.phase === 'racing') {
            const minutes = Math.max((performance.now() - state.startTime) / 60000, 1 / 60000);
            statWpm.textContent = Math.round((state.typedCorrect / 5) / minutes);
        }
    }

    // ============================================================
    // Particles
    // ============================================================

    function anchorCanvasX() {
        return canvas.clientWidth ? canvas.clientWidth * 0.22 : 160;
    }

    function spawnBurst(x, y, count, power) {
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const sp = (Math.random() * 1.6 + 0.5) * power;
            bursts.push({
                x, y,
                vx: Math.cos(ang) * sp,
                vy: Math.sin(ang) * sp,
                life: 1,
                decay: Math.random() * 0.016 + 0.008,
                r: Math.random() * 2.6 + 1,
                hue: Math.random() > 0.5 ? palette.a2 : palette.a3
            });
        }
    }

    function drawParticles(dt) {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        ctx.clearRect(0, 0, w, h);

        // ambient drifting
        ctx.globalCompositeOperation = 'lighter';
        for (const p of ambient) {
            p.x += p.vx * dt * (1 + spring.energy * 0.6);
            p.y += p.vy * dt;
            if (p.x < -10) p.x = w + 10;
            if (p.x > w + 10) p.x = -10;
            if (p.y < -10) p.y = h + 10;
            if (p.y > h + 10) p.y = -10;
            const tw = 0.35 + 0.3 * Math.sin(time * 1.4 + p.phase);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = hexToRgba(palette.a2, tw * 0.5);
            ctx.fill();
        }

        // speed streaks scale with energy
        const streaks = Math.min(Math.floor(spring.energy * 6), 26);
        for (let i = 0; i < streaks; i++) {
            const sx = Math.random() * w;
            const sy = Math.random() * h;
            const len = 26 + spring.energy * 46;
            const grad = ctx.createLinearGradient(sx, sy, sx + len, sy);
            grad.addColorStop(0, hexToRgba(palette.a3, 0));
            grad.addColorStop(0.5, hexToRgba(palette.a3, 0.28));
            grad.addColorStop(1, hexToRgba(palette.a3, 0));
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + len, sy);
            ctx.stroke();
        }

        // bursts
        for (let i = bursts.length - 1; i >= 0; i--) {
            const b = bursts[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.vx *= 0.97;
            b.vy *= 0.97;
            b.vy += 0.012 * dt;
            b.life -= b.decay * dt;
            if (b.life <= 0) {
                bursts.splice(i, 1);
                continue;
            }
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r * b.life, 0, Math.PI * 2);
            ctx.fillStyle = hexToRgba(b.hue, b.life * 0.85);
            ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
    }

    function hexToRgba(hex, alpha) {
        const n = parseInt(hex.slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }

    // ============================================================
    // Ribbon Geometry (chars ride a sine wave + SVG band)
    // ============================================================

    function layoutRibbon() {
        const list = chars();
        const stripRect = stripTrack.getBoundingClientRect();
        if (!stripRect.height) return;
        const mid = stripRect.height / 2;
        const freq = 0.012;
        const waveSpeed = 0.0016 + Math.min(spring.energy * 0.0035, 0.006);

        for (let i = 0; i < list.length; i++) {
            const el = list[i];
            const gx = el.offsetLeft + spring.offset;
            const visible = gx > -80 && gx < stripRect.width + 80;
            if (!visible) {
                el.style.transform = 'translateY(0)';
                continue;
            }
            const y = Math.sin(gx * freq + time * waveSpeed) * config.amp;
            el.style.transform = 'translateY(' + y.toFixed(1) + 'px)';
        }

        stripChars.style.transform = 'translateX(' + spring.offset.toFixed(1) + 'px)';

        // SVG ribbon band follows the same wave
        const w = stripRect.width;
        const h = stripRect.height;
        let d = 'M -20 ' + (mid + waveAt(-20)).toFixed(1);
        for (let x = 0; x <= w + 40; x += 24) {
            d += ' L ' + x + ' ' + (mid + waveAt(x)).toFixed(1);
        }
        ribbonBody.setAttribute('d', d);
        ribbonEdge.setAttribute('d', d);

        function waveAt(x) {
            return Math.sin(x * freq + time * waveSpeed) * config.amp;
        }
    }

    function positionCursor() {
        const list = chars();
        const stripRect = stripTrack.getBoundingClientRect();
        const idx = Math.min(state.index, list.length - 1);
        if (idx < 0) return;
        const el = list[idx];
        const x = el.offsetLeft + el.offsetWidth / 2 + spring.offset;
        const freq = 0.012;
        const waveSpeed = 0.0016 + Math.min(spring.energy * 0.0035, 0.006);
        const y = Math.sin((el.offsetLeft + spring.offset) * freq + time * waveSpeed) * config.amp;
        stripCursor.style.transform =
            'translate(' + (x - stripRect.width * 0) + 'px,' + y + 'px) translate(-50%,-50%)';
    }

    // ============================================================
    // Main Loop
    // ============================================================

    function frame(now) {
        const dt = Math.min(now - lastFrame, 50);
        lastFrame = now;
        time = now;

        // spring integration: offset toward target
        const k = 0.085;
        const damp = 0.82;
        const force = (spring.target - spring.offset) * k;
        spring.offsetV = (spring.offsetV + force) * damp;
        spring.offset += spring.offsetV;

        // spring energy decay
        spring.energyV *= 0.9;
        spring.energy = spring.energy * 0.94 + spring.energyV * 0.06;
        if (spring.energy < 0.001) spring.energy = 0;

        drawParticles(dt * 0.06);
        layoutRibbon();
        positionCursor();

        if (state.phase === 'racing') updateStats();

        requestAnimationFrame(frame);
    }

    // ============================================================
    // Title Scramble Reveal
    // ============================================================

    function scrambleTitle() {
        const target = 'Ribbon';
        const glyphs = 'ABXORIFTNM#/\\%&@';
        let tick = 0;
        const el = brandTitle;
        const dot = '<span class="brand-dot">.</span>';
        const iv = setInterval(() => {
            tick += 1;
            let out = '';
            for (let i = 0; i < target.length; i++) {
                out += tick > i * 3 + 4
                    ? target[i]
                    : glyphs[Math.floor(Math.random() * glyphs.length)];
            }
            el.innerHTML = out + dot;
            if (tick > target.length * 3 + 6) {
                el.innerHTML = target + dot;
                clearInterval(iv);
            }
        }, 46);
    }

    // ============================================================
    // Theme & Controls
    // ============================================================

    function applyPalette(name) {
        palette = PALETTES[name];
        document.documentElement.style.setProperty('--accent-1', palette.a1);
        document.documentElement.style.setProperty('--accent-2', palette.a2);
        document.documentElement.style.setProperty('--accent-3', palette.a3);
        document.documentElement.style.setProperty('--accent-glow', palette.glow);
    }

    function bindControls() {
        const speedSlider = document.getElementById('ctrl-speed');
        const ampSlider = document.getElementById('ctrl-amp');
        const valSpeed = document.getElementById('val-speed');
        const valAmp = document.getElementById('val-amp');

        speedSlider.addEventListener('input', () => {
            config.baseSpeed = parseInt(speedSlider.value, 10);
            valSpeed.textContent = speedSlider.value;
        });
        ampSlider.addEventListener('input', () => {
            config.amp = parseInt(ampSlider.value, 10);
            valAmp.textContent = ampSlider.value;
        });

        document.querySelectorAll('.palette-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.palette-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                applyPalette(btn.dataset.palette);
            });
        });

        btnRestart.addEventListener('click', restart);
        btnShuffle.addEventListener('click', restart);
        btnAgain.addEventListener('click', restart);
        stageArea.addEventListener('click', () => {
            if (state.phase === 'idle' || state.phase === 'done') restart();
        });

        window.addEventListener('keydown', handleKey);
        window.addEventListener('resize', () => {
            resizeCanvas();
            initAmbient();
            spring.target = computeTargetOffset();
        });

        window.addEventListener('mousemove', (e) => {
            cursorGlow.style.transform =
                'translate(' + e.clientX + 'px,' + e.clientY + 'px) translate(-50%,-50%)';
        });
    }

    // ============================================================
    // Boot
    // ============================================================

    function init() {
        applyPalette('obsidian');
        resizeCanvas();
        initAmbient();
        pickPassage();
        buildStrip();
        scrambleTitle();
        if (state.best) statBest.textContent = state.best;
        bindControls();
        requestAnimationFrame(frame);
    }

    init();
})();

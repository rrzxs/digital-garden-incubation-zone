/* ==========================================================================
   Scroll Motion Forge — 滚动动效锻炉
   Vanilla JS · 免构建 · 非线性动效 cubic-bezier(0.16, 1, 0.3, 1) 的物理映射
   ========================================================================== */

(function () {
    'use strict';

    // === Constants & Utilities ===
    const EASE_T = 0.16;   // 每帧插值参考（模拟 cubic-bezier(0.16,1,0.3,1) 的快速起步-长尾缓出）
    const GLYPHS = '▚▞█▓▒░#@$%&*+=<>~/\\|';
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

    // === DOM Elements ===
    const body = document.body;
    const moodSwitch = document.getElementById('mood-switch');
    const hudForge = document.getElementById('hud-forge');
    const progressFill = document.getElementById('progress-fill');
    const forgeSections = Array.from(document.querySelectorAll('.forge-section'));
    const stageSpring = document.getElementById('stage-spring');
    const springCard = document.getElementById('spring-card');
    const scrambleLines = Array.from(document.querySelectorAll('[data-scramble-lines] .scramble-line'));
    const stageTilt = document.getElementById('stage-tilt');
    const tiltPanel = document.getElementById('tilt-panel');
    const scaleOrb = document.getElementById('scale-orb');
    const scaleVelocity = document.getElementById('scale-velocity');
    const scaleRatio = document.getElementById('scale-ratio');
    const parallaxLayers = Array.from(document.querySelectorAll('.parallax-layer'));
    const stageShock = document.getElementById('stage-shock');
    const shockField = document.getElementById('shock-field');
    const backTop = document.getElementById('back-top');
    const particleCanvas = document.getElementById('particle-canvas');

    // === 全局滚动状态（速度弹簧） ===
    const scrollState = {
        lastY: window.scrollY,
        velocity: 0,     // 平滑后的滚动速度（px/frame）
        norm: 0          // 归一化 0~1
    };

    function updateScrollState() {
        const y = window.scrollY;
        const raw = y - scrollState.lastY;
        scrollState.lastY = y;
        // 长尾缓出平滑
        scrollState.velocity = lerp(scrollState.velocity, raw, 0.14);
        const mag = Math.min(Math.abs(scrollState.velocity) / 46, 1);
        scrollState.norm = lerp(scrollState.norm, mag, 0.1);
    }

    // === 氛围配色切换 ===
    function initMoodSwitch() {
        const dots = moodSwitch.querySelectorAll('.mood-dot');
        const setActive = (mood) => {
            body.dataset.mood = mood;
            dots.forEach((d) => d.classList.toggle('is-active', d.dataset.mood === mood));
        };
        dots.forEach((dot) => {
            dot.addEventListener('click', () => setActive(dot.dataset.mood));
        });
        setActive(body.dataset.mood || 'aurora');
    }

    // === 滚动进度 + HUD ===
    function updateProgress() {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
        progressFill.style.height = (p * 100).toFixed(1) + '%';

        const center = window.scrollY + window.innerHeight * 0.5;
        let current = 0;
        forgeSections.forEach((sec) => {
            if (center >= sec.offsetTop) current = Number(sec.dataset.forge) + 1;
        });
        hudForge.textContent = String(current).padStart(2, '0');
    }

    // === 章节进入揭示（IntersectionObserver） ===
    function initReveal() {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) entry.target.classList.add('is-in');
            });
        }, { threshold: 0.18 });
        forgeSections.forEach((sec) => observer.observe(sec));
    }

    // === 乱码揭示（Scramble Reveal） ===
    function buildScrambleLine(line) {
        const text = line.dataset.text || '';
        const chars = [];
        for (const ch of text) {
            const span = document.createElement('span');
            span.className = 'ch';
            if (ch === ' ') span.innerHTML = '&nbsp;';
            else span.textContent = ch;
            line.appendChild(span);
            chars.push({ span, target: ch, settled: false, delay: Math.random() * 24 });
        }
        line._chars = chars;
        line._t = 0;
        line._started = false;
    }

    function initScramble() {
        scrambleLines.forEach(buildScrambleLine);
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) entry.target._started = true;
            });
        }, { threshold: 0.5 });
        const stage = document.querySelector('[data-scramble-lines]');
        if (stage) observer.observe(stage);
    }

    function tickScramble() {
        scrambleLines.forEach((line) => {
            if (!line._started) return;
            line._t += 1;
            line._chars.forEach((c) => {
                if (c.settled) return;
                if (line._t > c.delay + 26) {
                    c.span.textContent = c.target;
                    c.span.classList.remove('is-scrambling');
                    c.span.classList.add('is-settled');
                    c.settled = true;
                } else if (line._t > c.delay) {
                    c.span.classList.add('is-scrambling');
                    c.span.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
                }
            });
        });
    }

    // === 01 弹簧物理卡片（可拖拽 + 滚动扰动） ===
    const spring = { x: 0, y: 0, vx: 0, vy: 0, dragging: false, dx: 0, dy: 0 };

    function initSpringCard() {
        springCard.addEventListener('pointerdown', (e) => {
            spring.dragging = true;
            spring.dx = e.clientX - spring.x;
            spring.dy = e.clientY - spring.y;
            springCard.setPointerCapture(e.pointerId);
        });
        springCard.addEventListener('pointermove', (e) => {
            if (!spring.dragging) return;
            spring.x = e.clientX - spring.dx;
            spring.y = e.clientY - spring.dy;
        });
        const release = () => { spring.dragging = false; };
        springCard.addEventListener('pointerup', release);
        springCard.addEventListener('pointercancel', release);

        stageSpring.addEventListener('pointermove', (e) => {
            if (spring.dragging) return;
            const r = stageSpring.getBoundingClientRect();
            const mx = e.clientX - (r.left + r.width / 2);
            const my = e.clientY - (r.top + r.height / 2);
            // 光标引力（轻微）
            spring.x += (mx * 0.14 - spring.x) * 0.06;
            spring.y += (my * 0.14 - spring.y) * 0.06;
        });
    }

    function tickSpringCard() {
        if (!spring.dragging) {
            // 弹簧-阻尼归位 + 滚动速度扰动
            const targetX = scrollState.velocity * 0.55;
            const targetY = Math.sin(performance.now() * 0.0011) * 7 * scrollState.norm;
            const k = 0.085, d = 0.86;
            spring.vx += ((targetX - spring.x) * k - spring.vx * (1 - d));
            spring.vy += ((targetY - spring.y) * k - spring.vy * (1 - d));
            spring.x += spring.vx;
            spring.y += spring.vy;
        }
        springCard.style.transform =
            'translate(' + spring.x.toFixed(2) + 'px, ' + spring.y.toFixed(2) + 'px)' +
            ' rotate(' + (spring.x * 0.06).toFixed(2) + 'deg)';
    }

    // === 02 应力倾斜面板（弹簧 3D 倾斜 + 光泽追踪） ===
    const tilt = { rx: 0, ry: 0, trx: 0, try_: 0 };

    function initTilt() {
        stageTilt.addEventListener('pointermove', (e) => {
            const r = stageTilt.getBoundingClientRect();
            const nx = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5);
            const ny = clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5);
            tilt.trx = -ny * 26;
            tilt.try_ = nx * 30;
            tiltPanel.style.setProperty('--sheen-x', ((nx + 0.5) * 100).toFixed(1) + '%');
            tiltPanel.style.setProperty('--sheen-y', ((ny + 0.5) * 100).toFixed(1) + '%');
        });
        stageTilt.addEventListener('pointerleave', () => {
            tilt.trx = 0;
            tilt.try_ = 0;
        });
    }

    function tickTilt() {
        // 滚动速度注入额外摇摆
        const sway = scrollState.velocity * 0.35;
        tilt.rx = lerp(tilt.rx, tilt.trx + sway * 0.4, 0.09);
        tilt.ry = lerp(tilt.ry, tilt.try_ + sway, 0.09);
        tiltPanel.style.transform =
            'rotateX(' + tilt.rx.toFixed(2) + 'deg) rotateY(' + tilt.ry.toFixed(2) + 'deg)';
    }

    // === 03 熔融缩放球（滚动速度 → 形变） ===
    let orbScale = 1;

    function tickScaleOrb() {
        const target = 1 + scrollState.norm * 0.85;
        orbScale = lerp(orbScale, target, 0.07);
        const stretch = clamp(Math.abs(scrollState.velocity) * 0.012, 0, 0.35);
        const sx = orbScale * (1 + stretch);
        const sy = orbScale * (1 - stretch * 0.55);
        scaleOrb.style.transform = 'scale(' + sx.toFixed(3) + ', ' + sy.toFixed(3) + ')';
        scaleVelocity.textContent = Math.abs(scrollState.velocity).toFixed(2);
        scaleRatio.textContent = sx.toFixed(2);
    }

    // === 04 多层深度视差（滚动速度驱动错峰位移） ===
    function tickParallax() {
        const v = scrollState.velocity;
        parallaxLayers.forEach((layer) => {
            const depth = parseFloat(layer.dataset.depth);
            const offset = v * depth * 5.2;
            const baseY = (depth - 0.55) * 120;
            layer.style.transform =
                'translate(calc(-50% + ' + offset.toFixed(1) + 'px), calc(-50% + ' + baseY.toFixed(1) + 'px))';
            layer.style.opacity = String(0.45 + depth * 0.55);
        });
    }

    // === 05 冲击波淬火场 ===
    const shockParticles = [];

    function initShockField() {
        for (let i = 0; i < 42; i++) {
            const el = document.createElement('div');
            el.className = 'shock-particle';
            shockField.appendChild(el);
            const rect = () => stageShock.getBoundingClientRect();
            shockParticles.push({
                el,
                homeX: 0, homeY: 0,
                x: 0, y: 0, vx: 0, vy: 0,
                placed: false,
                rect,
            });
        }
        placeShockParticles();

        stageShock.addEventListener('pointerdown', (e) => {
            const r = stageShock.getBoundingClientRect();
            const cx = e.clientX - r.left;
            const cy = e.clientY - r.top;
            // 波纹环
            const ring = document.createElement('div');
            ring.className = 'shock-ring';
            const size = 240;
            ring.style.width = ring.style.height = size + 'px';
            ring.style.left = (cx - size / 2) + 'px';
            ring.style.top = (cy - size / 2) + 'px';
            shockField.appendChild(ring);
            setTimeout(() => ring.remove(), 950);
            // 粒子被波前推开
            shockParticles.forEach((p) => {
                const dx = p.homeX - cx;
                const dy = p.homeY - cy;
                const dist = Math.hypot(dx, dy) || 1;
                const force = clamp(300 / dist, 0, 26);
                p.vx += (dx / dist) * force;
                p.vy += (dy / dist) * force;
            });
        });
    }

    function placeShockParticles() {
        const r = stageShock.getBoundingClientRect();
        shockParticles.forEach((p) => {
            p.homeX = 20 + Math.random() * (r.width - 40);
            p.homeY = 20 + Math.random() * (r.height - 40);
            p.x = p.homeX; p.y = p.homeY;
        });
    }

    function tickShock() {
        shockParticles.forEach((p) => {
            const k = 0.065, d = 0.88;
            p.vx += ((p.homeX - p.x) * k - p.vx * (1 - d));
            p.vy += ((p.homeY - p.y) * k - p.vy * (1 - d));
            p.x += p.vx;
            p.y += p.vy;
            p.el.style.transform =
                'translate(' + (p.x - p.homeX).toFixed(1) + 'px, ' + (p.y - p.homeY).toFixed(1) + 'px)';
            const speed = Math.hypot(p.vx, p.vy);
            p.el.style.opacity = String(clamp(0.35 + speed * 0.12, 0.3, 1));
        });
    }

    // === 背景粒子流场 ===
    const bgParticles = [];

    function initParticles() {
        const ctx = particleCanvas.getContext('2d');
        const resize = () => {
            particleCanvas.width = window.innerWidth;
            particleCanvas.height = window.innerHeight;
        };
        resize();
        window.addEventListener('resize', resize);

        for (let i = 0; i < 70; i++) {
            bgParticles.push({
                x: Math.random() * window.innerWidth,
                y: Math.random() * window.innerHeight,
                r: 0.6 + Math.random() * 1.8,
                vy: 0.1 + Math.random() * 0.35,
                vx: (Math.random() - 0.5) * 0.18,
                phase: Math.random() * Math.PI * 2,
            });
        }

        function tickParticles() {
            ctx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
            const accent = getComputedStyle(body).getPropertyValue('--accent').trim() || '#2de2e6';
            bgParticles.forEach((p) => {
                p.phase += 0.008;
                p.x += p.vx + Math.sin(p.phase) * 0.25 - scrollState.velocity * 0.06;
                p.y += p.vy;
                if (p.y > particleCanvas.height + 6) { p.y = -6; p.x = Math.random() * particleCanvas.width; }
                if (p.x > particleCanvas.width + 6) p.x = -6;
                if (p.x < -6) p.x = particleCanvas.width + 6;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = accent;
                ctx.globalAlpha = 0.16 + Math.sin(p.phase) * 0.08;
                ctx.fill();
            });
            ctx.globalAlpha = 1;
        }
        particleCanvas._tick = tickParticles;
    }

    // === 主循环 ===
    function loop() {
        updateScrollState();
        updateProgress();
        tickScramble();
        tickSpringCard();
        tickTilt();
        tickScaleOrb();
        tickParallax();
        tickShock();
        if (particleCanvas._tick) particleCanvas._tick();
        requestAnimationFrame(loop);
    }

    // === Boot ===
    function boot() {
        initMoodSwitch();
        initReveal();
        initScramble();
        initSpringCard();
        initTilt();
        initShockField();
        initParticles();
        window.addEventListener('resize', placeShockParticles);
        backTop.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        requestAnimationFrame(loop);
    }

    document.readyState === 'loading'
        ? document.addEventListener('DOMContentLoaded', boot)
        : boot();
})();

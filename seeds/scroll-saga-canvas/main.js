/**
 * ============================================================
 * Scroll Saga Canvas 滚动史诗画布
 * 垂直滚动 → 水平史诗流动的转译引擎
 * 速度形变 / 乱码揭示 / 字符入场 / 粒子流场 / 进度轨道
 * ============================================================
 */
(() => {
    'use strict';

    // === 配置 ===
    const SCRAMBLE_GLYPHS = '▤◍◎≋⋪⊚⊛◚⌁◈▲△░▒▓#%&@$*/<>';

    // === DOM Elements ===
    const body = document.body;
    const stage = document.getElementById('saga-stage');
    const track = document.getElementById('saga-track');
    const panels = Array.from(document.querySelectorAll('.saga-panel'));
    const railFill = document.getElementById('rail-fill');
    const railDotsBox = document.getElementById('rail-dots');
    const railLabel = document.getElementById('rail-label');
    const hudVelocity = document.getElementById('hud-velocity');
    const hudSaga = document.getElementById('hud-saga');
    const scrollHint = document.getElementById('scroll-hint');
    const moodSwitch = document.getElementById('mood-switch');
    const btnRestart = document.getElementById('btn-restart');
    const topbar = document.querySelector('.topbar');
    const rail = document.getElementById('saga-rail');
    const canvas = document.getElementById('particle-canvas');
    const ctx = canvas.getContext('2d');

    // === 状态 ===
    const state = {
        scrollY: window.scrollY,
        velocity: 0,
        smoothVelocity: 0,
        trackX: 0,
        maxTrackX: 0,
        activeSaga: 0,
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
    };

    // ================================================================
    // 1. 字符揭示 (Character Reveal)
    // ================================================================
    function splitChars(el) {
        const text = el.textContent;
        el.textContent = '';
        const frag = document.createDocumentFragment();
        for (const ch of text) {
            const span = document.createElement('span');
            span.className = 'char';
            span.textContent = ch;
            frag.appendChild(span);
        }
        el.appendChild(frag);
        return Array.from(el.children);
    }

    const charGroups = [];
    document.querySelectorAll('[data-reveal-chars]').forEach((el) => {
        const chars = splitChars(el);
        chars.forEach((c, i) => {
            c.style.transitionDelay = `${i * 0.035}s`;
        });
        charGroups.push({ el, chars });
    });

    // ================================================================
    // 2. 通用入场观察器
    // ================================================================
    const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;

            if (entry.target.hasAttribute('data-reveal-chars')) {
                const group = charGroups.find((g) => g.el === entry.target);
                if (group) group.chars.forEach((c) => c.classList.add('on'));
            } else {
                entry.target.classList.add('on');
            }
            io.unobserve(entry.target);
        });
    }, { threshold: 0.25 });

    document.querySelectorAll('.reveal-fade, [data-reveal-chars]').forEach((el) => io.observe(el));

    // ================================================================
    // 3. 乱码揭示 (Scramble Reveal) —— 面板标题
    // ================================================================
    function scrambleReveal(el) {
        const target = el.dataset.plainText || el.textContent;
        el.dataset.plainText = target;
        const duration = 900;
        const start = performance.now();

        function tick(now) {
            const p = Math.min((now - start) / duration, 1);
            // 揭示进度沿非线性曲线推进
            const eased = 1 - Math.pow(1 - p, 3);
            const revealed = Math.floor(eased * target.length);
            let out = target.slice(0, revealed);
            for (let i = revealed; i < target.length; i++) {
                out += target[i] === ' ' ? ' ' : SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)];
            }
            el.textContent = out;
            if (p < 1) requestAnimationFrame(tick);
            else el.textContent = target;
        }
        requestAnimationFrame(tick);
    }

    // ================================================================
    // 4. 进度轨道圆点
    // ================================================================
    panels.forEach((_, i) => {
        const dot = document.createElement('button');
        dot.className = 'rail-dot' + (i === 0 ? ' active' : '');
        dot.setAttribute('aria-label', `跳转到章节 ${i + 1}`);
        dot.addEventListener('click', () => {
            const target = stage.offsetTop + (i / Math.max(panels.length - 1, 1)) * (stage.offsetHeight - window.innerHeight);
            window.scrollTo({ top: target, behavior: 'smooth' });
        });
        railDotsBox.appendChild(dot);
    });
    const railDots = Array.from(railDotsBox.children);

    // ================================================================
    // 5. 主循环：滚动转译 + 速度形变 + HUD
    // ================================================================
    function measure() {
        state.maxTrackX = Math.max(track.scrollWidth - window.innerWidth, 1);
    }
    measure();
    window.addEventListener('resize', measure);

    let lastY = window.scrollY;
    let lastTime = performance.now();

    function update() {
        const now = performance.now();
        const dt = Math.max(now - lastTime, 1);
        lastTime = now;

        // --- 速度 ---
        const dy = window.scrollY - lastY;
        lastY = window.scrollY;
        state.velocity = dy / dt; // px/ms
        state.smoothVelocity += (state.velocity - state.smoothVelocity) * 0.12;
        const vel = Math.min(Math.abs(state.smoothVelocity), 3);

        // --- 水平位移（垂直 → 水平转译）---
        const stageRect = stage.getBoundingClientRect();
        const progress = Math.min(Math.max(-stageRect.top / (stage.offsetHeight - window.innerHeight), 0), 1);
        state.trackX = -progress * state.maxTrackX;

        // --- 速度形变：倾斜 + 模糊 ---
        const skew = state.smoothVelocity * 2.4;
        const blur = Math.min(vel * 2.2, 6);
        track.style.transform = `translate3d(${state.trackX}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;
        track.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

        // --- 激活面板判定 + 乱码揭示 ---
        const center = -state.trackX + window.innerWidth / 2;
        let active = 0;
        panels.forEach((p, i) => {
            const left = p.offsetLeft;
            if (center >= left + p.offsetWidth * 0.25) active = i;
        });
        if (active !== state.activeSaga) {
            state.activeSaga = active;
            panels.forEach((p, i) => p.classList.toggle('is-active', i === active));
            railDots.forEach((d, i) => d.classList.toggle('active', i === active));
            if (!state.reducedMotion) scrambleReveal(panels[active].querySelector('.panel-title'));
            const label = String(active + 1).padStart(2, '0');
            hudSaga.textContent = label;
            railLabel.textContent = `${label} / ${String(panels.length).padStart(2, '0')}`;
        }

        // --- HUD & 轨道填充 ---
        hudVelocity.textContent = vel.toFixed(2);
        railFill.style.height = `${(progress * 100).toFixed(1)}%`;

        // --- 顶栏 / 提示 / 轨道显隐 ---
        const inStage = stageRect.top < window.innerHeight * 0.5 && stageRect.bottom > window.innerHeight * 0.5;
        rail.classList.toggle('hidden', !inStage);
        topbar.classList.toggle('hidden', window.scrollY > 90 && state.smoothVelocity > 0.6 && inStage);
        scrollHint.classList.toggle('fade', window.scrollY > 60);

        requestAnimationFrame(update);
    }
    requestAnimationFrame(update);

    // ================================================================
    // 6. 粒子流场背景 (Simplex-ish Flow Field)
    // ================================================================
    const particles = [];
    const PARTICLE_COUNT = window.innerWidth < 760 ? 60 : 130;

    function resizeCanvas() {
        canvas.width = window.innerWidth * devicePixelRatio;
        canvas.height = window.innerHeight * devicePixelRatio;
        ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push({
            x: Math.random() * window.innerWidth,
            y: Math.random() * window.innerHeight,
            vx: 0,
            vy: 0,
            size: Math.random() * 1.8 + 0.5,
            hueShift: Math.random() * 40 - 20
        });
    }

    function accentRGB() {
        const m = getComputedStyle(body).getPropertyValue('--accent').trim();
        const hex = m.replace('#', '');
        if (hex.length >= 6) {
            return [
                parseInt(hex.slice(0, 2), 16),
                parseInt(hex.slice(2, 4), 16),
                parseInt(hex.slice(4, 6), 16)
            ];
        }
        return [120, 220, 255];
    }

    function fieldAngle(x, y, t) {
        // 伪噪声流场：多重正弦叠加大尺度湍流
        return (
            Math.sin(x * 0.0016 + t * 0.00022) * 1.7 +
            Math.cos(y * 0.0021 - t * 0.00017) * 1.7 +
            Math.sin((x + y) * 0.0009 + t * 0.0001) * 1.2
        );
    }

    let particleClock = performance.now();
    function drawParticles(now) {
        particleClock = now;
        const w = window.innerWidth;
        const h = window.innerHeight;
        ctx.clearRect(0, 0, w, h);

        const [r, g, b] = accentRGB();
        const boost = 1 + Math.min(Math.abs(state.smoothVelocity), 3) * 0.8; // 滚动加速洋流

        for (const p of particles) {
            const a = fieldAngle(p.x, p.y, now);
            p.vx += Math.cos(a) * 0.028 * boost;
            p.vy += Math.sin(a) * 0.028 * boost;
            p.vx *= 0.94;
            p.vy *= 0.94;
            p.x += p.vx * boost;
            p.y += p.vy * boost;

            if (p.x < -20) p.x = w + 20;
            if (p.x > w + 20) p.x = -20;
            if (p.y < -20) p.y = h + 20;
            if (p.y > h + 20) p.y = -20;

            const speed = Math.min(Math.hypot(p.vx, p.vy), 2.5);
            const alpha = 0.12 + speed * 0.18;
            ctx.fillStyle = `rgba(${r + p.hueShift}, ${g + p.hueShift}, ${b}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        requestAnimationFrame(drawParticles);
    }
    if (!state.reducedMotion) requestAnimationFrame(drawParticles);

    // ================================================================
    // 7. 氛围配色切换
    // ================================================================
    moodSwitch.addEventListener('click', (e) => {
        const dot = e.target.closest('.mood-dot');
        if (!dot) return;
        body.dataset.mood = dot.dataset.mood;
        moodSwitch.querySelectorAll('.mood-dot').forEach((d) => d.classList.toggle('active', d === dot));
    });
    moodSwitch.querySelector(`[data-mood="${body.dataset.mood}"]`)?.classList.add('active');

    // ================================================================
    // 8. 重写史诗（回到顶部）
    // ================================================================
    btnRestart.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // 重置字符入场，让序章重新解密
        setTimeout(() => {
            charGroups.forEach((g) => g.chars.forEach((c) => c.classList.remove('on')));
            document.querySelectorAll('.reveal-fade').forEach((el) => el.classList.remove('on'));
            panels.forEach((p) => p.classList.remove('is-active'));
            state.activeSaga = -1;
            document.querySelectorAll('.reveal-fade, [data-reveal-chars]').forEach((el) => io.observe(el));
        }, 600);
    });

})();

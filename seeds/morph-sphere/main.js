/**
 * Morph Sphere 形变球
 * 沉浸式球体形变微交互体验
 *
 * 核心机制：
 * - 弹簧-阻尼软体球：160 个顶点各自以弹簧物理追踪目标形态半径
 * - 5 种形态：球体 / 星芒 / 晶体 / 波场 / 液态（噪声流变）
 * - 光标力场：斥力 / 引力 / 涡旋三种模式实时扰动顶点
 * - 点击冲击波：行进波前推开顶点并迸发粒子
 * - 环绕粒子轨道 + 呼吸节律 + 主题配色系统
 */

(function () {
    'use strict';

    // === DOM Elements ===

    const canvas = document.getElementById('sphere-canvas');
    const ctx = canvas.getContext('2d');
    const stage = document.getElementById('sphere-stage');
    const overlay = document.getElementById('stage-overlay');
    const cursorGlow = document.getElementById('cursor-glow');
    const flash = document.getElementById('transition-flash');
    const fpsCounter = document.getElementById('fps-counter');
    const modeIndicator = document.getElementById('mode-indicator');
    const vertexCount = document.getElementById('vertex-count');

    const themeToggle = document.getElementById('theme-toggle');
    const modeToggle = document.getElementById('mode-toggle');
    const shapeRail = document.getElementById('shape-rail');
    const btnFullscreen = document.getElementById('btn-fullscreen');
    const btnPulse = document.getElementById('btn-pulse');

    const paramStiffness = document.getElementById('param-stiffness');
    const paramNoise = document.getElementById('param-noise');
    const paramForce = document.getElementById('param-force');
    const valStiffness = document.getElementById('val-stiffness');
    const valNoise = document.getElementById('val-noise');
    const valForce = document.getElementById('val-force');

    // === State ===

    const VERTEX_COUNT_NUM = 160;
    vertexCount.textContent = VERTEX_COUNT_NUM + ' 点';

    const state = {
        theme: 'deep-ocean',
        forceMode: 'repel',      // repel | attract | vortex
        shape: 'sphere',         // sphere | star | crystal | wave | liquid
        stiffness: 5,            // 弹簧刚度
        noiseAmount: 0.45,       // 有机噪声强度
        forceAmount: 0.55,       // 光标力强度
        breathPhase: 0,
        time: 0,
        interacted: false
    };

    const pointer = {
        x: -9999,
        y: -9999,
        active: false
    };

    // 冲击波队列：{ x, y, radius, strength }
    const shockwaves = [];
    // 迸发粒子
    const burstParticles = [];
    // 环绕轨道粒子
    const orbiters = [];

    // 球心（画布坐标）
    const center = { x: 0, y: 0 };
    let baseRadius = 200;

    // === 顶点软体系统 ===

    const vertices = [];
    for (let i = 0; i < VERTEX_COUNT_NUM; i++) {
        vertices.push({
            angle: (i / VERTEX_COUNT_NUM) * Math.PI * 2,
            offset: 0,     // 相对目标半径的弹簧偏移
            velocity: 0,   // 速度
            wobbleSeed: Math.random() * Math.PI * 2
        });
    }

    // === 主题配色 ===

    const THEMES = {
        'deep-ocean': {
            core: 'rgba(56, 189, 248, 0.95)',
            coreDim: 'rgba(56, 189, 248, 0.35)',
            glow: 'rgba(56, 189, 248, 0.5)',
            rim: 'rgba(125, 211, 252, 0.85)',
            fillInner: 'rgba(14, 42, 71, 0.55)',
            fillOuter: 'rgba(10, 24, 44, 0.72)',
            particle: 'rgba(125, 211, 252, 0.7)'
        },
        'aurora': {
            core: 'rgba(52, 211, 153, 0.95)',
            coreDim: 'rgba(52, 211, 153, 0.35)',
            glow: 'rgba(52, 211, 153, 0.5)',
            rim: 'rgba(110, 231, 183, 0.85)',
            fillInner: 'rgba(11, 51, 43, 0.55)',
            fillOuter: 'rgba(7, 34, 30, 0.72)',
            particle: 'rgba(110, 231, 183, 0.7)'
        },
        'ember': {
            core: 'rgba(251, 146, 60, 0.95)',
            coreDim: 'rgba(251, 146, 60, 0.35)',
            glow: 'rgba(251, 146, 60, 0.5)',
            rim: 'rgba(253, 186, 116, 0.85)',
            fillInner: 'rgba(74, 29, 18, 0.55)',
            fillOuter: 'rgba(46, 18, 10, 0.72)',
            particle: 'rgba(253, 186, 116, 0.7)'
        },
        'void': {
            core: 'rgba(167, 139, 250, 0.95)',
            coreDim: 'rgba(167, 139, 250, 0.35)',
            glow: 'rgba(167, 139, 250, 0.5)',
            rim: 'rgba(196, 181, 253, 0.85)',
            fillInner: 'rgba(42, 33, 64, 0.55)',
            fillOuter: 'rgba(23, 18, 38, 0.72)',
            particle: 'rgba(196, 181, 253, 0.7)'
        }
    };

    function palette() {
        return THEMES[state.theme] || THEMES['deep-ocean'];
    }

    // === 形态目标函数 ===

    /**
     * 返回某角度在当前形态下的目标半径系数（1 = 正球）
     */
    function shapeTarget(vertex, t) {
        const a = vertex.angle;
        const n = vertex.wobbleSeed;
        const noise = state.noiseAmount;
        switch (state.shape) {
            case 'sphere':
                return 1 + 0.06 * noise * Math.sin(a * 3 + t * 0.8 + n);
            case 'star':
                return 1 + 0.32 * Math.pow(Math.abs(Math.sin(a * 5 + t * 0.4)), 0.6)
                    + 0.05 * noise * Math.sin(a * 11 + t * 1.4 + n);
            case 'crystal': {
                const sides = 6;
                const seg = Math.PI * 2 / sides;
                const f = Math.abs(((a + t * 0.15) % seg) - seg / 2) / (seg / 2);
                return 0.78 + 0.34 * (1 - f) + 0.04 * noise * Math.sin(a * 7 + t + n);
            }
            case 'wave':
                return 1 + 0.24 * Math.sin(a * 9 + t * 2.2) * Math.cos(a * 2 - t * 1.1)
                    + 0.05 * noise * Math.sin(a * 5 - t * 1.8 + n);
            case 'liquid':
                return 1
                    + (0.10 + 0.20 * noise) * Math.sin(a * 4 + t * 1.6 + n)
                    + (0.06 + 0.10 * noise) * Math.sin(a * 7 - t * 1.1 + n * 1.7)
                    + (0.03 + 0.06 * noise) * Math.sin(a * 13 + t * 2.4);
            default:
                return 1;
        }
    }

    // === 物理 ===

    function updatePhysics(dt) {
        const k = state.stiffness * 14;       // 弹簧刚度
        const damping = 0.90;                  // 阻尼
        const cx = center.x;
        const cy = center.y;

        for (let i = 0; i < vertices.length; i++) {
            const v = vertices[i];
            const target = shapeTarget(v, state.time);

            // 弹簧回复力
            v.velocity += (target - 1 - v.offset) * k * dt;
            v.velocity *= damping;
            v.offset += v.velocity * dt * 8;

            // 光标力场
            if (pointer.active) {
                const vx = cx + Math.cos(v.angle) * (1 + v.offset) * baseRadius;
                const vy = cy + Math.sin(v.angle) * (1 + v.offset) * baseRadius;
                const dx = vx - pointer.x;
                const dy = vy - pointer.y;
                const dist = Math.hypot(dx, dy);
                const range = baseRadius * 1.2;
                if (dist < range && dist > 0.001) {
                    const falloff = 1 - dist / range;
                    const power = state.forceAmount * falloff * falloff;
                    if (state.forceMode === 'repel') {
                        const push = power * 0.55;
                        v.velocity += push * dt * 10 * (dx / dist + dy / dist) * 0.5;
                    } else if (state.forceMode === 'attract') {
                        const pull = -power * 0.38;
                        v.velocity += pull * dt * 10 * (dx / dist + dy / dist) * 0.5;
                    } else { // vortex：切向涡旋 + 轻微排斥
                        const tx = -dy / dist;
                        const ty = dx / dist;
                        const swirl = power * 0.5;
                        v.velocity += (tx * swirl - (dx / dist) * power * 0.18) * dt * 10;
                        v.velocity += (ty * swirl - (dy / dist) * power * 0.18) * dt * 10;
                    }
                }
            }

            // 冲击波行进波前
            for (let w = 0; w < shockwaves.length; w++) {
                const wave = shockwaves[w];
                const vx = cx + Math.cos(v.angle) * (1 + v.offset) * baseRadius;
                const vy = cy + Math.sin(v.angle) * (1 + v.offset) * baseRadius;
                const dist = Math.hypot(vx - wave.x, vy - wave.y);
                const band = 46;
                if (Math.abs(dist - wave.radius) < band) {
                    const intensity = (1 - Math.abs(dist - wave.radius) / band) * wave.strength;
                    const dirX = (vx - wave.x) / (dist || 1);
                    const dirY = (vy - wave.y) / (dist || 1);
                    v.velocity += (dirX + dirY) * 0.5 * intensity * dt * 60;
                }
            }

            // 限幅避免发散
            if (v.offset > 1.2) { v.offset = 1.2; v.velocity = Math.min(v.velocity, 0); }
            if (v.offset < -0.65) { v.offset = -0.65; v.velocity = Math.max(v.velocity, 0); }
        }
    }

    // === 粒子系统 ===

    function initOrbiters() {
        orbiters.length = 0;
        const count = 42;
        for (let i = 0; i < count; i++) {
            orbiters.push({
                angle: Math.random() * Math.PI * 2,
                dist: 1.25 + Math.random() * 0.55,
                speed: (0.12 + Math.random() * 0.3) * (Math.random() > 0.5 ? 1 : -1),
                size: 0.8 + Math.random() * 1.8,
                seed: Math.random() * Math.PI * 2
            });
        }
    }

    function spawnBurst(x, y, count) {
        const colors = palette();
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 60 + Math.random() * 240;
            burstParticles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: 0.5 + Math.random() * 0.9,
                size: 1 + Math.random() * 2.6,
                color: Math.random() > 0.5 ? colors.rim : colors.core
            });
        }
    }

    function updateParticles(dt) {
        for (let i = burstParticles.length - 1; i >= 0; i--) {
            const p = burstParticles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= 0.965;
            p.vy *= 0.965;
            p.life -= p.decay * dt;
            if (p.life <= 0) burstParticles.splice(i, 1);
        }

        for (let i = shockwaves.length - 1; i >= 0; i--) {
            const w = shockwaves[i];
            w.radius += w.speed * dt;
            w.strength *= Math.pow(0.25, dt);
            if (w.strength < 0.02) shockwaves.splice(i, 1);
        }
    }

    function emitShockwave(x, y) {
        shockwaves.push({ x, y, radius: 0, speed: 520, strength: 1.4 });
        spawnBurst(x, y, 26);
    }

    // === 渲染 ===

    function vertexPosition(v) {
        const breath = 1 + 0.03 * Math.sin(state.breathPhase);
        const r = (1 + v.offset) * baseRadius * breath;
        return {
            x: center.x + Math.cos(v.angle) * r,
            y: center.y + Math.sin(v.angle) * r
        };
    }

    function tracePath() {
        ctx.beginPath();
        const first = vertexPosition(vertices[0]);
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < vertices.length; i++) {
            const p = vertexPosition(vertices[i]);
            ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
    }

    function render() {
        const colors = palette();
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // 舞台中心微光
        const stageGlow = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, baseRadius * 2.4);
        stageGlow.addColorStop(0, colors.coreDim.replace('0.35', '0.10'));
        stageGlow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = stageGlow;
        ctx.fillRect(0, 0, w, h);

        // 环绕轨道粒子
        for (let i = 0; i < orbiters.length; i++) {
            const o = orbiters[i];
            const r = baseRadius * o.dist + Math.sin(state.time * 1.2 + o.seed) * 14;
            const x = center.x + Math.cos(o.angle) * r;
            const y = center.y + Math.sin(o.angle) * r;
            const twinkle = 0.35 + 0.4 * Math.sin(state.time * 2.4 + o.seed * 3);
            ctx.beginPath();
            ctx.arc(x, y, o.size, 0, Math.PI * 2);
            ctx.fillStyle = colors.particle;
            ctx.globalAlpha = Math.max(0.05, twinkle);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 冲击波环
        for (let i = 0; i < shockwaves.length; i++) {
            const wave = shockwaves[i];
            ctx.beginPath();
            ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
            ctx.strokeStyle = colors.rim;
            ctx.globalAlpha = wave.strength * 0.45;
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // 外辉光
        ctx.save();
        tracePath();
        ctx.shadowColor = colors.glow;
        ctx.shadowBlur = 44;
        ctx.stroke();
        ctx.restore();

        // 主体填充
        tracePath();
        const fill = ctx.createRadialGradient(
            center.x - baseRadius * 0.25, center.y - baseRadius * 0.3, baseRadius * 0.1,
            center.x, center.y, baseRadius * 1.45
        );
        fill.addColorStop(0, colors.fillInner);
        fill.addColorStop(1, colors.fillOuter);
        ctx.fillStyle = fill;
        ctx.fill();

        // 描边
        tracePath();
        ctx.strokeStyle = colors.rim;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 内部纬线（旋转椭圆）
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = colors.rim;
        ctx.lineWidth = 0.8;
        const tilt = state.time * 0.3;
        for (let l = 1; l <= 3; l++) {
            const ry = baseRadius * (l / 4) * (1 + 0.05 * Math.sin(state.breathPhase + l));
            const rx = baseRadius * Math.sqrt(Math.max(0.05, 1 - Math.pow(l / 4, 2)));
            ctx.beginPath();
            ctx.ellipse(center.x, center.y, rx * 0.98, ry * 0.42, tilt + l * 0.22, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();

        // 核心
        const corePulse = 0.85 + 0.15 * Math.sin(state.breathPhase);
        const coreR = baseRadius * 0.16 * corePulse;
        const core = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, coreR);
        core.addColorStop(0, colors.core);
        core.addColorStop(1, colors.coreDim.replace('0.35', '0'));
        ctx.beginPath();
        ctx.arc(center.x, center.y, coreR, 0, Math.PI * 2);
        ctx.fillStyle = core;
        ctx.fill();

        // 迸发粒子
        for (let i = 0; i < burstParticles.length; i++) {
            const p = burstParticles[i];
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // === 主循环 ===

    let lastFrame = performance.now();
    let fpsAccum = 0;
    let fpsFrames = 0;

    function loop(now) {
        const dt = Math.min((now - lastFrame) / 1000, 0.033);
        lastFrame = now;

        state.time += dt;
        state.breathPhase += dt * 1.5;
        for (let i = 0; i < orbiters.length; i++) {
            orbiters[i].angle += orbiters[i].speed * dt;
        }

        updatePhysics(dt);
        updateParticles(dt);
        render();

        fpsAccum += dt;
        fpsFrames++;
        if (fpsAccum >= 0.5) {
            fpsCounter.textContent = Math.round(fpsFrames / fpsAccum) + ' FPS';
            fpsAccum = 0;
            fpsFrames = 0;
        }

        requestAnimationFrame(loop);
    }

    // === Resize ===

    function resize() {
        const rect = stage.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        center.x = rect.width / 2;
        center.y = rect.height / 2;
        baseRadius = Math.min(rect.width, rect.height) * 0.28;
    }

    // === 交互 ===

    function localPointer(e) {
        const rect = canvas.getBoundingClientRect();
        const source = e.touches ? e.touches[0] : e;
        return { x: source.clientX - rect.left, y: source.clientY - rect.top };
    }

    function onPointerMove(e) {
        const p = localPointer(e);
        pointer.x = p.x;
        pointer.y = p.y;
        pointer.active = true;
        cursorGlow.style.left = (e.touches ? e.touches[0].clientX : e.clientX) + 'px';
        cursorGlow.style.top = (e.touches ? e.touches[0].clientY : e.clientY) + 'px';
        if (!state.interacted) {
            state.interacted = true;
            overlay.classList.add('hidden');
        }
    }

    function onPointerLeave() {
        pointer.active = false;
        pointer.x = -9999;
        pointer.y = -9999;
    }

    function triggerPulseAt(x, y) {
        emitShockwave(x, y);
        if (!state.interacted) {
            state.interacted = true;
            overlay.classList.add('hidden');
        }
    }

    const SHAPES = ['sphere', 'star', 'crystal', 'wave', 'liquid'];
    const SHAPE_NAMES = { sphere: '球体', star: '星芒', crystal: '晶体', wave: '波场', liquid: '液态' };
    const MODE_NAMES = { repel: '斥力', attract: '引力', vortex: '涡旋' };

    function setShape(shape) {
        state.shape = shape;
        shapeRail.querySelectorAll('.shape-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.shape === shape);
        });
        // 形态切换闪击
        flash.classList.remove('active');
        void flash.offsetWidth;
        flash.classList.add('active');
        // 注入一次全场微冲击，让切换更有生命感
        emitShockwave(center.x, center.y);
        spawnBurst(center.x, center.y, 18);
        updateModeIndicator();
    }

    function cycleShape() {
        const idx = SHAPES.indexOf(state.shape);
        const next = SHAPES[(idx + 1) % SHAPES.length];
        setShape(next);
    }

    function updateModeIndicator() {
        modeIndicator.textContent = MODE_NAMES[state.forceMode] + ' · ' + SHAPE_NAMES[state.shape];
    }

    canvas.addEventListener('mousemove', onPointerMove);
    canvas.addEventListener('mouseleave', onPointerLeave);
    canvas.addEventListener('touchmove', (e) => { e.preventDefault(); onPointerMove(e); }, { passive: false });
    canvas.addEventListener('touchend', onPointerLeave);

    canvas.addEventListener('click', (e) => {
        const p = localPointer(e);
        // 命中球体内部则切换形态，否则仅注入冲击波
        const dist = Math.hypot(p.x - center.x, p.y - center.y);
        if (dist < baseRadius * 1.15) {
            cycleShape();
        }
        triggerPulseAt(p.x, p.y);
    });

    stage.addEventListener('click', (e) => {
        if (e.target === stage) {
            const rect = stage.getBoundingClientRect();
            triggerPulseAt(e.clientX - rect.left, e.clientY - rect.top);
        }
    });

    btnPulse.addEventListener('click', () => {
        triggerPulseAt(center.x, center.y);
    });

    // === 控件绑定 ===

    themeToggle.addEventListener('click', (e) => {
        const btn = e.target.closest('.theme-btn');
        if (!btn) return;
        state.theme = btn.dataset.theme;
        document.body.dataset.theme = state.theme;
        themeToggle.querySelectorAll('.theme-btn').forEach((b) => b.classList.toggle('active', b === btn));
        flash.classList.remove('active');
        void flash.offsetWidth;
        flash.classList.add('active');
    });

    modeToggle.addEventListener('click', (e) => {
        const btn = e.target.closest('.mode-btn');
        if (!btn) return;
        state.forceMode = btn.dataset.mode;
        modeToggle.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
        updateModeIndicator();
    });

    shapeRail.addEventListener('click', (e) => {
        const btn = e.target.closest('.shape-btn');
        if (!btn) return;
        setShape(btn.dataset.shape);
    });

    btnFullscreen.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
        } else {
            document.exitFullscreen();
        }
    });

    paramStiffness.addEventListener('input', () => {
        state.stiffness = parseFloat(paramStiffness.value);
        valStiffness.textContent = state.stiffness.toFixed(1);
    });

    paramNoise.addEventListener('input', () => {
        state.noiseAmount = parseInt(paramNoise.value, 10) / 100;
        valNoise.textContent = paramNoise.value;
    });

    paramForce.addEventListener('input', () => {
        state.forceAmount = parseInt(paramForce.value, 10) / 100;
        valForce.textContent = paramForce.value;
    });

    window.addEventListener('resize', resize);
    document.addEventListener('fullscreenchange', () => setTimeout(resize, 60));

    // === Boot ===

    initOrbiters();
    updateModeIndicator();
    resize();
    requestAnimationFrame((t) => { lastFrame = t; loop(t); });
})();

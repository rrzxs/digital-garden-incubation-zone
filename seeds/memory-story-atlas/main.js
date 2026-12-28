/* ============================================================
   Memory Story Atlas 记忆故事图集
   Vanilla JS · 免构建 · 弹簧物理 + 乱码揭示 + 粒子流场
   ============================================================ */
(function () {
    'use strict';

    // === DOM Elements ===
    const stage = document.getElementById('atlas-stage');
    const linkGroup = document.getElementById('link-group');
    const flowCanvas = document.getElementById('flow-canvas');
    const ctx = flowCanvas.getContext('2d');

    const composer = document.getElementById('composer');
    const composerCoord = document.getElementById('composer-coord');
    const composerTitle = document.getElementById('composer-title');
    const composerNote = document.getElementById('composer-note');
    const composerClose = document.getElementById('composer-close');
    const emotionRow = document.getElementById('emotion-row');
    const btnPlant = document.getElementById('btn-plant');

    const focusPanel = document.getElementById('focus-panel');
    const focusGlow = document.getElementById('focus-glow');
    const focusIndex = document.getElementById('focus-index');
    const focusEmotion = document.getElementById('focus-emotion');
    const focusTitle = document.getElementById('focus-title');
    const focusNote = document.getElementById('focus-note');
    const focusDate = document.getElementById('focus-date');
    const focusClose = document.getElementById('focus-close');
    const btnDelete = document.getElementById('btn-delete-memory');

    const btnSeed = document.getElementById('btn-seed');
    const btnClear = document.getElementById('btn-clear');
    const btnReplay = document.getElementById('btn-replay');
    const playIcon = document.getElementById('play-icon');
    const replayProgress = document.getElementById('replay-progress');
    const replayTicks = document.getElementById('replay-ticks');
    const replayCount = document.getElementById('replay-count');
    const hintToast = document.getElementById('hint-toast');

    // === Constants & State ===
    const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
    const GLYPHS = '✦✧⋆✷✶✴✳·—◦◉◍01';
    const EMOTIONS = { warm: '温暖', joy: '欢愉', calm: '宁静', ache: '怅然', wonder: '惊奇' };
    const STORE_KEY = 'memory-story-atlas/v1';
    const PALETTE_KEY = 'memory-story-atlas/palette';

    let memories = [];       // { id, fx, fy, tx, ty (spring render), title, note, emotion, createdAt }
    let selectedEmotion = 'warm';
    let composerPos = { x: 0, y: 0 };
    let focusedId = null;
    let replaying = false;
    let nextId = 1;

    // === Utilities ===
    const lerp = (a, b, t) => a + (b - a) * t;
    const rand = (a, b) => a + Math.random() * (b - a);
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // 轻量伪 Simplex（value noise 平滑插值，足够驱动流场）
    const noiseTable = new Float32Array(512);
    for (let i = 0; i < 512; i++) noiseTable[i] = Math.random() * Math.PI * 2;
    function noiseAngle(x, y, t) {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = x - xi, yf = y - yi;
        const h = (a, b) => noiseTable[((a * 73 + b * 149 + Math.floor(t * 60)) % 512 + 512) % 512];
        const smooth = (u) => u * u * (3 - 2 * u);
        const sx = smooth(xf), sy = smooth(yf);
        const a0 = h(xi, yi), a1 = h(xi + 1, yi), a2 = h(xi, yi + 1), a3 = h(xi + 1, yi + 1);
        const top = lerp(a0, a1, sx), bot = lerp(a2, a3, sx);
        return lerp(top, bot, sy);
    }

    // === Scramble Reveal ===
    function scramble(el, text, speed = 28) {
        el.innerHTML = '';
        const spans = [];
        for (const ch of text) {
            const s = document.createElement('span');
            s.className = 'ch';
            s.textContent = ch === ' ' ? '\u00A0' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            el.appendChild(s);
            spans.push({ s, target: ch });
        }
        let frame = 0;
        const timer = setInterval(() => {
            frame++;
            let done = 0;
            spans.forEach((it, i) => {
                if (frame > i * 1.4 + 4) { it.s.textContent = it.target === ' ' ? '\u00A0' : it.target; done++; }
                else if (it.target !== ' ') {
                    it.s.textContent = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
                }
            });
            if (done >= spans.length) clearInterval(timer);
        }, speed);
    }

    // === Persistence ===
    function save() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(memories.map((m) => ({
                id: m.id, fx: m.fx, fy: m.fy, title: m.title, note: m.note,
                emotion: m.emotion, createdAt: m.createdAt
            }))));
        } catch (e) { /* 静默降级 */ }
    }
    function load() {
        try {
            const raw = localStorage.getItem(STORE_KEY);
            if (!raw) return;
            memories = JSON.parse(raw).map((m) => ({
                ...m, tx: m.fx * innerWidth, ty: m.fy * innerHeight, vx: 0, vy: 0
            }));
            nextId = memories.reduce((mx, m) => Math.max(mx, m.id), 0) + 1;
        } catch (e) { memories = []; }
    }

    // === 粒子流场背景 ===
    const particles = [];
    function initParticles() {
        particles.length = 0;
        const count = Math.min(90, Math.floor(innerWidth * innerHeight / 16000));
        for (let i = 0; i < count; i++) {
            particles.push({ x: rand(0, innerWidth), y: rand(0, innerHeight), s: rand(0.6, 1.8), a: rand(0.1, 0.4) });
        }
    }
    function drawParticles(t) {
        ctx.clearRect(0, 0, flowCanvas.width, flowCanvas.height);
        const style = getComputedStyle(document.body);
        const pc = style.getPropertyValue('--accent').trim() || '#fff';
        for (const p of particles) {
            const ang = noiseAngle(p.x * 0.0016, p.y * 0.0016, t * 0.00012);
            p.x += Math.cos(ang) * 0.35;
            p.y += Math.sin(ang) * 0.35;
            if (p.x < -10) p.x = innerWidth + 10;
            if (p.x > innerWidth + 10) p.x = -10;
            if (p.y < -10) p.y = innerHeight + 10;
            if (p.y > innerHeight + 10) p.y = -10;
            ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t * 0.002 + p.x));
            ctx.fillStyle = pc;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // === 礼花迸射 ===
    function burst(x, y, color) {
        const n = 16;
        for (let i = 0; i < n; i++) {
            const el = document.createElement('div');
            el.className = 'burst-particle';
            const size = rand(2, 5);
            el.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:${color};box-shadow:0 0 8px ${color};`;
            document.body.appendChild(el);
            const ang = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
            const dist = rand(40, 110);
            el.animate([
                { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
                { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist}px)) scale(0)`, opacity: 0 }
            ], { duration: rand(600, 1000), easing: EASE }).onfinish = () => el.remove();
        }
    }

    // === 节点渲染（弹簧物理） ===
    function createNodeEl(m) {
        const el = document.createElement('div');
        el.className = 'memory-node';
        el.dataset.id = m.id;
        el.innerHTML = `<div class="node-star"></div><div class="node-tag">${esc(m.title)}</div>`;
        el.style.setProperty('--node-color', `var(--em-${m.emotion})`);
        stage.appendChild(el);
        m.el = el;
        bindDrag(m);
        return el;
    }

    function plantMemory(m) {
        m.tx = m.fx * innerWidth;
        m.ty = m.fy * innerHeight;
        m.x = m.tx; m.y = m.ty; m.vx = 0; m.vy = 0;
        const el = createNodeEl(m);
        el.classList.add('planted');
        setTimeout(() => el.classList.remove('planted'), 950);
        scramble(el.querySelector('.node-tag'), m.title, 34);
        burst(m.tx, m.ty, getComputedStyle(document.body).getPropertyValue(`--em-${m.emotion}`).trim());
    }

    function renderMemories() {
        memories.forEach((m) => { if (!m.el) createNodeEl(m); });
        updateLinks();
        updateDock();
    }

    // === 连线（按时间顺序的故事路径） ===
    function updateLinks() {
        const sorted = [...memories].sort((a, b) => a.createdAt - b.createdAt);
        linkGroup.innerHTML = '';
        for (let i = 0; i < sorted.length - 1; i++) {
            const a = sorted[i], b = sorted[i + 1];
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            const mx = (a.x + b.x) / 2;
            path.setAttribute('d', `M ${a.x} ${a.y} Q ${mx} ${(a.y + b.y) / 2 + (b.x - a.x) * 0.18} ${b.x} ${b.y}`);
            path.dataset.a = a.id; path.dataset.b = b.id;
            linkGroup.appendChild(path);
        }
    }

    function highlightLinks(id, on) {
        linkGroup.querySelectorAll('path').forEach((p) => {
            if (String(p.dataset.a) === String(id) || String(p.dataset.b) === String(id)) {
                p.classList.toggle('lit', on);
            }
        });
    }

    // === 拖拽（弹簧跟随） ===
    function bindDrag(m) {
        let dragging = false;
        const onDown = (e) => {
            e.stopPropagation();
            dragging = true;
            m.el.classList.add('dragging');
            closeComposer();
        };
        const onMove = (e) => {
            if (!dragging) return;
            const pt = e.touches ? e.touches[0] : e;
            m.tx = clamp(pt.clientX, 20, innerWidth - 20);
            m.ty = clamp(pt.clientY, 90, innerHeight - 110);
        };
        const onUp = () => {
            if (!dragging) return;
            dragging = false;
            m.el.classList.remove('dragging');
            m.fx = m.tx / innerWidth; m.fy = m.ty / innerHeight;
            save();
        };
        m.el.addEventListener('pointerdown', onDown);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    }
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // === 节点点击（非拖拽时聚焦） ===
    stage.addEventListener('click', (e) => {
        const nodeEl = e.target.closest('.memory-node');
        if (nodeEl) {
            const m = memories.find((it) => String(it.id) === nodeEl.dataset.id);
            if (m) openFocus(m);
            return;
        }
        if (e.target.closest('.atlas-header') || e.target.closest('.replay-dock')) return;
        // 播种新记忆
        composerPos = { x: clamp(e.clientX, 180, innerWidth - 180), y: clamp(e.clientY, 200, innerHeight - 240) };
        openComposer();
    });

    // === 播种器 ===
    function openComposer() {
        composer.style.left = composerPos.x + 'px';
        composer.style.top = composerPos.y + 'px';
        composerCoord.textContent = `X:${String(Math.round(composerPos.x)).padStart(4, '0')} · Y:${String(Math.round(composerPos.y)).padStart(4, '0')}`;
        composer.classList.add('open');
        composer.setAttribute('aria-hidden', 'false');
        setTimeout(() => composerTitle.focus(), 350);
    }
    function closeComposer() {
        composer.classList.remove('open');
        composer.setAttribute('aria-hidden', 'true');
    }
    composerClose.addEventListener('click', closeComposer);

    emotionRow.addEventListener('click', (e) => {
        const chip = e.target.closest('.emotion-chip');
        if (!chip) return;
        selectedEmotion = chip.dataset.emotion;
        emotionRow.querySelectorAll('.emotion-chip').forEach((c) => c.classList.remove('selected'));
        chip.classList.add('selected');
    });

    function plant() {
        const title = composerTitle.value.trim() || '未命名的星光';
        const note = composerNote.value.trim();
        const m = {
            id: nextId++,
            fx: composerPos.x / innerWidth,
            fy: composerPos.y / innerHeight,
            title, note,
            emotion: selectedEmotion,
            createdAt: Date.now()
        };
        memories.push(m);
        plantMemory(m);
        save();
        updateDock();
        hintToast.classList.add('hidden');
        closeComposer();
        composerTitle.value = '';
        composerNote.value = '';
    }
    btnPlant.addEventListener('click', plant);
    composer.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && e.target === composerTitle) { e.preventDefault(); plant(); }
        if (e.key === 'Escape') closeComposer();
    });

    // === 聚焦面板（打字机） ===
    let typeTimer = null;
    function typeNote(text) {
        clearInterval(typeTimer);
        focusNote.innerHTML = '';
        const caret = document.createElement('span');
        caret.className = 'caret';
        focusNote.appendChild(caret);
        let i = 0;
        typeTimer = setInterval(() => {
            if (i >= text.length) { clearInterval(typeTimer); return; }
            caret.before(document.createTextNode(text[i++]));
        }, 26);
    }
    function openFocus(m) {
        focusedId = m.id;
        const idx = [...memories].sort((a, b) => a.createdAt - b.createdAt).findIndex((it) => it.id === m.id) + 1;
        focusIndex.textContent = 'Nº ' + String(idx).padStart(2, '0');
        focusEmotion.textContent = EMOTIONS[m.emotion] || '温暖';
        focusDate.textContent = new Date(m.createdAt).toLocaleString('zh-CN', { hour12: false });
        focusGlow.style.setProperty('--node-color', `var(--em-${m.emotion})`);
        focusEmotion.style.setProperty('--node-color', `var(--em-${m.emotion})`);
        scramble(focusTitle, m.title, 30);
        typeNote(m.note || '（这段记忆还没有被写下的故事）');
        focusPanel.classList.remove('open');
        void focusPanel.offsetWidth; // 重启动效
        focusPanel.classList.add('open');
        focusPanel.setAttribute('aria-hidden', 'false');
        highlightLinks(m.id, true);
        if (m.el) {
            m.el.classList.add('playing');
            setTimeout(() => m.el && m.el.classList.remove('playing'), 1400);
        }
    }
    function closeFocus() {
        focusPanel.classList.remove('open');
        focusPanel.setAttribute('aria-hidden', 'true');
        highlightLinks(focusedId, false);
        focusedId = null;
    }
    focusClose.addEventListener('click', closeFocus);

    btnDelete.addEventListener('click', () => {
        const m = memories.find((it) => it.id === focusedId);
        if (!m) return;
        if (m.el) {
            const rect = { x: m.x, y: m.y };
            m.el.animate([
                { opacity: 1, transform: `translate(-50%,-50%) scale(1) rotate(0deg)` },
                { opacity: 0, transform: `translate(-50%,-50%) scale(0.2) rotate(120deg)` }
            ], { duration: 650, easing: EASE }).onfinish = () => m.el.remove();
            burst(rect.x, rect.y, getComputedStyle(document.body).getPropertyValue(`--em-${m.emotion}`).trim());
        }
        memories = memories.filter((it) => it.id !== m.id);
        save();
        closeFocus();
        updateLinks();
        updateDock();
    });

    // === 回放轨道 ===
    function updateDock() {
        replayCount.textContent = memories.length + ' MEMORIES';
        replayTicks.innerHTML = '';
        const sorted = [...memories].sort((a, b) => a.createdAt - b.createdAt);
        sorted.forEach((m) => {
            const t = document.createElement('div');
            t.className = 'replay-tick';
            t.style.left = ((m.createdAt - sorted[0].createdAt) / Math.max(1, sorted[sorted.length - 1].createdAt - sorted[0].createdAt) * 100) + '%';
            replayTicks.appendChild(t);
        });
        if (!memories.length) replayProgress.style.width = '0%';
    }

    let replayTimer = null;
    btnReplay.addEventListener('click', () => {
        if (replaying) { stopReplay(); return; }
        const sorted = [...memories].sort((a, b) => a.createdAt - b.createdAt);
        if (!sorted.length) return;
        replaying = true;
        playIcon.textContent = '❚❚';
        const span = Math.max(1200, sorted.length * 1500);
        const t0 = performance.now();
        let lastIdx = -1;
        const step = (now) => {
            const p = Math.min(1, (now - t0) / span);
            replayProgress.style.width = (p * 100) + '%';
            const idx = Math.min(sorted.length - 1, Math.floor(p * sorted.length));
            const ticks = replayTicks.querySelectorAll('.replay-tick');
            ticks.forEach((t, i) => t.classList.toggle('passed', i <= idx));
            if (idx !== lastIdx && sorted[idx]) {
                if (lastIdx >= 0 && sorted[lastIdx].el) sorted[lastIdx].el.classList.remove('playing');
                const m = sorted[idx];
                if (m.el) m.el.classList.add('playing');
                openFocus(m);
                lastIdx = idx;
            }
            if (p < 1 && replaying) { replayTimer = requestAnimationFrame(step); }
            else stopReplay();
        };
        replayTimer = requestAnimationFrame(step);
    });
    function stopReplay() {
        replaying = false;
        playIcon.textContent = '▶';
        cancelAnimationFrame(replayTimer);
        memories.forEach((m) => m.el && m.el.classList.remove('playing'));
        replayProgress.style.width = '0%';
        replayTicks.querySelectorAll('.replay-tick').forEach((t) => t.classList.remove('passed'));
    }

    // === 演示 / 清空 ===
    const DEMO = [
        { title: '夏夜的第一颗星', note: '外婆的院子里，竹椅吱呀作响。她说最亮的那颗是有人在想你。', emotion: 'warm', fx: 0.24, fy: 0.32 },
        { title: '海边的风', note: '赤脚踩进浪里的那一刻，整个夏天都凉了半拍。', emotion: 'calm', fx: 0.46, fy: 0.5 },
        { title: '第一次远行', note: '绿皮火车摇晃了一夜，天亮时窗外的田野全是金色的。', emotion: 'wonder', fx: 0.62, fy: 0.3 },
        { title: '旧站的雨', note: '伞坏了，雨很大。你在檐下等了一班又一班不打算上的车。', emotion: 'ache', fx: 0.78, fy: 0.52 },
        { title: '深夜厨房的灯', note: '和朋友煮了一碗加蛋的面，笑到邻居敲墙。', emotion: 'joy', fx: 0.56, fy: 0.68 }
    ];
    btnSeed.addEventListener('click', () => {
        const base = Date.now() - DEMO.length * 3600_000;
        DEMO.forEach((d, i) => {
            const m = { ...d, id: nextId++, createdAt: base + i * 3600_000 };
            memories.push(m);
            plantMemory(m);
        });
        save();
        updateLinks();
        updateDock();
        hintToast.classList.add('hidden');
    });
    btnClear.addEventListener('click', () => {
        memories.forEach((m) => {
            if (m.el) m.el.animate([
                { opacity: 1, filter: 'blur(0px)' },
                { opacity: 0, filter: 'blur(14px)' }
            ], { duration: 700, easing: EASE, fill: 'forwards' }).onfinish = () => m.el.remove();
        });
        memories = [];
        stopReplay();
        closeFocus();
        closeComposer();
        save();
        setTimeout(() => { updateLinks(); updateDock(); }, 720);
        hintToast.classList.remove('hidden');
    });

    // === 配色切换 ===
    const paletteSwitch = document.getElementById('palette-switch');
    function setPalette(name) {
        document.body.dataset.palette = name;
        paletteSwitch.querySelectorAll('.palette-dot').forEach((d) => d.classList.toggle('active', d.dataset.palette === name));
        try { localStorage.setItem(PALETTE_KEY, name); } catch (e) { /* noop */ }
    }
    paletteSwitch.addEventListener('click', (e) => {
        const dot = e.target.closest('.palette-dot');
        if (dot) setPalette(dot.dataset.palette);
    });

    // === 主循环（弹簧物理） ===
    function tick(t) {
        for (const m of memories) {
            if (m.x === undefined) { m.x = m.fx * innerWidth; m.y = m.fy * innerHeight; }
            // 弹簧-阻尼
            m.vx = (m.vx + (m.tx - m.x) * 0.085) * 0.82;
            m.vy = (m.vy + (m.ty - m.y) * 0.085) * 0.82;
            m.x += m.vx; m.y += m.vy;
            if (m.el) {
                m.el.style.transform = `translate(${m.x - 0}px, ${m.y - 0}px) translate(-50%, -50%) rotate(${clamp(m.vx * 0.25, -6, 6)}deg)`;
            }
        }
        // 节点标签避让视口边缘
        drawParticles(t);
        requestAnimationFrame(tick);
    }

    // === Resize ===
    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            flowCanvas.width = innerWidth; flowCanvas.height = innerHeight;
            initParticles();
            for (const m of memories) {
                m.tx = m.fx * innerWidth; m.ty = m.fy * innerHeight;
                if (m.x === undefined) { m.x = m.tx; m.y = m.ty; }
            }
        }, 150);
    });

    // === Init ===
    flowCanvas.width = innerWidth;
    flowCanvas.height = innerHeight;
    initParticles();

    let savedPalette = 'dusk';
    try { savedPalette = localStorage.getItem(PALETTE_KEY) || 'dusk'; } catch (e) { /* noop */ }
    setPalette(savedPalette);

    load();
    renderMemories();
    memories.forEach((m) => { if (m.el) m.el.style.transform = `translate(${m.x}px, ${m.y}px) translate(-50%,-50%)`; });

    scramble(document.querySelector('.brand-title'), 'Memory Story Atlas', 32);
    requestAnimationFrame(tick);
})();

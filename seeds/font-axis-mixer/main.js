/* ============================================================
   Font Axis Mixer — 字轴混音台
   两块字体 Deck 以弹簧物理在流体曲线下混流：
   十字推子驱动字符级错峰翻面、共享轴连续插值、
   点击冲击波踢轴、乱码揭示与呼吸律动。
   ============================================================ */
(function () {
    'use strict';

    // === 常量与工具 ===
    const EASE_SPRING = { stiff: 0.085, damping: 0.80 };
    const SCRAMBLE_POOL = '!<>-_\\/[]{}=+*^?#$%&ABCDEFGHKMNPQRSTVWXYZ0123456789';
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const rand = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[(Math.random() * arr.length) | 0];

    // === 字体注册表（可变字体 + 坐标轴元数据） ===
    const FONTS = {
        'roboto-flex': {
            label: 'Roboto Flex',
            family: "'Roboto Flex', sans-serif",
            axes: [
                { tag: 'wght', label: 'WEIGHT', min: 100, max: 900, def: 400 },
                { tag: 'wdth', label: 'WIDTH', min: 25, max: 151, def: 100 },
                { tag: 'opsz', label: 'OPTICAL', min: 8, max: 144, def: 14 },
                { tag: 'slnt', label: 'SLANT', min: -10, max: 0, def: 0 },
                { tag: 'GRAD', label: 'GRADE', min: -200, max: 150, def: 0 }
            ]
        },
        'fraunces': {
            label: 'Fraunces',
            family: "'Fraunces', serif",
            axes: [
                { tag: 'wght', label: 'WEIGHT', min: 100, max: 900, def: 400 },
                { tag: 'opsz', label: 'OPTICAL', min: 9, max: 144, def: 72 },
                { tag: 'SOFT', label: 'SOFT', min: 0, max: 100, def: 0 },
                { tag: 'WONK', label: 'WONK', min: 0, max: 1, def: 0 }
            ]
        },
        'inter': {
            label: 'Inter',
            family: "'Inter', sans-serif",
            axes: [
                { tag: 'wght', label: 'WEIGHT', min: 100, max: 900, def: 400 },
                { tag: 'opsz', label: 'OPTICAL', min: 14, max: 32, def: 14 }
            ]
        },
        'outfit': {
            label: 'Outfit',
            family: "'Outfit', sans-serif",
            axes: [
                { tag: 'wght', label: 'WEIGHT', min: 100, max: 900, def: 400 }
            ]
        }
    };
    const FONT_KEYS = Object.keys(FONTS);

    // === 预设 ===
    const PRESETS = [
        {
            name: '霓虹细线',
            a: { font: 'roboto-flex', axes: { wght: 150, wdth: 118, GRAD: 120, opsz: 60 } },
            b: { font: 'inter', axes: { wght: 190, opsz: 32 } }
        },
        {
            name: '宽幅宣言',
            a: { font: 'roboto-flex', axes: { wght: 850, wdth: 148, slnt: -6 } },
            b: { font: 'outfit', axes: { wght: 820 } }
        },
        {
            name: '书卷衬线',
            a: { font: 'fraunces', axes: { wght: 380, opsz: 144, SOFT: 45, WONK: 1 } },
            b: { font: 'fraunces', axes: { wght: 640, opsz: 100, SOFT: 20 } }
        },
        {
            name: '俏皮律动',
            a: { font: 'fraunces', axes: { wght: 560, SOFT: 85, WONK: 1, opsz: 40 } },
            b: { font: 'roboto-flex', axes: { wght: 470, wdth: 68, GRAD: -80 } }
        },
        {
            name: '空气留白',
            a: { font: 'inter', axes: { wght: 230, opsz: 18 } },
            b: { font: 'outfit', axes: { wght: 260 } }
        }
    ];

    // === DOM Elements ===
    const $ = (id) => document.getElementById(id);
    const deckEls = { a: $('deck-a'), b: $('deck-b') };
    const stageEl = $('stage');
    const specimenEl = $('specimen');
    const telemetryEl = $('telemetry');
    const faderEl = $('crossfader');
    const faderThumb = $('fader-thumb');
    const faderFill = $('fader-fill');
    const faderNameA = $('fader-name-a');
    const faderNameB = $('fader-name-b');
    const sampleInput = $('sample-input');
    const sizeRange = $('size-range');
    const sizeValue = $('size-value');
    const presetRow = $('preset-row');
    const toastEl = $('toast');
    const cursorGlow = $('cursor-glow');

    // === 状态模型 ===
    function makeDeck(fontKey) {
        const meta = FONTS[fontKey];
        return {
            meta,
            axes: meta.axes.map((ax) => ({
                ...ax,
                val: ax.def, target: ax.def, vel: 0,
                slider: null, valueEl: null, dragging: false
            }))
        };
    }
    const state = {
        decks: { a: makeDeck('roboto-flex'), b: makeDeck('fraunces') },
        t: 0, tTarget: 0,           // 十字推子位置（弹簧平滑）
        fontSize: 120,
        breathe: false,
        chars: [],                  // { el, stagger, scrambleUntil, settleAt }
        scrambleUntil: 0,
        activePreset: -1
    };

    // === 乱码揭示 ===
    function triggerScramble(ms) {
        state.scrambleUntil = performance.now() + (ms || 620);
        state.chars.forEach((c, i) => { c.settleAt = state.scrambleUntil - 60 + i * 42; });
    }

    // === 样张字符重建 ===
    function buildSpecimen(text) {
        specimenEl.innerHTML = '';
        state.chars = [];
        const chars = [...(text || ' ')]; // Array.from 支持代理对
        chars.forEach((ch, i) => {
            const span = document.createElement('span');
            span.className = 'char';
            if (/\s/.test(ch)) {
                span.classList.add('char-space');
                span.innerHTML = '&nbsp;';
            } else {
                span.textContent = ch;
            }
            span.style.animationDelay = (i * 45) + 'ms';
            specimenEl.appendChild(span);
            state.chars.push({
                el: span,
                glyph: /\s/.test(ch) ? null : ch,
                // 每个字符的翻面阈值散布在 0.22 ~ 0.78，形成错峰波
                stagger: rand(0.22, 0.78),
                settleAt: 0
            });
        });
    }

    // === Deck 面板渲染 ===
    function renderDeck(side) {
        const deck = state.decks[side];
        const el = deckEls[side];
        el.innerHTML = '';

        const head = document.createElement('div');
        head.className = 'deck-head';
        head.innerHTML = `<span class="deck-tag">DECK ${side.toUpperCase()}</span>
            <button class="deck-swap" data-side="${side}" title="随机换一款字体">↻ 换字体</button>`;
        el.appendChild(head);

        const fonts = document.createElement('div');
        fonts.className = 'deck-fonts';
        FONT_KEYS.forEach((key) => {
            const chip = document.createElement('button');
            chip.className = 'font-chip' + (deck.meta === FONTS[key] ? ' is-active' : '');
            chip.textContent = FONTS[key].label;
            chip.addEventListener('click', () => {
                state.decks[side] = makeDeck(key);
                state.activePreset = -1;
                renderDeck(side);
                triggerScramble(560);
                updateFaderNames();
            });
            fonts.appendChild(chip);
        });
        el.appendChild(fonts);

        const list = document.createElement('div');
        list.className = 'axis-list';
        deck.axes.forEach((ax) => {
            const row = document.createElement('div');
            row.className = 'axis-row';
            const head2 = document.createElement('div');
            head2.className = 'axis-head';
            head2.innerHTML = `<span class="axis-tag">${ax.tag} · ${ax.label}</span>
                <span class="axis-value"></span>`;
            const slider = document.createElement('input');
            slider.type = 'range';
            slider.className = 'axis-slider';
            slider.min = ax.min; slider.max = ax.max; slider.step = ax.tag === 'WONK' ? 1 : 1;
            slider.value = Math.round(ax.def);
            slider.setAttribute('aria-label', `${ax.tag} ${ax.label}`);
            slider.addEventListener('input', () => {
                ax.target = parseFloat(slider.value);
                state.activePreset = -1;
                syncPresetChips();
            });
            slider.addEventListener('pointerdown', () => { ax.dragging = true; });
            window.addEventListener('pointerup', () => { ax.dragging = false; });
            ax.slider = slider;
            ax.valueEl = head2.querySelector('.axis-value');
            row.appendChild(head2);
            row.appendChild(slider);
            list.appendChild(row);
        });
        el.appendChild(list);
        syncSliderFills(deck);
    }

    function syncSliderFills(deck) {
        deck.axes.forEach((ax) => {
            if (!ax.slider) return;
            const pct = ((ax.val - ax.min) / (ax.max - ax.min)) * 100;
            ax.slider.style.setProperty('--fill', pct + '%');
        });
    }

    function updateFaderNames() {
        faderNameA.textContent = 'A · ' + state.decks.a.meta.label.toUpperCase();
        faderNameB.textContent = state.decks.b.meta.label.toUpperCase() + ' · B';
    }

    // === 混合计算 ===
    function computeBlend() {
        const A = state.decks.a, B = state.decks.b;
        const tagsB = new Set(B.axes.map((x) => x.tag));
        const shared = A.axes.filter((x) => tagsB.has(x.tag)).map((x) => x.tag);
        // 共享轴插值映射
        const blend = {};
        shared.forEach((tag) => {
            const axA = A.axes.find((x) => x.tag === tag);
            const axB = B.axes.find((x) => x.tag === tag);
            blend[tag] = lerp(axA.val, axB.val, state.t);
        });
        return blend;
    }

    function settingsFor(deck, blend) {
        return deck.axes.map((ax) => {
            const v = blend[ax.tag] !== undefined ? blend[ax.tag] : ax.val;
            return `"${ax.tag}" ${v.toFixed(0)}`;
        }).join(', ');
    }

    // === 每帧渲染 ===
    function render(time) {
        const blend = computeBlend();
        const now = performance.now();
        const scrambling = now < state.scrambleUntil;

        state.chars.forEach((c, i) => {
            if (!c.el.isConnected) return;
            // 字符翻面：推子越过该字符的错峰阈值即切换 Deck
            const onB = state.t >= c.stagger;
            const deck = onB ? state.decks.b : state.decks.a;
            c.el.style.fontFamily = deck.meta.family;
            c.el.style.fontSize = state.fontSize + 'px';

            // 呼吸律动：共享轴轻微正弦漂移
            let settings = settingsFor(deck, blend);
            if (state.breathe) {
                const phase = time * 0.0011 + i * 0.35;
                settings = deck.axes.map((ax) => {
                    const base = blend[ax.tag] !== undefined ? blend[ax.tag] : ax.val;
                    const amp = (ax.max - ax.min) * 0.07;
                    const v = base + Math.sin(phase) * amp;
                    return `"${ax.tag}" ${clamp(v, ax.min, ax.max).toFixed(0)}`;
                }).join(', ');
            }
            c.el.style.fontVariationSettings = settings;

            // 翻面瞬间的果冻脉冲
            const dist = clamp(1 - Math.abs(state.t - c.stagger) * 5.5, 0, 1);
            if (dist > 0.001) {
                c.el.style.transform =
                    `translateY(${-dist * 10}px) scale(${1 + dist * 0.16}) rotate(${dist * (onB ? 2.5 : -2.5)}deg)`;
                c.el.style.opacity = String(1 - dist * 0.25);
                c.el.style.filter = dist > 0.4 ? `blur(${(dist - 0.4) * 5}px)` : '';
            } else {
                c.el.style.transform = '';
                c.el.style.opacity = '';
                c.el.style.filter = '';
            }

            // 乱码揭示
            if (scrambling && c.glyph) {
                if (now > c.settleAt) {
                    if (c.el.textContent !== c.glyph) c.el.textContent = c.glyph;
                } else {
                    c.el.textContent = pick(SCRAMBLE_POOL);
                }
            }
        });
    }

    function renderTelemetry() {
        const blend = computeBlend();
        const dom = state.t < 0.5 ? state.decks.a : state.decks.b;
        const parts = dom.axes.map((ax) => {
            const v = blend[ax.tag] !== undefined ? blend[ax.tag] : ax.val;
            return `${ax.tag} ${v.toFixed(0)}`;
        });
        telemetryEl.innerHTML =
            `MIX <b>${state.t.toFixed(2)}</b> · DOMINANT <b>${dom.meta.label.toUpperCase()}</b> · ${parts.join(' · ')}` +
            (state.breathe ? ' · <b>BREATHING</b>' : '');
    }

    // === 弹簧物理循环 ===
    function tick(time) {
        // 推子平滑
        state.t += (state.tTarget - state.t) * 0.22;
        faderThumb.style.left = (state.t * 100) + '%';
        faderFill.style.width = (state.t * 100) + '%';
        faderEl.setAttribute('aria-valuenow', String(Math.round(state.t * 100)));

        // 各轴弹簧积分
        ['a', 'b'].forEach((side) => {
            const deck = state.decks[side];
            deck.axes.forEach((ax) => {
                const force = (ax.target - ax.val) * EASE_SPRING.stiff;
                ax.vel = (ax.vel + force) * EASE_SPRING.damping;
                ax.val += ax.vel;
                if (ax.slider && !ax.dragging) {
                    const rounded = Math.round(ax.val);
                    if (Math.abs(parseFloat(ax.slider.value) - rounded) > 0.5) {
                        ax.slider.value = rounded;
                    }
                    if (ax.valueEl) ax.valueEl.textContent = ax.val.toFixed(0);
                }
            });
            syncSliderFills(deck);
        });

        render(time);
        if ((time | 0) % 5 === 0) renderTelemetry();
        requestAnimationFrame(tick);
    }

    // === 十字推子交互 ===
    let faderDragging = false;
    function faderFromEvent(e) {
        const rect = faderEl.getBoundingClientRect();
        state.tTarget = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        state.activePreset = -1;
        syncPresetChips();
    }
    faderEl.addEventListener('pointerdown', (e) => {
        faderDragging = true;
        faderEl.setPointerCapture(e.pointerId);
        faderFromEvent(e);
    });
    faderEl.addEventListener('pointermove', (e) => { if (faderDragging) faderFromEvent(e); });
    faderEl.addEventListener('pointerup', () => { faderDragging = false; });
    faderEl.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { state.tTarget = clamp(state.tTarget - 0.06, 0, 1); e.preventDefault(); }
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { state.tTarget = clamp(state.tTarget + 0.06, 0, 1); e.preventDefault(); }
    });

    // === 冲击波踢轴（点击舞台） ===
    stageEl.addEventListener('pointerdown', (e) => {
        const rect = stageEl.getBoundingClientRect();
        spawnRing(e.clientX - rect.left, e.clientY - rect.top);
        burstParticles(e.clientX, e.clientY);
        // 踢轴：给两 Deck 的主轴注入速度，弹簧自然回弹
        ['a', 'b'].forEach((side) => {
            state.decks[side].axes.forEach((ax) => {
                if (ax.tag === 'wght' || ax.tag === 'wdth' || ax.tag === 'SOFT') {
                    const mid = (ax.min + ax.max) / 2;
                    const dir = ax.val < mid ? 1 : -1;
                    ax.vel += dir * (ax.max - ax.min) * rand(0.28, 0.5);
                }
            });
        });
    });

    function spawnRing(x, y) {
        const ring = document.createElement('div');
        ring.className = 'ring';
        ring.style.left = x + 'px';
        ring.style.top = y + 'px';
        $('stage-rings').appendChild(ring);
        ring.addEventListener('animationend', () => ring.remove());
    }

    // === 粒子流场背景 ===
    const canvas = $('field-canvas');
    const ctx = canvas.getContext('2d');
    let particles = [];
    let bursts = [];

    function resizeCanvas() {
        canvas.width = innerWidth * devicePixelRatio;
        canvas.height = innerHeight * devicePixelRatio;
        canvas.style.width = innerWidth + 'px';
        canvas.style.height = innerHeight + 'px';
        ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    function initParticles() {
        particles = Array.from({ length: 70 }, () => ({
            x: Math.random() * innerWidth,
            y: Math.random() * innerHeight,
            vx: rand(-0.12, 0.12),
            vy: rand(-0.12, 0.12),
            r: rand(0.6, 1.9),
            alpha: rand(0.08, 0.32)
        }));
    }
    initParticles();

    function burstParticles(x, y) {
        for (let i = 0; i < 16; i++) {
            const ang = Math.random() * Math.PI * 2;
            const sp = rand(1.5, 5);
            bursts.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, r: rand(1, 2.6) });
        }
    }

    function accentRGB() {
        const cs = getComputedStyle(document.body);
        return cs.getPropertyValue('--accent').trim().split(/\s+/).map(Number);
    }

    function drawParticles(time) {
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        const [ar, ag, ab] = accentRGB();
        // 漂浮尘埃
        particles.forEach((p) => {
            const wob = Math.sin(time * 0.0004 + p.y * 0.01) * 0.16;
            p.x += p.vx + wob;
            p.y += p.vy;
            if (p.x < -10) p.x = innerWidth + 10;
            if (p.x > innerWidth + 10) p.x = -10;
            if (p.y < -10) p.y = innerHeight + 10;
            if (p.y > innerHeight + 10) p.y = -10;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${ar},${ag},${ab},${p.alpha})`;
            ctx.fill();
        });
        // 冲击波迸射
        bursts = bursts.filter((b) => b.life > 0.02);
        bursts.forEach((b) => {
            b.x += b.vx; b.y += b.vy;
            b.vx *= 0.94; b.vy *= 0.94;
            b.life *= 0.93;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r * b.life + 0.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${ar},${ag},${ab},${b.life * 0.8})`;
            ctx.fill();
        });
        requestAnimationFrame(drawParticles);
    }

    // === 光标柔光晕 ===
    document.addEventListener('pointermove', (e) => {
        cursorGlow.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    });

    // === 顶部动作 ===
    $('btn-shuffle').addEventListener('click', () => {
        ['a', 'b'].forEach((side) => {
            const deck = state.decks[side];
            // 小概率连字体一起换
            if (Math.random() < 0.35) {
                const key = pick(FONT_KEYS);
                state.decks[side] = makeDeck(key);
                renderDeck(side);
            }
            state.decks[side].axes.forEach((ax) => {
                ax.target = rand(ax.min, ax.max);
                if (ax.tag === 'WONK') ax.target = Math.random() < 0.5 ? 0 : 1;
            });
        });
        state.tTarget = Math.random() < 0.15 ? rand(0, 1) : state.tTarget;
        state.activePreset = -1;
        syncPresetChips();
        triggerScramble(640);
        showToast('AXES SHUFFLED ✦ 随机混轴');
    });

    $('btn-reset').addEventListener('click', () => {
        state.decks.a = makeDeck('roboto-flex');
        state.decks.b = makeDeck('fraunces');
        renderDeck('a'); renderDeck('b');
        state.tTarget = 0;
        state.activePreset = -1;
        syncPresetChips();
        updateFaderNames();
        triggerScramble(500);
        showToast('RESET · 归零');
    });

    const THEMES = ['indigo', 'ember', 'jade', 'magenta'];
    $('btn-theme').addEventListener('click', (e) => {
        const cur = THEMES.indexOf(document.body.dataset.theme);
        document.body.dataset.theme = THEMES[(cur + 1) % THEMES.length];
        showToast('THEME · ' + document.body.dataset.theme.toUpperCase());
        e.currentTarget.classList.add('is-on');
        setTimeout(() => e.currentTarget.classList.remove('is-on'), 500);
    });

    $('btn-breathe').addEventListener('click', (e) => {
        state.breathe = !state.breathe;
        e.currentTarget.classList.toggle('is-on', state.breathe);
        showToast(state.breathe ? 'BREATH ON · 呼吸律动开启' : 'BREATH OFF · 律动停止');
    });

    $('btn-copy').addEventListener('click', () => {
        const blend = computeBlend();
        const dom = state.t < 0.5 ? state.decks.a : state.decks.b;
        const settings = dom.axes.map((ax) => {
            const v = blend[ax.tag] !== undefined ? blend[ax.tag] : ax.val;
            return `"${ax.tag}" ${v.toFixed(0)}`;
        }).join(', ');
        const css = `font-family: ${dom.meta.family.replace(/, sans-serif|, serif/, '')};\nfont-variation-settings: ${settings};`;
        navigator.clipboard.writeText(css).then(() => {
            showToast('CSS COPIED · 已复制当前混合轴');
        }).catch(() => {
            showToast(css.replace(/\n/g, ' '));
        });
    });

    // === 预设 ===
    function syncPresetChips() {
        [...presetRow.children].forEach((chip, i) => {
            chip.classList.toggle('is-active', i === state.activePreset);
        });
    }
    PRESETS.forEach((p, i) => {
        const chip = document.createElement('button');
        chip.className = 'preset-chip';
        chip.textContent = p.name;
        chip.addEventListener('click', () => applyPreset(i));
        presetRow.appendChild(chip);
    });
    function applyPreset(i) {
        const p = PRESETS[i];
        state.decks.a = makeDeck(p.a.font);
        state.decks.b = makeDeck(p.b.font);
        Object.entries(p.a.axes).forEach(([tag, v]) => {
            const ax = state.decks.a.axes.find((x) => x.tag === tag);
            if (ax) ax.target = v;
        });
        Object.entries(p.b.axes).forEach(([tag, v]) => {
            const ax = state.decks.b.axes.find((x) => x.tag === tag);
            if (ax) ax.target = v;
        });
        renderDeck('a'); renderDeck('b');
        state.activePreset = i;
        syncPresetChips();
        updateFaderNames();
        triggerScramble(540);
    }

    // === 控制条 ===
    sampleInput.addEventListener('input', () => {
        buildSpecimen(sampleInput.value);
    });
    sizeRange.addEventListener('input', () => {
        state.fontSize = parseInt(sizeRange.value, 10);
        sizeValue.textContent = sizeRange.value;
    });

    // === Toast ===
    let toastTimer = null;
    function showToast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('is-visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2200);
    }

    // === 初始化 ===
    renderDeck('a');
    renderDeck('b');
    buildSpecimen(sampleInput.value);
    updateFaderNames();
    applyPreset(0);
    state.tTarget = 0;
    requestAnimationFrame(tick);
    requestAnimationFrame(drawParticles);
    setTimeout(() => triggerScramble(700), 300);
})();

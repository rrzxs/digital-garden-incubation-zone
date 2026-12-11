/* ============================================================
   Dream Shelf · 梦境之架
   梦境装瓶 · 弹簧物理 · 乱码揭示 · 粒子流场 · localStorage 持久化
   maintainer: EDEN
   ============================================================ */

(function () {
    'use strict';

    // === DOM Elements ===
    const canvas = document.getElementById('particle-canvas');
    const ctx = canvas.getContext('2d');
    const bottleRow = document.getElementById('bottle-row');
    const emptyHint = document.getElementById('empty-hint');
    const composerCount = document.getElementById('composer-count');
    const dreamInput = document.getElementById('dream-input');
    const dreamTitleInput = document.getElementById('dream-title-input');
    const bottleBtn = document.getElementById('bottle-btn');
    const hudText = document.getElementById('hud-text');
    const overlay = document.getElementById('dream-overlay');
    const dreamMoon = document.getElementById('dream-moon');
    const dreamDate = document.getElementById('dream-date');
    const dreamTitle = document.getElementById('dream-title');
    const dreamBody = document.getElementById('dream-body');
    const dreamClose = document.getElementById('dream-close');
    const dreamRelease = document.getElementById('dream-release');
    const dreamReseal = document.getElementById('dream-reseal');
    const toast = document.getElementById('toast');

    // === Constants & State ===
    const STORAGE_KEY = 'dream-shelf:v1';
    const SCRAMBLE_CHARS = '☾✧⋆∘◇⋄·lunardreammistechoveil✦';
    const PROXIMITY = 240;
    let dreams = [];
    let bottles = []; // { el, dream, rx, ry, vrx, vry, lift, vlift, hover, rect }
    let cursor = { x: -9999, y: -9999, active: false };
    let openDreamId = null;
    let toastTimer = null;

    // === Utilities ===
    function hashString(str) {
        let h = 2166136261;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return Math.abs(h);
    }

    function hueFromDream(dream) {
        return hashString(dream.text + (dream.title || '')) % 360;
    }

    function moonFromDream(dream) {
        const set = ['☽', '☾', '◐', '◑', '◒', '◓', '⊘', '☾'];
        return set[hashString(dream.title || dream.text) % set.length];
    }

    function clamp(v, min, max) {
        return Math.min(max, Math.max(min, v));
    }

    function getPaletteRGB() {
        const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
        const m = accent.match(/^#([0-9a-f]{6})$/i);
        if (!m) return [142, 240, 207];
        const n = parseInt(m[1], 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    // === Persistence ===
    function loadDreams() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            dreams = raw ? JSON.parse(raw) : [];
        } catch (e) {
            dreams = [];
        }
    }

    function saveDreams() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(dreams));
        } catch (e) { /* 存储不可用时静默降级 */ }
    }

    // === Toast ===
    function showToast(msg) {
        toast.textContent = msg;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
    }

    // === Scramble Reveal (乱码揭示) ===
    function scrambleReveal(el, targetText, duration) {
        const start = performance.now();
        const len = targetText.length;
        function frame(now) {
            const p = clamp((now - start) / duration, 0, 1);
            const eased = 1 - Math.pow(1 - p, 4);
            const solidCount = Math.floor(eased * len);
            let out = '';
            for (let i = 0; i < len; i++) {
                if (i < solidCount || targetText[i] === ' ') {
                    out += targetText[i];
                } else {
                    out += SCRAMBLE_CHARS[(Math.random() * SCRAMBLE_CHARS.length) | 0];
                }
            }
            el.textContent = out;
            if (p < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    }

    // === Bottle Rendering ===
    function createBottleEl(dream, index) {
        const hue = hueFromDream(dream);
        const el = document.createElement('div');
        el.className = 'bottle';
        el.style.setProperty('--h', hue);
        el.style.animationDelay = (index * 0.07) + 's';
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-label', '梦境：' + (dream.title || dream.text.slice(0, 12)));

        const displayName = dream.title || dream.text.slice(0, 14);

        const bubbleCount = 3 + (hashString(dream.text) % 4);
        let bubblesHtml = '';
        for (let i = 0; i < bubbleCount; i++) {
            const size = 3 + Math.random() * 5;
            bubblesHtml += `<span class="bubble" style="
                width:${size}px;height:${size}px;
                left:${15 + Math.random() * 60}%;bottom:${8 + Math.random() * 30}px;
                animation-duration:${2.4 + Math.random() * 2.6}s;
                animation-delay:${Math.random() * 3}s;"></span>`;
        }

        el.innerHTML = `
            <div class="bottle-inner">
                <div class="bottle-cork"></div>
                <div class="bottle-neck"></div>
                <div class="bottle-body">
                    <div class="bottle-liquid">${bubblesHtml}</div>
                    <div class="bottle-label">
                        <span class="bottle-label-moon">${moonFromDream(dream)}</span>
                        <span class="bottle-label-name">${displayName}</span>
                    </div>
                </div>
                <div class="bottle-halo"></div>
            </div>
            <div class="bottle-title">${displayName}</div>
        `;

        return el;
    }

    function cacheRects() {
        for (const b of bottles) {
            b.rect = b.el.getBoundingClientRect();
        }
    }

    function renderShelf() {
        bottleRow.innerHTML = '';
        bottles = [];
        dreams.forEach((dream, i) => {
            const el = createBottleEl(dream, i);
            bottleRow.appendChild(el);
            const b = {
                el,
                dream,
                rx: 0, ry: 0, vrx: 0, vry: 0,
                lift: 0, vlift: 0,
                hover: false,
                rect: null
            };
            bottles.push(b);

            el.addEventListener('mouseenter', () => {
                b.hover = true;
                hudText.textContent = '点击开瓶 · 阅读这个梦';
                scrambleReveal(el.querySelector('.bottle-title'), dream.title || dream.text.slice(0, 24), 700);
            });
            el.addEventListener('mouseleave', () => {
                b.hover = false;
                hudText.textContent = '写下一个梦，让它入瓶';
            });
            el.addEventListener('click', () => uncork(dream.id));
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    uncork(dream.id);
                }
            });
        });
        composerCount.textContent = `架上 ${dreams.length} 瓶梦`;
        emptyHint.classList.toggle('visible', dreams.length === 0);
        cacheRects();
        setTimeout(cacheRects, 1000); // 入场动画结束后校准
    }

    // === 装瓶 ===
    function bottleDream() {
        const text = dreamInput.value.trim();
        if (!text) {
            showToast('✧ 先写下梦的内容再装瓶');
            dreamInput.focus();
            return;
        }
        const title = dreamTitleInput.value.trim() || null;
        const dream = {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            text,
            title,
            createdAt: Date.now()
        };
        dreams.push(dream);
        saveDreams();
        renderShelf();
        dreamInput.value = '';
        dreamTitleInput.value = '';
        dreamInput.focus();

        const bottle = bottles[bottles.length - 1];
        if (bottle) {
            const r = bottle.el.getBoundingClientRect();
            particleField.burst(r.left + r.width / 2, r.top + r.height / 2, hueFromDream(dream), 46);
        }
        showToast('✧ 梦已封瓶，安放于梦架');
    }

    // === 开瓶 & 详情面板 ===
    function uncork(id) {
        const dream = dreams.find((d) => d.id === id);
        if (!dream) return;
        openDreamId = id;

        const bottle = bottles.find((b) => b.dream.id === id);
        if (bottle) {
            bottle.el.classList.add('uncorked');
            const r = bottle.el.getBoundingClientRect();
            particleField.burst(r.left + r.width / 2, r.top + r.height * 0.3, hueFromDream(dream), 80);
        }

        dreamMoon.textContent = moonFromDream(dream);
        dreamDate.textContent = new Date(dream.createdAt).toLocaleString('zh-CN', {
            year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
        }) + ' · HUE ' + hueFromDream(dream) + '°';
        dreamBody.textContent = dream.text;
        overlay.classList.add('open');
        overlay.setAttribute('aria-hidden', 'false');
        scrambleReveal(dreamTitle, '✦ ' + (dream.title || '未命名之梦'), 800);
    }

    function closeOverlay() {
        overlay.classList.remove('open');
        overlay.setAttribute('aria-hidden', 'true');
        bottles.forEach((b) => b.el.classList.remove('uncorked'));
        openDreamId = null;
    }

    function releaseDream() {
        const dream = dreams.find((d) => d.id === openDreamId);
        if (!dream) return;
        const bottle = bottles.find((b) => b.dream.id === openDreamId);
        if (bottle) {
            const r = bottle.el.getBoundingClientRect();
            particleField.burst(r.left + r.width / 2, r.top + r.height / 2, hueFromDream(dream), 120);
            bottle.el.classList.add('dissolving');
        }
        dreams = dreams.filter((d) => d.id !== openDreamId);
        saveDreams();
        closeOverlay();
        setTimeout(renderShelf, 720);
        showToast('✧ 梦已归还虚空');
    }

    // === Spring Physics Loop (光标邻近倾斜悬浮) ===
    const K = 0.09;   // 刚度
    const D = 0.82;   // 阻尼

    function physicsLoop() {
        for (const b of bottles) {
            if (!b.rect) continue;
            const cx = b.rect.left + b.rect.width / 2;
            const cy = b.rect.top + b.rect.height / 2;
            const dx = cursor.x - cx;
            const dy = cursor.y - cy;
            const dist = Math.hypot(dx, dy);

            let tRy = 0, tRx = 0, tLift = 0;
            if (dist < PROXIMITY) {
                const infl = 1 - dist / PROXIMITY;
                tRy = clamp(dx / 26, -14, 14) * infl;
                tRx = clamp(-dy / 30, -10, 10) * infl;
                tLift = 14 * infl * infl;
            }
            if (b.hover) tLift = Math.max(tLift, 22);

            b.vry += (tRy - b.ry) * K;
            b.vry *= D;
            b.ry += b.vry;
            b.vrx += (tRx - b.rx) * K;
            b.vrx *= D;
            b.rx += b.vrx;
            b.vlift += (tLift - b.lift) * K;
            b.vlift *= D;
            b.lift += b.vlift;

            if (Math.abs(b.ry) + Math.abs(b.rx) + Math.abs(b.lift) > 0.05) {
                b.el.style.transform =
                    `translateY(${-b.lift.toFixed(2)}px) ` +
                    `rotateX(${b.rx.toFixed(2)}deg) rotateY(${b.ry.toFixed(2)}deg)`;
            }
        }
        requestAnimationFrame(physicsLoop);
    }

    // === Particle Field (粒子流场) ===
    const particleField = (function () {
        let W, H, DPR;
        let motes = [];
        let emitters = []; // { x, y, hue }
        const shocks = []; // { x, y, r, life }
        const sparks = [];

        function resize() {
            DPR = Math.min(window.devicePixelRatio || 1, 2);
            W = window.innerWidth;
            H = window.innerHeight;
            canvas.width = W * DPR;
            canvas.height = H * DPR;
            canvas.style.width = W + 'px';
            canvas.style.height = H + 'px';
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        }

        function spawnMote() {
            return {
                x: Math.random() * W,
                y: Math.random() * H,
                vx: 0, vy: 0,
                size: 0.6 + Math.random() * 1.6,
                phase: Math.random() * Math.PI * 2,
                speed: 0.15 + Math.random() * 0.35
            };
        }

        function noiseAngle(x, y, t) {
            return Math.sin(x * 0.0018 + t * 0.35) * 1.4
                 + Math.cos(y * 0.0022 - t * 0.22) * 1.2
                 + Math.sin((x + y) * 0.001 + t * 0.15) * 0.8;
        }

        function tick(t) {
            ctx.clearRect(0, 0, W, H);
            const [ar, ag, ab] = getPaletteRGB();
            const time = t * 0.001;

            // 环境流场粒子
            for (const m of motes) {
                const a = noiseAngle(m.x, m.y, time);
                m.vx += Math.cos(a) * 0.012 * m.speed;
                m.vy += Math.sin(a) * 0.012 * m.speed - 0.004;

                // 光标力场
                if (cursor.active) {
                    const dx = m.x - cursor.x;
                    const dy = m.y - cursor.y;
                    const d = Math.hypot(dx, dy);
                    if (d < 150 && d > 0.5) {
                        const f = (1 - d / 150) * 0.28;
                        m.vx += (dx / d) * f;
                        m.vy += (dy / d) * f;
                    }
                }

                // 冲击波
                for (const s of shocks) {
                    const dx = m.x - s.x;
                    const dy = m.y - s.y;
                    const d = Math.hypot(dx, dy);
                    if (Math.abs(d - s.r) < 36 && d > 0.5) {
                        const f = (1 - s.life) * 0.5;
                        m.vx += (dx / d) * f;
                        m.vy += (dy / d) * f;
                    }
                }

                m.vx *= 0.94;
                m.vy *= 0.94;
                m.x += m.vx;
                m.y += m.vy;

                if (m.x < -20) m.x = W + 20;
                if (m.x > W + 20) m.x = -20;
                if (m.y < -20) m.y = H + 20;
                if (m.y > H + 20) m.y = -20;

                const tw = 0.5 + 0.5 * Math.sin(time * 2 + m.phase);
                ctx.beginPath();
                ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${ar},${ag},${ab},${0.12 + tw * 0.22})`;
                ctx.fill();
            }

            // 瓶口梦粒发射器
            for (const e of emitters) {
                if (Math.random() < 0.5) {
                    sparks.push({
                        x: e.x + (Math.random() - 0.5) * 14,
                        y: e.y,
                        vx: (Math.random() - 0.5) * 0.4,
                        vy: -(0.35 + Math.random() * 0.6),
                        life: 1,
                        decay: 0.006 + Math.random() * 0.008,
                        size: 1 + Math.random() * 2.2,
                        hue: e.hue
                    });
                }
            }

            // Burst 火花
            for (let i = sparks.length - 1; i >= 0; i--) {
                const s = sparks[i];
                s.x += s.vx;
                s.y += s.vy;
                s.vy -= 0.005;
                s.vx *= 0.985;
                s.vy *= 0.985;
                s.life -= s.decay;
                if (s.life <= 0) {
                    sparks.splice(i, 1);
                    continue;
                }
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
                ctx.fillStyle = `hsla(${s.hue}, 90%, 72%, ${s.life * 0.85})`;
                ctx.fill();
            }

            // 冲击波环
            for (let i = shocks.length - 1; i >= 0; i--) {
                const s = shocks[i];
                s.r += 7;
                s.life -= 0.02;
                if (s.life <= 0) {
                    shocks.splice(i, 1);
                    continue;
                }
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(${ar},${ag},${ab},${s.life * 0.35})`;
                ctx.lineWidth = 2 * s.life;
                ctx.stroke();
            }

            requestAnimationFrame(tick);
        }

        function refreshEmitters() {
            emitters = [];
            for (const b of bottles) {
                if (!b.rect) continue;
                emitters.push({
                    x: b.rect.left + b.rect.width / 2,
                    y: b.rect.top + 14,
                    hue: hueFromDream(b.dream)
                });
            }
        }

        function start() {
            resize();
            motes = Array.from({ length: 90 }, spawnMote);
            window.addEventListener('resize', resize);
            setInterval(refreshEmitters, 700);
            requestAnimationFrame(tick);
        }

        return {
            start,
            burst(x, y, hue, count) {
                for (let i = 0; i < count; i++) {
                    const a = Math.random() * Math.PI * 2;
                    const v = 1 + Math.random() * 3.4;
                    sparks.push({
                        x, y,
                        vx: Math.cos(a) * v,
                        vy: Math.sin(a) * v - 0.6,
                        life: 1,
                        decay: 0.008 + Math.random() * 0.012,
                        size: 1.2 + Math.random() * 2.6,
                        hue
                    });
                }
            },
            shock(x, y) {
                shocks.push({ x, y, r: 6, life: 1 });
            }
        };
    })();

    // === Palette Switching ===
    function initPalettes() {
        const saved = localStorage.getItem('dream-shelf:palette');
        if (saved) {
            document.body.dataset.palette = saved;
            document.querySelectorAll('.palette-dot').forEach((d) => {
                d.classList.toggle('active', d.dataset.palette === saved);
            });
        }
        document.querySelectorAll('.palette-dot').forEach((dot) => {
            dot.addEventListener('click', () => {
                document.body.dataset.palette = dot.dataset.palette;
                localStorage.setItem('dream-shelf:palette', dot.dataset.palette);
                document.querySelectorAll('.palette-dot').forEach((d) => {
                    d.classList.toggle('active', d === dot);
                });
                showToast('✧ 氛围已切换 · ' + dot.dataset.palette);
            });
        });
    }

    // === Events ===
    function initEvents() {
        bottleBtn.addEventListener('click', bottleDream);
        dreamInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') bottleDream();
        });
        dreamTitleInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') bottleDream();
        });

        dreamClose.addEventListener('click', closeOverlay);
        dreamReseal.addEventListener('click', closeOverlay);
        dreamRelease.addEventListener('click', releaseDream);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeOverlay();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && overlay.classList.contains('open')) closeOverlay();
        });

        window.addEventListener('pointermove', (e) => {
            cursor.x = e.clientX;
            cursor.y = e.clientY;
            cursor.active = true;
        });
        window.addEventListener('pointerleave', () => {
            cursor.active = false;
            cursor.x = -9999;
            cursor.y = -9999;
        });
        window.addEventListener('pointerdown', (e) => {
            if (e.target.closest('.bottle, .topbar, .composer, .dream-overlay, .back-link, button, input')) return;
            particleField.shock(e.clientX, e.clientY);
        });

        let rectCacheTimer = null;
        window.addEventListener('resize', () => {
            clearTimeout(rectCacheTimer);
            rectCacheTimer = setTimeout(cacheRects, 180);
        });
        window.addEventListener('scroll', cacheRects, { passive: true });
    }

    // === Init ===
    function init() {
        loadDreams();
        initPalettes();
        renderShelf();
        initEvents();
        particleField.start();
        requestAnimationFrame(physicsLoop);

        if (dreams.length === 0) {
            setTimeout(() => showToast('☾ 欢迎来到梦境之架'), 900);
        }
    }

    init();
})();

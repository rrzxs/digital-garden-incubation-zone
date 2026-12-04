/* ==========================================================================
   Prose Storyboard Kit · 文学分镜工作台
   将散文拆解为分镜画格：自动运镜分配 + 种子驱动手绘线稿 + 播放推演
   ========================================================================== */

(function () {
    'use strict';

    // === DOM Elements ===
    const root = document.documentElement;
    const themeSwitcher = document.getElementById('theme-switcher');
    const particleCanvas = document.getElementById('particle-field');
    const proseInput = document.getElementById('prose-input');
    const charCount = document.getElementById('char-count');
    const sentenceCount = document.getElementById('sentence-count');
    const btnCut = document.getElementById('btn-cut');
    const btnSample = document.getElementById('btn-sample');
    const btnClear = document.getElementById('btn-clear');
    const btnPlay = document.getElementById('btn-play');
    const btnCopy = document.getElementById('btn-copy');
    const btnReshuffle = document.getElementById('btn-reshuffle');
    const previewPanel = document.getElementById('preview');
    const emptyHint = document.getElementById('empty-hint');
    const shotList = document.getElementById('shot-list');
    const viewerCanvas = document.getElementById('viewer-canvas');
    const viewerCtx = viewerCanvas.getContext('2d');
    const hudFrame = document.getElementById('hud-frame');
    const hudMove = document.getElementById('hud-move');
    const viewerCaption = document.getElementById('viewer-caption');
    const toast = document.getElementById('toast');

    // === 运镜库 ===
    const CAMERA_MOVES = [
        { code: 'EST.',  label: '定场',      hint: ['远', '天际', '城市', '大地', 'world', 'horizon', '山'] },
        { code: 'PUSH',  label: '推近',      hint: ['看', '望', '凝视', '眼', '靠近', 'look', 'gaze', 'see'] },
        { code: 'PULL',  label: '拉出',      hint: ['离开', '远去', '消逝', '背影', 'leave', 'fade', 'gone'] },
        { code: 'PAN-L', label: '左摇',      hint: ['风', '吹', '飘', '左', 'wind', 'drift'] },
        { code: 'PAN-R', label: '右摇',      hint: ['走', '行', '路', '旅程', 'right', 'walk', 'road'] },
        { code: 'TILT',  label: '上摇',      hint: ['天', '星', '月', '云', 'sky', 'star', 'moon', 'cloud'] },
        { code: 'TRACK', label: '跟随',      hint: ['她', '他', '它们', '跟随', '跑', 'she', 'he', 'run', 'follow'] },
        { code: 'ORBIT', label: '环绕',      hint: ['转', '绕', '舞', '漩', 'spin', 'around', 'dance'] },
        { code: 'CU',    label: '特写',      hint: ['手', '脸', '泪', '指尖', '唇', 'hand', 'face', 'tear'] },
        { code: 'HOLD',  label: '持镜静观',  hint: ['静', '停', '沉默', '等待', 'still', 'wait', 'silent'] }
    ];

    const SAMPLE_PROSE = '黄昏降临时，风穿过麦田，掀起一层层金色的浪。远处的灯塔亮起了第一束光。她沿着海岸线走得很慢，好像在等待什么。潮水一次次涌上来，又退回黑暗里。月光落在她的指尖，像一句没说完的话。天快亮了，星星一颗一颗熄灭。';

    // === 全局状态 ===
    const state = {
        shots: [],
        activeIndex: -1,
        playing: false,
        playTimer: null,
        typeTimer: null,
        shuffleSeed: 1
    };

    // =========================================================================
    // 工具函数 · 哈希 / 种子随机
    // =========================================================================
    function hashString(str) {
        let h = 2166136261;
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

    function themeColors() {
        const cs = getComputedStyle(root);
        return {
            accent: cs.getPropertyValue('--accent').trim(),
            c2: cs.getPropertyValue('--c2').trim(),
            ink: cs.getPropertyValue('--ink').trim()
        };
    }

    // =========================================================================
    // 剧本解析 · 句子切分
    // =========================================================================
    function splitSentences(text) {
        return text
            .replace(/\s+/g, ' ')
            .split(/(?<=[。！？；.!?;])\s*|(?<=…)\s*/)
            .map((s) => s.trim())
            .filter((s) => s.length > 1);
    }

    function pickMove(sentence, index) {
        // 关键词优先，否则以种子伪随机分配
        for (let i = 0; i < CAMERA_MOVES.length; i++) {
            const move = CAMERA_MOVES[(i + index) % CAMERA_MOVES.length];
            if (move.hint.some((kw) => sentence.toLowerCase().includes(kw))) {
                return move;
            }
        }
        const rng = mulberry32(hashString(sentence) + state.shuffleSeed * 7919);
        return CAMERA_MOVES[Math.floor(rng() * CAMERA_MOVES.length)];
    }

    function buildShots(text) {
        const sentences = splitSentences(text);
        return sentences.map((sentence, i) => {
            const move = pickMove(sentence, i);
            const duration = Math.min(6, Math.max(2.2, 1.6 + sentence.length * 0.08));
            return {
                text: sentence,
                move,
                duration,
                seed: hashString(sentence)
            };
        });
    }

    // =========================================================================
    // 场景线稿 · 种子驱动的手绘风 Sketch
    // =========================================================================
    function buildScene(seed) {
        const rng = mulberry32(seed);
        const terrains = ['mountains', 'waves', 'city', 'trees', 'dunes'];
        return {
            terrain: terrains[Math.floor(rng() * terrains.length)],
            horizon: 0.58 + rng() * 0.14,
            celestial: {
                x: 0.15 + rng() * 0.7,
                y: 0.12 + rng() * 0.25,
                r: 0.05 + rng() * 0.05,
                ring: rng() > 0.5
            },
            birds: rng() > 0.4,
            grass: rng() > 0.35,
            jitter: rng
        };
    }

    function jitteredLine(ctx, x1, y1, x2, y2, rng) {
        const segs = 4;
        ctx.moveTo(x1 + (rng() - 0.5) * 2, y1 + (rng() - 0.5) * 2);
        for (let s = 1; s <= segs; s++) {
            const t = s / segs;
            const nx = x1 + (x2 - x1) * t + (rng() - 0.5) * 2.4;
            const ny = y1 + (y2 - y1) * t + (rng() - 0.5) * 2.4;
            ctx.lineTo(nx, ny);
        }
    }

    function renderSketch(ctx, w, h, scene, progress, moveCode, colors) {
        // 运镜变换：progress ∈ [0,1] 映射为相机参数
        let scale = 1, tx = 0, ty = 0, rot = 0;
        const e = progress; // 播放期线性推进，外部以 ease 曲线驱动
        switch (moveCode) {
            case 'PUSH':  scale = 1 + e * 0.35; break;
            case 'PULL':  scale = 1.35 - e * 0.35; break;
            case 'PAN-L': scale = 1.18; tx = e * 0.16 * w; break;
            case 'PAN-R': scale = 1.18; tx = -e * 0.16 * w; break;
            case 'TILT':  scale = 1.18; ty = e * 0.12 * h; break;
            case 'TRACK': scale = 1.25; tx = Math.sin(e * Math.PI * 1.2) * 0.08 * w; break;
            case 'ORBIT': scale = 1.15; rot = Math.sin(e * Math.PI) * 0.06; tx = Math.sin(e * Math.PI * 2) * 0.04 * w; break;
            case 'CU':    scale = 1.5 + e * 0.3; ty = -0.06 * h; break;
            case 'HOLD':  scale = 1.04 + Math.sin(e * Math.PI) * 0.02; break;
            default:      scale = 1.02 + e * 0.05; // EST.
        }

        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(w / 2 + tx, h / 2 + ty);
        ctx.rotate(rot);
        ctx.scale(scale, scale);
        ctx.translate(-w / 2, -h / 2);

        const rng = mulberry32(scene.seed || 1);
        const hy = h * scene.horizon;
        ctx.strokeStyle = colors.ink;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = Math.max(1, w / 340);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // 天体
        ctx.save();
        ctx.strokeStyle = colors.accent;
        ctx.globalAlpha = 0.9;
        const cx = w * scene.celestial.x;
        const cy = h * scene.celestial.y;
        const cr = Math.min(w, h) * scene.celestial.r;
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.stroke();
        if (scene.ring) {
            ctx.globalAlpha = 0.4;
            ctx.beginPath(); ctx.arc(cx, cy, cr * 1.7, 0, Math.PI * 2); ctx.stroke();
        }
        // 天体光芒
        ctx.globalAlpha = 0.5;
        for (let i = 0; i < 6; i++) {
            const a = rng() * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * cr * 1.9, cy + Math.sin(a) * cr * 1.9);
            ctx.lineTo(cx + Math.cos(a) * cr * 2.5, cy + Math.sin(a) * cr * 2.5);
            ctx.stroke();
        }
        ctx.restore();

        // 地平线
        ctx.beginPath();
        jitteredLine(ctx, w * -0.05, hy, w * 1.05, hy, rng);
        ctx.stroke();

        // 地形
        ctx.save();
        ctx.strokeStyle = colors.ink;
        switch (scene.terrain) {
            case 'mountains': {
                const peaks = 2 + Math.floor(rng() * 2);
                for (let p = 0; p < peaks; p++) {
                    const px = w * (0.15 + rng() * 0.7);
                    const pw = w * (0.14 + rng() * 0.16);
                    const ph = h * (0.14 + rng() * 0.2);
                    ctx.beginPath();
                    ctx.moveTo(px - pw / 2, hy);
                    ctx.lineTo(px + (rng() - 0.5) * 8, hy - ph);
                    ctx.lineTo(px + pw / 2, hy);
                    ctx.stroke();
                }
                break;
            }
            case 'waves': {
                for (let l = 0; l < 4; l++) {
                    const wy = hy + (l + 1) * (h - hy) * 0.16;
                    ctx.globalAlpha = 0.7 - l * 0.12;
                    ctx.beginPath();
                    for (let x = 0; x <= w; x += w / 26) {
                        const y = wy + Math.sin((x / w) * Math.PI * (3 + l) + l * 1.7) * (h * 0.018);
                        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                }
                break;
            }
            case 'city': {
                const buildings = 6 + Math.floor(rng() * 4);
                let bx = w * 0.05;
                while (bx < w * 0.95) {
                    const bw = w * (0.05 + rng() * 0.08);
                    const bh = h * (0.08 + rng() * 0.24);
                    ctx.strokeRect(bx, hy - bh, bw, bh);
                    // 窗格
                    ctx.globalAlpha = 0.4;
                    const cols = Math.max(1, Math.floor(bw / 12));
                    const rows = Math.max(1, Math.floor(bh / 14));
                    for (let c = 0; c < cols; c++) {
                        for (let r2 = 0; r2 < rows; r2++) {
                            if (rng() > 0.55) {
                                ctx.strokeRect(bx + 4 + c * 12, hy - bh + 5 + r2 * 14, 4, 5);
                            }
                        }
                    }
                    ctx.globalAlpha = 0.85;
                    bx += bw + w * 0.015;
                }
                break;
            }
            case 'trees': {
                const trees = 3 + Math.floor(rng() * 3);
                for (let t = 0; t < trees; t++) {
                    const tx2 = w * (0.1 + rng() * 0.8);
                    const th = h * (0.12 + rng() * 0.16);
                    ctx.beginPath();
                    jitteredLine(ctx, tx2, hy, tx2 + (rng() - 0.5) * 6, hy - th, rng);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(tx2, hy - th - h * 0.03, h * (0.025 + rng() * 0.02), 0, Math.PI * 2);
                    ctx.stroke();
                }
                break;
            }
            case 'dunes': {
                for (let d = 0; d < 3; d++) {
                    const dy = hy + d * (h - hy) * 0.2;
                    ctx.globalAlpha = 0.7 - d * 0.15;
                    ctx.beginPath();
                    ctx.arc(w * (0.2 + rng() * 0.6), dy + h * 0.3, h * (0.28 + rng() * 0.14), Math.PI * 1.15, Math.PI * 1.85);
                    ctx.stroke();
                }
                break;
            }
        }
        ctx.restore();

        // 飞鸟
        if (scene.birds) {
            ctx.save();
            ctx.strokeStyle = colors.ink;
            ctx.globalAlpha = 0.6;
            const flocks = 2 + Math.floor(rng() * 3);
            for (let b = 0; b < flocks; b++) {
                const bx2 = w * (0.2 + rng() * 0.6);
                const by2 = h * (0.12 + rng() * 0.25);
                const s = 4 + rng() * 4;
                ctx.beginPath();
                ctx.arc(bx2 - s, by2, s, Math.PI * 1.1, Math.PI * 1.9);
                ctx.arc(bx2 + s, by2, s, Math.PI * 1.1, Math.PI * 1.9);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 前景草叶
        if (scene.grass) {
            ctx.save();
            ctx.strokeStyle = colors.c2;
            ctx.globalAlpha = 0.5;
            const blades = 10 + Math.floor(rng() * 8);
            for (let g = 0; g < blades; g++) {
                const gx = w * rng();
                const gh = h * (0.03 + rng() * 0.06);
                const lean = (rng() - 0.5) * gh * 0.8;
                ctx.beginPath();
                ctx.moveTo(gx, h);
                ctx.quadraticCurveTo(gx + lean * 0.4, h - gh * 0.6, gx + lean, h - gh);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 分镜取景框角标
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = colors.accent;
        const m = Math.min(w, h) * 0.06;
        const corners = [
            [m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]
        ];
        corners.forEach(([px, py, dx, dy]) => {
            ctx.beginPath();
            ctx.moveTo(px + dx * m * 0.5, py);
            ctx.lineTo(px, py);
            ctx.lineTo(px, py + dy * m * 0.5);
            ctx.stroke();
        });

        ctx.restore();
        ctx.globalAlpha = 1;
    }

    // =========================================================================
    // 镜头卡片渲染
    // =========================================================================
    function renderShotList() {
        shotList.innerHTML = '';
        state.shots.forEach((shot, i) => {
            const card = document.createElement('div');
            card.className = 'shot-card' + (i === state.activeIndex ? ' active' : '');
            card.style.setProperty('--i', i);

            const thumb = document.createElement('div');
            thumb.className = 'shot-thumb';
            const cv = document.createElement('canvas');
            cv.width = 172; cv.height = 108;
            thumb.appendChild(cv);
            const no = document.createElement('span');
            no.className = 'thumb-no';
            no.textContent = String(i + 1).padStart(2, '0');
            thumb.appendChild(no);

            const meta = document.createElement('div');
            meta.className = 'shot-meta';
            const moveRow = document.createElement('div');
            moveRow.className = 'shot-move-row';
            moveRow.innerHTML = `<span>${shot.move.code}</span><span style="opacity:.75">${shot.move.label}</span><span class="shot-dur">${shot.duration.toFixed(1)}s</span>`;
            const text = document.createElement('div');
            text.className = 'shot-text';
            text.textContent = shot.text;
            meta.appendChild(moveRow);
            meta.appendChild(text);

            card.appendChild(thumb);
            card.appendChild(meta);
            card.addEventListener('click', () => {
                stopPlayback();
                activateShot(i);
            });
            shotList.appendChild(card);

            // 静态缩略图（以 40% 进度的相机位置）
            const scene = buildScene(shot.seed);
            renderSketch(cv.getContext('2d'), 172, 108, { ...scene, seed: shot.seed }, 0.4, shot.move.code, themeColors());
        });
    }

    // =========================================================================
    // 预览舞台 · 激活 / 打字机
    // =========================================================================
    function activateShot(i, animateCaption) {
        if (i < 0 || i >= state.shots.length) return;
        state.activeIndex = i;
        const shot = state.shots[i];
        const scene = buildScene(shot.seed);

        hudFrame.textContent = 'FRAME ' + String(i + 1).padStart(3, '0');
        hudMove.textContent = shot.move.code + ' · ' + shot.move.label;

        document.querySelectorAll('.shot-card').forEach((el, idx) => {
            el.classList.toggle('active', idx === i);
        });
        const activeCard = shotList.children[i];
        if (activeCard) activeCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

        // RAF 驱动的运镜动画（短促入场推演）
        const t0 = performance.now();
        const animSpan = 1100;
        const colors = themeColors();
        function frame(now) {
            const p = Math.min(1, (now - t0) / animSpan);
            const eased = 1 - Math.pow(1 - p, 3);
            renderSketch(viewerCtx, viewerCanvas.width, viewerCanvas.height, { ...scene, seed: shot.seed }, eased, shot.move.code, colors);
            if (p < 1 && state.activeIndex === i && !state.playing) {
                requestAnimationFrame(frame);
            } else if (state.playing && state.activeIndex === i) {
                renderSketch(viewerCtx, viewerCanvas.width, viewerCanvas.height, { ...scene, seed: shot.seed }, eased, shot.move.code, colors);
            }
        }
        requestAnimationFrame(frame);

        // 打字机字幕
        clearInterval(state.typeTimer);
        if (animateCaption) {
            viewerCaption.innerHTML = '';
            const caret = document.createElement('span');
            caret.className = 'caret';
            viewerCaption.appendChild(caret);
            let ci = 0;
            state.typeTimer = setInterval(() => {
                if (ci >= shot.text.length) {
                    clearInterval(state.typeTimer);
                    return;
                }
                caret.before(document.createTextNode(shot.text[ci]));
                ci++;
            }, 55);
        } else {
            viewerCaption.textContent = shot.text;
        }
    }

    // =========================================================================
    // 播放模式
    // =========================================================================
    function stopPlayback() {
        state.playing = false;
        clearTimeout(state.playTimer);
        clearInterval(state.typeTimer);
        btnPlay.textContent = '▶ 播放';
        document.querySelectorAll('.shot-card.playing').forEach((el) => el.classList.remove('playing'));
    }

    function playFrom(index) {
        state.playing = true;
        btnPlay.textContent = '⏸ 停止';
        const shot = state.shots[index];
        const card = shotList.children[index];
        if (card) card.classList.add('playing');
        activateShot(index, true);
        state.playTimer = setTimeout(() => {
            if (!state.playing) return;
            if (card) card.classList.remove('playing');
            if (index + 1 < state.shots.length) {
                playFrom(index + 1);
            } else {
                stopPlayback();
                showToast('分镜播放完毕 ✦');
            }
        }, shot.duration * 1000);
    }

    btnPlay.addEventListener('click', () => {
        if (state.playing) {
            stopPlayback();
            return;
        }
        if (state.shots.length === 0) return;
        playFrom(state.activeIndex >= 0 ? state.activeIndex : 0);
    });

    // =========================================================================
    // 主流程 · 剪成分镜
    // =========================================================================
    function cutStoryboard() {
        const text = proseInput.value.trim();
        if (!text) {
            showToast('先写下几句话吧 ✎');
            return;
        }
        state.shuffleSeed = 1;
        state.shots = buildShots(text);
        stopPlayback();
        previewPanel.hidden = false;
        emptyHint.hidden = true;
        renderShotList();
        activateShot(0, true);
        previewPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        showToast(`已生成 ${state.shots.length} 个分镜 ✦`);
    }

    btnCut.addEventListener('click', cutStoryboard);

    btnReshuffle.addEventListener('click', () => {
        if (!state.shots.length) return;
        state.shuffleSeed++;
        state.shots = state.shots.map((shot, i) => ({
            ...shot,
            move: pickMove(shot.text, i + state.shuffleSeed * 13)
        }));
        stopPlayback();
        renderShotList();
        activateShot(state.activeIndex >= 0 ? state.activeIndex : 0, false);
        showToast('运镜已重新分配 ⟳');
    });

    btnCopy.addEventListener('click', () => {
        if (!state.shots.length) return;
        const lines = state.shots.map((s, i) =>
            `FRAME ${String(i + 1).padStart(3, '0')} | ${s.move.code} ${s.move.label} | ${s.duration.toFixed(1)}s\n${s.text}`
        );
        const text = `PROSE STORYBOARD · ${state.shots.length} shots\n${'—'.repeat(32)}\n${lines.join('\n\n')}`;
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
            .then(() => showToast('镜头表已复制到剪贴板 ✓'))
            .catch(() => showToast('复制失败，请手动选取'));
    });

    btnSample.addEventListener('click', () => {
        proseInput.value = SAMPLE_PROSE;
        updateCount();
    });

    btnClear.addEventListener('click', () => {
        proseInput.value = '';
        updateCount();
        stopPlayback();
        state.shots = [];
        state.activeIndex = -1;
        previewPanel.hidden = true;
        emptyHint.hidden = false;
        proseInput.focus();
    });

    function updateCount() {
        const text = proseInput.value.trim();
        charCount.textContent = text.length;
        sentenceCount.textContent = text ? splitSentences(text).length : 0;
    }

    proseInput.addEventListener('input', updateCount);

    // =========================================================================
    // Toast
    // =========================================================================
    let toastTimer = null;
    function showToast(msg) {
        toast.textContent = msg;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
    }

    // =========================================================================
    // 主题切换
    // =========================================================================
    themeSwitcher.addEventListener('click', (e) => {
        const btn = e.target.closest('.theme-btn');
        if (!btn) return;
        const theme = btn.dataset.theme;
        root.dataset.theme = theme;
        document.querySelectorAll('.theme-btn').forEach((b) => b.classList.toggle('active', b === btn));
        // 主题变化后重绘所有缩略图与当前画格
        renderShotList();
        if (state.activeIndex >= 0) {
            const keep = state.activeIndex;
            state.activeIndex = -1;
            activateShot(keep, false);
        }
    });

    // =========================================================================
    // 背景粒子流场
    // =========================================================================
    const particles = [];
    function initParticles() {
        particleCanvas.width = innerWidth;
        particleCanvas.height = innerHeight;
        particles.length = 0;
        const n = Math.min(90, Math.floor(innerWidth / 16));
        for (let i = 0; i < n; i++) {
            particles.push({
                x: Math.random() * innerWidth,
                y: Math.random() * innerHeight,
                vx: (Math.random() - 0.5) * 0.25,
                vy: (Math.random() - 0.5) * 0.25,
                r: 0.6 + Math.random() * 1.6,
                a: 0.12 + Math.random() * 0.3,
                ph: Math.random() * Math.PI * 2
            });
        }
    }

    function tickParticles(t) {
        const ctx = particleCanvas.getContext('2d');
        ctx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
        const colors = themeColors();
        for (const p of particles) {
            p.x += p.vx + Math.sin(t * 0.0004 + p.ph) * 0.12;
            p.y += p.vy + Math.cos(t * 0.0003 + p.ph) * 0.1;
            if (p.x < -10) p.x = particleCanvas.width + 10;
            if (p.x > particleCanvas.width + 10) p.x = -10;
            if (p.y < -10) p.y = particleCanvas.height + 10;
            if (p.y > particleCanvas.height + 10) p.y = -10;
            const tw = 0.5 + 0.5 * Math.sin(t * 0.001 + p.ph);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = colors.accent;
            ctx.globalAlpha = p.a * tw;
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        requestAnimationFrame(tickParticles);
    }

    window.addEventListener('resize', initParticles);

    // =========================================================================
    // 启动
    // =========================================================================
    initParticles();
    requestAnimationFrame(tickParticles);
    updateCount();
})();

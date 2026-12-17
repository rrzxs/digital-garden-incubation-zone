/**
 * Voice Inbox — 声音收件箱
 * 长按录制声音信件，信件以微晶玻璃胶囊形态落入收件箱。
 * 活体波形 · 弹簧入场 · 播放脉冲 · 涟漪冲击波 · 乱码揭示
 */

(function () {
    'use strict';

    // === 配置与状态 ===

    const MAX_RECORD_MS = 60000;
    const SCRAMBLE_GLYPHS = '▚▞█▓▒░◇◈◉◍01#%&@$*+=~';
    const PALETTES = ['aurora', 'ember', 'ocean', 'neon'];

    const state = {
        notes: [],
        filter: 'all',
        playingId: null,
        recording: false,
        pressStart: 0,
        noteSeq: 0,
        dirty: false
    };

    // === DOM 元素 ===

    const $ = (id) => document.getElementById(id);

    const stage = $('record-stage');
    const recordBtn = $('record-btn');
    const liveWaveCanvas = $('live-wave');
    const dockTimer = $('dock-timer');
    const dockHint = $('dock-hint');
    const inboxScroll = $('inbox-scroll');
    const emptyState = $('empty-state');
    const inboxStats = $('inbox-stats');
    const toastEl = $('toast');
    const cursorGlow = $('cursor-glow');
    const dustCanvas = $('dust-field');

    // === 工具函数 ===

    let toastTimer = null;

    function toast(message) {
        toastEl.textContent = message;
        toastEl.classList.add('visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2400);
    }

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function formatDuration(sec) {
        const s = Math.max(0, Math.round(sec));
        return Math.floor(s / 60) + ':' + pad2(s % 60);
    }

    function formatClock(sec) {
        const s = Math.max(0, sec);
        return pad2(Math.floor(s / 60)) + ':' + pad2(Math.floor(s % 60)) + '.' + Math.floor((s % 1) * 10);
    }

    function formatTimestamp(ts) {
        const d = new Date(ts);
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function cssVar(name) {
        return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }

    /** 乱码揭示：目标文字从噪声字符中逐步解密 */
    function scrambleReveal(el, target, duration) {
        const total = Math.max(14, duration / 30);
        let frame = 0;
        const tick = () => {
            frame += 1;
            const reveal = Math.floor((frame / total) * target.length);
            let out = '';
            for (let i = 0; i < target.length; i++) {
                if (i < reveal || target[i] === ' ') {
                    out += target[i];
                } else if (i < reveal + 4) {
                    out += SCRAMBLE_GLYPHS[(Math.random() * SCRAMBLE_GLYPHS.length) | 0];
                }
            }
            el.textContent = out;
            if (reveal < target.length) {
                requestAnimationFrame(tick);
            } else {
                el.textContent = target;
            }
        };
        requestAnimationFrame(tick);
    }

    /** 触发一次涟漪冲击波 */
    function spawnRipple(x, y, size) {
        const ripple = document.createElement('div');
        ripple.className = 'ripple';
        const s = size || 140;
        ripple.style.width = s + 'px';
        ripple.style.height = s + 'px';
        ripple.style.left = x + 'px';
        ripple.style.top = y + 'px';
        document.body.appendChild(ripple);
        setTimeout(() => ripple.remove(), 950);
    }

    // === 背景：尘埃粒子场 + 光标辉光 ===

    const dustCtx = dustCanvas.getContext('2d');
    let dustParticles = [];
    const pointer = { x: -999, y: -999, glowX: -999, glowY: -999 };

    function resizeDust() {
        dustCanvas.width = window.innerWidth;
        dustCanvas.height = window.innerHeight;
    }

    function initDust() {
        resizeDust();
        const count = Math.min(70, Math.floor(window.innerWidth / 18));
        dustParticles = [];
        for (let i = 0; i < count; i++) {
            dustParticles.push({
                x: Math.random() * window.innerWidth,
                y: Math.random() * window.innerHeight,
                r: 0.6 + Math.random() * 1.8,
                vy: -(0.08 + Math.random() * 0.3),
                sway: Math.random() * Math.PI * 2,
                swaySpeed: 0.002 + Math.random() * 0.006,
                swayAmp: 0.2 + Math.random() * 0.7,
                alpha: 0.15 + Math.random() * 0.4
            });
        }
    }

    function renderDust(t) {
        dustCtx.clearRect(0, 0, dustCanvas.width, dustCanvas.height);
        const color = cssVar('--palette-3') || '#f093fb';
        for (const p of dustParticles) {
            p.y += p.vy;
            p.sway += p.swaySpeed;
            const dx = Math.sin(p.sway) * p.swayAmp;
            if (p.y < -8) {
                p.y = dustCanvas.height + 8;
                p.x = Math.random() * dustCanvas.width;
            }
            const tw = 0.6 + 0.4 * Math.sin(t * 0.001 + p.sway * 3);
            dustCtx.globalAlpha = p.alpha * tw;
            dustCtx.fillStyle = color;
            dustCtx.beginPath();
            dustCtx.arc(p.x + dx, p.y, p.r, 0, Math.PI * 2);
            dustCtx.fill();
        }
        dustCtx.globalAlpha = 1;
    }

    window.addEventListener('pointermove', (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        cursorGlow.classList.add('visible');
    });

    document.addEventListener('pointerleave', () => cursorGlow.classList.remove('visible'));

    function renderCursorGlow() {
        pointer.glowX += (pointer.x - pointer.glowX) * 0.08;
        pointer.glowY += (pointer.y - pointer.glowY) * 0.08;
        cursorGlow.style.left = pointer.glowX + 'px';
        cursorGlow.style.top = pointer.glowY + 'px';
    }

    // === 配色切换 ===

    const paletteGroup = $('palette-group');

    paletteGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('.palette-btn');
        if (!btn) return;
        paletteGroup.querySelectorAll('.palette-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.documentElement.setAttribute('data-palette', btn.dataset.palette);
        state.notes.forEach((n) => { n.peaksDrawn = false; });
        state.notes.forEach((n) => drawCapsuleWave(n));
    });

    // === 演示信件合成（WAV 编码） ===

    function encodeWAV(samples, sampleRate) {
        const buffer = new ArrayBuffer(44 + samples.length * 2);
        const view = new DataView(buffer);
        const writeStr = (offset, str) => {
            for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
        };
        writeStr(0, 'RIFF');
        view.setUint32(4, 36 + samples.length * 2, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, 'data');
        view.setUint32(40, samples.length * 2, true);
        for (let i = 0; i < samples.length; i++) {
            const s = Math.max(-1, Math.min(1, samples[i]));
            view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        }
        return new Blob([view], { type: 'audio/wav' });
    }

    /** 合成一封「声音信件」：调频漂移的谐波 + 气息噪声 + 乐句包络 */
    function synthesizeVoiceSeed(seed) {
        const sampleRate = 22050;
        const duration = 2.6 + ((seed * 2.7) % 3.4);
        const length = Math.floor(duration * sampleRate);
        const samples = new Float32Array(length);
        const base = 130 + ((seed * 47) % 110);
        const phrase = 0.9 + ((seed * 0.37) % 0.8);

        for (let i = 0; i < length; i++) {
            const t = i / sampleRate;
            const drift = 1 + 0.12 * Math.sin(t * 1.7 + seed) + 0.05 * Math.sin(t * 4.3 + seed * 2);
            const f0 = base * drift;
            const vib = 1 + 0.008 * Math.sin(t * 14 + seed * 3);
            const phase = 2 * Math.PI * f0 * vib * t;
            let v = 0;
            v += Math.sin(phase) * 0.5;
            v += Math.sin(phase * 2) * 0.22 * (0.7 + 0.3 * Math.sin(t * 0.9));
            v += Math.sin(phase * 3) * 0.12 * (0.5 + 0.5 * Math.sin(t * 2.1 + seed));
            v += (Math.random() * 2 - 1) * 0.035;
            const p = t / phrase % 1;
            const env = Math.min(1, p * 8) * Math.min(1, (1 - p) * 6) * (0.55 + 0.45 * Math.sin(t * 0.6 + seed));
            samples[i] = v * env * 0.55;
        }
        return { blob: encodeWAV(samples, sampleRate), duration, samples };
    }

    const DEMO_TITLES = ['SIGNAL-α', 'SIGNAL-β', 'SIGNAL-γ', 'SIGNAL-δ', 'SIGNAL-ε'];

    function injectDemoNotes() {
        const base = state.noteSeq + Date.now() % 97;
        let injected = 0;
        for (let k = 0; k < 3; k++) {
            const seed = base + k * 13;
            const synth = synthesizeVoiceSeed(seed);
            const note = createNote(synth.blob, synth.duration, 'DEMO · ' + DEMO_TITLES[k % DEMO_TITLES.length]);
            if (note) injected++;
        }
        if (injected) {
            toast('已注入 ' + injected + ' 封演示信件');
            renderInbox(true);
        }
    }

    $('btn-inject').addEventListener('click', (e) => {
        spawnRipple(e.clientX, e.clientY, 160);
        injectDemoNotes();
    });

    // === 音频上下文与波形提取 ===

    let sharedCtx = null;

    function audioCtx() {
        if (!sharedCtx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            sharedCtx = new AC();
        }
        if (sharedCtx.state === 'suspended') sharedCtx.resume();
        return sharedCtx;
    }

    function extractPeaks(blob, samples) {
        const BARS = 56;
        const peaks = new Float32Array(BARS);
        if (samples) {
            const step = Math.floor(samples.length / BARS) || 1;
            for (let b = 0; b < BARS; b++) {
                let peak = 0;
                const start = b * step;
                for (let i = start; i < start + step && i < samples.length; i += 4) {
                    const v = Math.abs(samples[i]);
                    if (v > peak) peak = v;
                }
                peaks[b] = peak;
            }
            return Promise.resolve(peaks);
        }
        return blob.arrayBuffer().then((buf) =>
            audioCtx().decodeAudioData(buf.slice(0)).then((audioBuf) => {
                const ch = audioBuf.getChannelData(0);
                const step = Math.floor(ch.length / BARS) || 1;
                for (let b = 0; b < BARS; b++) {
                    let peak = 0;
                    const start = b * step;
                    for (let i = start; i < start + step && i < ch.length; i += 4) {
                        const v = Math.abs(ch[i]);
                        if (v > peak) peak = v;
                    }
                    peaks[b] = peak;
                }
                return peaks;
            })
        );
    }

    // === 信件模型 ===

    function createNote(blob, duration, titleOverride) {
        if (!blob || blob.size === 0) return null;
        const id = 'note-' + Date.now() + '-' + (state.noteSeq++);
        const note = {
            id,
            title: titleOverride || 'VOICE-' + pad2(state.noteSeq),
            url: URL.createObjectURL(blob),
            blob,
            duration: duration || 1,
            createdAt: Date.now(),
            starred: false,
            peaks: null,
            element: null,
            canvas: null,
            audio: null
        };
        state.notes.unshift(note);
        extractPeaks(blob, null).then((peaks) => {
            note.peaks = peaks;
            if (note.canvas) drawCapsuleWave(note, 0);
        }).catch(() => {
            note.peaks = new Float32Array(56).map(() => 0.2 + Math.random() * 0.5);
        });
        return note;
    }

    // === 收件箱渲染 ===

    function sortedNotes() {
        return state.notes
            .filter((n) => (state.filter === 'all') || n.starred)
            .sort((a, b) => (b.starred - a.starred) || (b.createdAt - a.createdAt));
    }

    const CAP_SVG_PLAY = '<svg class="icon-play" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20"/></svg>';
    const CAP_SVG_PAUSE = '<svg class="icon-pause" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
    const CAP_SVG_STAR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
    const CAP_SVG_DEL = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';

    function buildCapsule(note) {
        const el = document.createElement('article');
        el.className = 'capsule';
        el.dataset.id = note.id;
        el.innerHTML =
            '<button class="cap-play" aria-label="播放">' + CAP_SVG_PLAY + CAP_SVG_PAUSE + '</button>' +
            '<div class="cap-body">' +
                '<div class="cap-title-row"><span class="cap-title"></span><span class="cap-time"></span></div>' +
                '<div class="cap-wave"><canvas></canvas></div>' +
                '<div class="cap-meta"><span class="cap-duration"></span><span class="cap-date"></span></div>' +
            '</div>' +
            '<div class="cap-actions">' +
                '<button class="cap-act act-star" aria-label="星标">' + CAP_SVG_STAR + '</button>' +
                '<button class="cap-act act-del" aria-label="删除">' + CAP_SVG_DEL + '</button>' +
            '</div>';

        el.querySelector('.cap-title').textContent = note.title;
        el.querySelector('.cap-time').textContent = formatTimestamp(note.createdAt);
        el.querySelector('.cap-duration').textContent = formatDuration(note.duration);
        el.querySelector('.cap-date').textContent = new Date(note.createdAt).toLocaleDateString('zh-CN');

        const starBtn = el.querySelector('.act-star');
        if (note.starred) starBtn.classList.add('starred');

        note.element = el;
        note.canvas = el.querySelector('canvas');

        // 微交互：悬停时标题重新乱码解密一次
        el.addEventListener('pointerenter', () => {
            if (!state.recording) scrambleReveal(el.querySelector('.cap-title'), note.title, 420);
        });

        el.querySelector('.cap-play').addEventListener('click', (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2, 120);
            togglePlayback(note);
        });

        starBtn.addEventListener('click', () => {
            note.starred = !note.starred;
            starBtn.classList.toggle('starred', note.starred);
            toast(note.starred ? '已星标 ' + note.title : '已取消星标');
            setTimeout(() => renderInbox(false), 260);
            updateStats();
        });

        el.querySelector('.act-del').addEventListener('click', () => {
            removeNote(note);
        });

        return el;
    }

    function drawCapsuleWave(note, progress) {
        if (!note.canvas) return;
        const canvas = note.canvas;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth || 260;
        const h = canvas.clientHeight || 34;
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
            canvas.width = w * dpr;
            canvas.height = h * dpr;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const peaks = note.peaks || note.fallbackPeaks;
        if (!peaks) {
            note.fallbackPeaks = note.fallbackPeaks || new Float32Array(56).map(() => 0.15 + Math.random() * 0.5);
            return drawCapsuleWave(note, progress);
        }

        const p = progress || 0;
        const played = cssVar('--palette-3') || '#f093fb';
        const idle = 'rgba(255,255,255,0.22)';
        const n = peaks.length;
        const gap = 2;
        const barW = Math.max(2, (w - gap * (n - 1)) / n);
        const mid = h / 2;

        for (let i = 0; i < n; i++) {
            const x = i * (barW + gap);
            const amp = Math.max(2, Math.pow(peaks[i], 0.8) * (h * 0.86));
            ctx.fillStyle = (i / n <= p) ? played : idle;
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(x, mid - amp / 2, barW, amp, barW / 2)
                          : ctx.rect(x, mid - amp / 2, barW, amp);
            ctx.fill();
        }
    }

    function renderInbox(animated) {
        const notes = sortedNotes();
        inboxScroll.querySelectorAll('.capsule').forEach((el) => el.remove());
        emptyState.style.display = notes.length ? 'none' : 'flex';

        notes.forEach((note, i) => {
            const el = buildCapsule(note);
            if (animated) {
                el.classList.add('stagger-enter');
                el.style.setProperty('--stagger', i);
            } else {
                el.style.animation = 'none';
            }
            inboxScroll.appendChild(el);
            if (animated) scrambleReveal(el.querySelector('.cap-title'), note.title, 520);
            requestAnimationFrame(() => drawCapsuleWave(note, state.playingId === note.id ? getProgress(note) : 0));
        });

        updateStats();
    }

    function updateStats() {
        const total = state.notes.reduce((acc, n) => acc + n.duration, 0);
        const starred = state.notes.filter((n) => n.starred).length;
        inboxStats.textContent = state.notes.length + ' 封 · ' + formatDuration(total) + (starred ? ' · ★ ' + starred : '');
    }

    function removeNote(note) {
        if (state.playingId === note.id) stopPlayback();
        const el = note.element;
        if (el) {
            const rect = el.getBoundingClientRect();
            spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2, 110);
            el.classList.add('removing');
            el.style.maxHeight = el.offsetHeight + 'px';
            requestAnimationFrame(() => { el.style.maxHeight = '0px'; });
            setTimeout(() => { el.remove(); }, 480);
        }
        state.notes = state.notes.filter((n) => n.id !== note.id);
        URL.revokeObjectURL(note.url);
        setTimeout(() => {
            if (!state.notes.length) emptyState.style.display = 'flex';
            updateStats();
        }, 480);
        toast('信件已消磁 · ' + note.title);
    }

    // === 播放引擎 ===

    function getNoteAudio(note) {
        if (!note.audio) {
            note.audio = new Audio(note.url);
            note.audio.addEventListener('ended', () => stopPlayback());
            note.audio.addEventListener('timeupdate', () => {
                if (state.playingId === note.id) drawCapsuleWave(note, getProgress(note));
            });
        }
        return note.audio;
    }

    function getProgress(note) {
        const a = note.audio;
        if (!a || !a.duration || !isFinite(a.duration)) return 0;
        return Math.min(1, a.currentTime / (a.duration || note.duration));
    }

    function togglePlayback(note) {
        if (state.playingId === note.id) {
            stopPlayback();
            return;
        }
        stopPlayback();
        const audio = getNoteAudio(note);
        audioCtx();
        audio.play().then(() => {
            state.playingId = note.id;
            note.element && note.element.classList.add('playing');
            document.querySelectorAll('.capsule').forEach((el) => {
                if (el.dataset.id !== note.id) el.classList.add('dimmed');
            });
            const tick = () => {
                if (state.playingId !== note.id) return;
                drawCapsuleWave(note, getProgress(note));
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        }).catch(() => toast('播放失败，信件似乎损坏了'));
    }

    function stopPlayback() {
        const note = state.notes.find((n) => n.id === state.playingId);
        if (note && note.audio) {
            note.audio.pause();
            note.audio.currentTime = 0;
        }
        if (note) drawCapsuleWave(note, 0);
        state.playingId = null;
        document.querySelectorAll('.capsule').forEach((el) => {
            el.classList.remove('playing', 'dimmed');
        });
    }

    // === 录制引擎（长按录制 · 松手发送） ===

    let mediaStream = null;
    let mediaRecorder = null;
    let recorderChunks = [];
    let recordStartTs = 0;
    let timerRAF = null;
    let analyser = null;
    let analyserBuf = null;
    let liveHistory = [];
    let liveRAF = null;

    function pickMime() {
        const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
        for (const m of candidates) {
            if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
        }
        return '';
    }

    async function startRecording() {
        if (state.recording) return;
        if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            toast('当前环境不支持录音，试试注入演示信件 ✈');
            return;
        }
        try {
            mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (err) {
            toast('麦克风被拒绝访问，试试注入演示信件 ✈');
            return;
        }

        const mime = pickMime();
        try {
            mediaRecorder = mime ? new MediaRecorder(mediaStream, { mimeType: mime })
                                 : new MediaRecorder(mediaStream);
        } catch (err) {
            mediaRecorder = new MediaRecorder(mediaStream);
        }

        recorderChunks = [];
        mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) recorderChunks.push(e.data);
        };
        mediaRecorder.onstop = finalizeRecording;

        // 实时电平分析
        const ctx = audioCtx();
        const src = ctx.createMediaStreamSource(mediaStream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyserBuf = new Uint8Array(analyser.fftSize);
        src.connect(analyser);

        state.recording = true;
        recordStartTs = performance.now();
        liveHistory = [];
        stage.classList.add('recording');
        recordBtn.classList.add('pressed');
        dockHint.textContent = '松手发送 · 再次长按可录下一封';

        mediaRecorder.start(120);
        runRecordTimer();
        runLiveWave();
    }

    function stopRecordingAndSend() {
        if (!state.recording) return;
        state.recording = false;
        stage.classList.remove('recording');
        recordBtn.classList.remove('pressed');
        dockHint.textContent = '长按麦克风 · 录制一封声音信件';
        cancelAnimationFrame(timerRAF);
        cancelAnimationFrame(liveRAF);
        try {
            mediaRecorder.stop();
        } catch (err) {
            releaseStream();
        }
    }

    function finalizeRecording() {
        const elapsed = (performance.now() - recordStartTs) / 1000;
        const blob = new Blob(recorderChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        releaseStream();
        resetLiveWave();

        if (!blob.size || elapsed < 0.4) {
            toast('太短啦 — 信件至少需要 0.4 秒声音');
            return;
        }

        const note = createNote(blob, Math.max(0.5, elapsed - 0.08), null);
        if (note) {
            // 发送微动效：按钮短暂切换为纸飞机
            recordBtn.classList.add('sending');
            setTimeout(() => recordBtn.classList.remove('sending'), 700);
            const rect = recordBtn.getBoundingClientRect();
            spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2, 200);
            toast('信件已投递 · ' + note.title);
            renderInbox(true);
        }
    }

    function releaseStream() {
        if (mediaStream) {
            mediaStream.getTracks().forEach((t) => t.stop());
            mediaStream = null;
        }
        analyser = null;
    }

    function resetLiveWave() {
        const ctx2d = liveWaveCanvas.getContext('2d');
        ctx2d.clearRect(0, 0, liveWaveCanvas.width, liveWaveCanvas.height);
        dockTimer.textContent = '00:00.0';
    }

    function runRecordTimer() {
        const tick = () => {
            if (!state.recording) return;
            const elapsed = (performance.now() - recordStartTs) / 1000;
            dockTimer.textContent = formatClock(elapsed);
            if (elapsed * 1000 >= MAX_RECORD_MS) {
                toast('已达 60 秒上限，信件自动发送');
                stopRecordingAndSend();
                return;
            }
            timerRAF = requestAnimationFrame(tick);
        };
        timerRAF = requestAnimationFrame(tick);
    }

    function runLiveWave() {
        const canvas = liveWaveCanvas;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const resize = () => {
            canvas.width = canvas.clientWidth * dpr;
            canvas.height = canvas.clientHeight * dpr;
        };
        resize();

        const tick = () => {
            if (!state.recording || !analyser) return;
            analyser.getByteTimeDomainData(analyserBuf);
            let rms = 0;
            for (let i = 0; i < analyserBuf.length; i += 2) {
                const v = (analyserBuf[i] - 128) / 128;
                rms += v * v;
            }
            rms = Math.sqrt(rms / (analyserBuf.length / 2));
            liveHistory.push(Math.min(1, rms * 3.2));
            if (liveHistory.length > 96) liveHistory.shift();

            const ctx2d = canvas.getContext('2d');
            const w = canvas.width;
            const h = canvas.height;
            ctx2d.clearRect(0, 0, w, h);
            const n = liveHistory.length;
            const barW = w / 96;
            const mid = h / 2;
            const c1 = cssVar('--palette-1') || '#667eea';
            const c2 = cssVar('--palette-3') || '#f093fb';
            const grad = ctx2d.createLinearGradient(0, 0, w, 0);
            grad.addColorStop(0, c1);
            grad.addColorStop(1, c2);
            ctx2d.fillStyle = grad;
            for (let i = 0; i < n; i++) {
                const amp = Math.max(2, liveHistory[i] * h * 0.75);
                ctx2d.globalAlpha = 0.25 + 0.75 * (i / n);
                ctx2d.fillRect((i + (96 - n)) * barW + barW * 0.18, mid - amp / 2, barW * 0.64, amp);
            }
            ctx2d.globalAlpha = 1;
            liveRAF = requestAnimationFrame(tick);
        };
        liveRAF = requestAnimationFrame(tick);
    }

    // 长按手势（指针 + 键盘 R）

    function isInteractiveTarget(e) {
        return e.target.closest && e.target.closest('.capsule, .icon-btn, .palette-btn, .filter-chip, .back-link');
    }

    document.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || isInteractiveTarget(e)) return;
        if (e.target.closest('#record-stage') || e.target === recordBtn || recordBtn.contains(e.target)) {
            state.pressStart = performance.now();
            startRecording();
        }
    });

    document.addEventListener('pointerup', () => {
        if (state.recording && state.pressStart) {
            const held = performance.now() - state.pressStart;
            state.pressStart = 0;
            if (held < 280) {
                stopRecordingAndSend();
                toast('轻点太短啦 — 长按才能录进声音');
            } else {
                stopRecordingAndSend();
            }
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.repeat || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        if ((e.key === 'r' || e.key === 'R') && !state.recording) {
            state.pressStart = performance.now();
            startRecording();
        } else if (e.key === 'Escape' && state.recording) {
            state.pressStart = 0;
            state.recording = false;
            stage.classList.remove('recording');
            recordBtn.classList.remove('pressed');
            recorderChunks = [];
            try { mediaRecorder && mediaRecorder.state !== 'inactive' && mediaRecorder.stop(); } catch (err) { /* noop */ }
            releaseStream();
            resetLiveWave();
            cancelAnimationFrame(timerRAF);
            cancelAnimationFrame(liveRAF);
            dockHint.textContent = '长按麦克风 · 录制一封声音信件';
            toast('已放弃本封录音');
        }
    });

    document.addEventListener('keyup', (e) => {
        if ((e.key === 'r' || e.key === 'R') && state.recording) {
            state.pressStart = 0;
            stopRecordingAndSend();
        }
    });

    // === 全局点击涟漪 ===

    document.addEventListener('click', (e) => {
        if (isInteractiveTarget(e)) return;
        spawnRipple(e.clientX, e.clientY, 120);
    });

    // === 过滤与清空 ===

    $('filter-group').addEventListener('click', (e) => {
        const chip = e.target.closest('.filter-chip');
        if (!chip) return;
        document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.filter = chip.dataset.filter;
        renderInbox(true);
    });

    $('btn-clear').addEventListener('click', () => {
        if (!state.notes.length) {
            toast('收件箱已经是空的了');
            return;
        }
        stopPlayback();
        const count = state.notes.length;
        state.notes.forEach((n) => URL.revokeObjectURL(n.url));
        state.notes = [];
        renderInbox(false);
        toast('已清空 ' + count + ' 封信件');
    });

    // === 主循环 ===

    function loop(t) {
        renderDust(t);
        renderCursorGlow();
        requestAnimationFrame(loop);
    }

    // === 初始化 ===

    function init() {
        document.documentElement.setAttribute('data-palette', 'aurora');
        initDust();
        window.addEventListener('resize', () => {
            initDust();
            state.notes.forEach((n) => { n.peaksDrawn = false; drawCapsuleWave(n, state.playingId === n.id ? getProgress(n) : 0); });
        });
        requestAnimationFrame(loop);
        renderInbox(false);
        setTimeout(() => toast('欢迎来到声音收件箱 — 长按麦克风录下第一封信'), 900);
    }

    init();
})();

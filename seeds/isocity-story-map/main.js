/* ============================================================
   IsoCity Story Map — 等距城市故事地图
   沉浸式叙事微交互：CSS 3D 等距城市 + 弹簧相机推镜 +
   乱码揭示标题 + 车流巡航 + 粒子流场 + 章节叙事面板
   ============================================================ */
(function () {
    'use strict';

    // === 配置与章节数据 ===
    const GRID_N = 9;          // 网格边长（格）
    const TILE = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tile')) || 76;

    const DISTRICTS = [
        {
            id: 'station', time: '06:00', glyph: '◍', name: '晨曦车站',
            cells: [[1, 1, 2, 2, 54]], // [col, row, w(h), d, heightPx]
            story: [
                '第一班列车在薄雾中进站。站台的灯还亮着，像一夜未眠的眼睛。',
                '早班司机把咖啡放在操纵台上，汽笛声惊起了钟楼里的鸽子。',
                '城市从这里醒来——每一扇亮起的窗，都是一个启程的理由。'
            ]
        },
        {
            id: 'market', time: '09:00', glyph: '❋', name: '霓虹市集',
            cells: [[6, 1, 2, 2, 46], [6, 3, 1, 1, 30], [8, 1, 1, 1, 26]],
            story: [
                '市集的卷帘门次第升起，水果摊的雾气混着新烤面包的香气。',
                '招牌灯管嗡嗡点亮，霓虹在湿漉漉的路面上拉出长长的倒影。',
                '讨价还价声、笑声、风铃店门口的叮当声——这是城市的心跳。'
            ]
        },
        {
            id: 'library', time: '13:00', glyph: '▤', name: '静默书塔',
            cells: [[3.2, 3.2, 2.6, 2.6, 92]],
            story: [
                '正午的阳光穿过高塔的玻璃穹顶，在书脊上投下温暖的光带。',
                '尘粒在光柱中缓慢起舞，翻书声轻得像一场落雪。',
                '每一层楼都藏着一段沉默的宇宙，等待被某个读者点亮。'
            ]
        },
        {
            id: 'workshop', time: '17:00', glyph: '⚒', name: '工坊街区',
            cells: [[1, 6, 2, 1.6, 40], [1, 7.8, 1.4, 1.2, 58], [2.6, 6.2, 1, 1, 34]],
            story: [
                '黄昏时分，工坊区的烟囱吐出第一缕蒸汽，齿轮开始转动。',
                '焊枪的火花在巷口炸开又熄灭，像一场微型的流星雨。',
                '匠人们相信：城市不是被建造的，而是被打磨出来的。'
            ]
        },
        {
            id: 'harbor', time: '20:00', glyph: '≋', name: '暮色港湾',
            cells: [[6, 6, 2, 1.6, 36], [6, 7.8, 1.2, 1.2, 24], [7.4, 7.8, 1.2, 1.2, 50]],
            story: [
                '归航的渡轮拉响汽笛，灯塔把最后一束光扫过防波堤。',
                '集装箱码头的吊灯次第亮起，海面碎成一片流动的金箔。',
                '有人在甲板上挥手。所有的抵达，都是另一段故事的序章。'
            ]
        },
        {
            id: 'observatory', time: '23:00', glyph: '✦', name: '观星之丘',
            cells: [[7.6, 3.4, 1.4, 1.4, 108]],
            story: [
                '夜深了。城市渐渐安静，只剩山丘上的天文台还睁着眼睛。',
                '穹顶缓缓旋开，望远镜对准一亿年前出发的星光。',
                '守夜人在日志里写道：城市睡着了，而宇宙刚刚醒来。'
            ]
        }
    ];

    // 填充建筑（非章节街区的小型楼宇）
    const FILLERS = [
        [0.2, 3.6, 1, 1, 30], [0.2, 5, 1, 1, 44], [1.8, 4.2, 1, 1.2, 36],
        [4, 0.2, 1, 1, 38], [5.2, 0.2, 1, 1, 26], [4.2, 1.4, 1, 1, 30],
        [3.4, 6.4, 1.2, 1.2, 48], [4.8, 6.6, 1, 1, 28], [4, 7.8, 1.2, 1, 40],
        [7.8, 0.2, 1, 1, 34], [3.6, 0.4, 0.8, 0.8, 22], [6.2, 4.2, 1, 1.2, 32],
        [7.6, 5, 1, 1, 26], [0.2, 0.2, 0.8, 0.8, 22], [5.4, 4.4, 0.8, 0.8, 20]
    ];

    // === DOM Elements ===
    const $ = (id) => document.getElementById(id);
    const viewport = $('viewport');
    const camera = $('camera');
    const isoWorld = $('iso-world');
    const buildingLayer = $('building-layer');
    const streetLayer = $('street-layer');
    const carLayer = $('car-layer');
    const cloudLayer = $('cloud-layer');
    const chapterRail = $('chapter-rail');
    const storyPanel = $('story-panel');
    const storyTitle = $('story-title');
    const storyBody = $('story-body');
    const storyChapter = $('story-chapter');
    const storyTime = $('story-time');
    const storyGlyph = $('story-glyph');
    const storyProgress = $('story-progress');
    const cursorGlow = $('cursor-glow');
    const transitionFlash = $('transition-flash');
    const chapterIndicator = $('chapter-indicator');
    const buildingCount = $('building-count');
    const carCountEl = $('car-count');
    const fpsCounter = $('fps-counter');
    const overlayLabel = $('overlay-label');

    // === 工具 ===
    const rand = (min, max) => min + Math.random() * (max - min);
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const SCRAMBLE_CHARS = '░▒▓◆◇◈▤▥▦▧▨▩◉○◍◎△▽◁虹桥市集车站书塔工坊港湾观星✦≋';

    function scrambleTo(el, target, duration = 700) {
        const start = performance.now();
        const from = el.textContent || '';
        const len = Math.max(from.length, target.length);
        cancelAnimationFrame(el._scrambleRaf);
        (function tick(now) {
            const p = clamp((now - start) / duration, 0, 1);
            const settled = Math.floor(p * len);
            let out = '';
            for (let i = 0; i < target.length; i++) {
                if (i < settled) out += target[i];
                else if (i < len) out += SCRAMBLE_CHARS[(Math.random() * SCRAMBLE_CHARS.length) | 0];
            }
            el.textContent = out;
            if (p < 1) el._scrambleRaf = requestAnimationFrame(tick);
        })(start);
    }

    // === 城市生成 ===
    function makeBuilding(cell, opts) {
        const tile = TILE();
        const [cx, cy, w, d, h] = cell;
        const el = document.createElement('div');
        el.className = 'building' + (opts.district ? ' district' : '');
        if (opts.beacon) el.classList.add('beacon');
        if (opts.twinkle) el.classList.add('twinkle');
        el.style.left = (cx * tile) + 'px';
        el.style.top = (cy * tile) + 'px';
        el.style.width = (w * tile) + 'px';
        el.style.height = (d * tile) + 'px';
        el.style.setProperty('--h', h + 'px');
        el.style.animationDelay = opts.delay + 'ms';

        const top = document.createElement('div'); top.className = 'face face-top';
        const east = document.createElement('div'); east.className = 'face face-east';
        const south = document.createElement('div'); south.className = 'face face-south';
        el.append(top, east, south);

        if (opts.district) {
            el.tabIndex = 0;
            const label = document.createElement('span');
            label.className = 'district-label';
            label.textContent = opts.name;
            el.appendChild(label);
            el.addEventListener('click', (e) => { e.stopPropagation(); openChapter(opts.index); });
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openChapter(opts.index); }
            });
        }
        buildingLayer.appendChild(el);
        return el;
    }

    function buildCity() {
        // 街道
        streetLayer.innerHTML = '<div class="street h"></div><div class="street v"></div>';

        // 章节建筑
        DISTRICTS.forEach((d, i) => {
            d.cells.forEach((c, j) => {
                makeBuilding(c, {
                    district: j === 0,
                    index: i,
                    name: d.name,
                    beacon: d.id === 'observatory' || d.id === 'library',
                    twinkle: Math.random() > 0.4,
                    delay: i * 130 + j * 90
                });
            });
        });
        // 填充建筑
        FILLERS.forEach((c, i) => {
            makeBuilding(c, {
                district: false,
                twinkle: Math.random() > 0.5,
                delay: 700 + i * 55
            });
        });
        buildingCount.textContent = (DISTRICTS.reduce((a, d) => a + d.cells.length, 0) + FILLERS.length) + ' 建筑';

        // 云层
        for (let i = 0; i < 5; i++) {
            const cloud = document.createElement('div');
            cloud.className = 'cloud';
            const size = rand(70, 150);
            cloud.style.width = size + 'px';
            cloud.style.height = size * 0.55 + 'px';
            cloud.style.left = rand(-20, 60) + '%';
            cloud.style.top = rand(-10, 80) + '%';
            cloud.style.setProperty('--cz', rand(120, 230) + 'px');
            cloud.style.animationDuration = rand(50, 110) + 's';
            cloud.style.animationDelay = -rand(0, 60) + 's';
            cloudLayer.appendChild(cloud);
        }
    }

    // === 章节轨道 ===
    function buildChapterRail() {
        DISTRICTS.forEach((d, i) => {
            const btn = document.createElement('button');
            btn.className = 'chapter-btn';
            btn.innerHTML = '<span class="ch-time">' + d.time + '</span><span class="ch-name">' + d.name + '</span>';
            btn.addEventListener('click', () => openChapter(i));
            chapterRail.appendChild(btn);
        });
        // 进度点
        DISTRICTS.forEach((d, i) => {
            const dot = document.createElement('span');
            dot.className = 'progress-dot';
            dot.addEventListener('click', () => openChapter(i));
            storyProgress.appendChild(dot);
        });
    }

    // === 弹簧相机 ===
    const cam = { x: 0, y: 0, s: 1, tx: 0, ty: 0, ts: 1, vx: 0, vy: 0, vs: 0 };
    const CAM_STIFF = 0.055, CAM_DAMP = 0.82;

    function focusOverview() {
        cam.tx = 0; cam.ty = 0;
        cam.ts = clamp(viewport.clientWidth / 1150, 0.4, 1.15);
        closeStory();
        setActiveChapter(-1);
    }

    function focusDistrict(index) {
        const d = DISTRICTS[index];
        const tile = TILE();
        const cx = (d.cells[0][0] + d.cells[0][2] / 2) * tile;
        const cy = (d.cells[0][1] + d.cells[0][3] / 2) * tile;
        // 等距旋转 45° 后，世界中心到屏幕的偏移需在相机平面内补偿
        const rotated = rotateOffset(cx - GRID_N * tile / 2, cy - GRID_N * tile / 2);
        cam.tx = -rotated.x;
        cam.ty = -rotated.y;
        cam.ts = clamp(viewport.clientWidth / 760, 0.55, 1.6);
    }

    function rotateOffset(x, y) {
        // rotateZ(45deg) 的平面内旋转
        const cos = Math.cos(Math.PI / 4), sin = Math.sin(Math.PI / 4);
        return { x: x * cos - y * sin, y: x * sin + y * cos };
    }

    function camLoop() {
        cam.vx = (cam.vx + (cam.tx - cam.x) * CAM_STIFF) * CAM_DAMP;
        cam.vy = (cam.vy + (cam.ty - cam.y) * CAM_STIFF) * CAM_DAMP;
        cam.vs = (cam.vs + (cam.ts - cam.s) * CAM_STIFF) * CAM_DAMP;
        cam.x += cam.vx; cam.y += cam.vy; cam.s += cam.vs;
        camera.style.transform =
            'translate(' + cam.x.toFixed(2) + 'px,' + cam.y.toFixed(2) + 'px) scale(' + cam.s.toFixed(4) + ')';
        requestAnimationFrame(camLoop);
    }

    // === 视口拖拽平移 ===
    let dragging = false, lastPX = 0, lastPY = 0;
    viewport.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.building')) return;
        dragging = true; lastPX = e.clientX; lastPY = e.clientY;
        viewport.classList.add('dragging');
        viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        cam.tx += (e.clientX - lastPX) / cam.s;
        cam.ty += (e.clientY - lastPY) / cam.s;
        lastPX = e.clientX; lastPY = e.clientY;
    });
    const endDrag = () => { dragging = false; viewport.classList.remove('dragging'); };
    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', endDrag);
    viewport.addEventListener('click', (e) => {
        if (!e.target.closest('.building') && !e.target.closest('.chapter-btn')) focusOverview();
    });
    viewport.addEventListener('wheel', (e) => {
        e.preventDefault();
        cam.ts = clamp(cam.ts * (e.deltaY > 0 ? 0.92 : 1.08), 0.35, 2.2);
    }, { passive: false });

    // === 车流 ===
    const cars = [];
    function spawnCars(n) {
        const H = carLayer.clientHeight, W = carLayer.clientWidth;
        for (let i = 0; i < n; i++) {
            const el = document.createElement('div');
            el.className = 'car';
            const axis = Math.random() > 0.5 ? 'h' : 'v';
            const dir = Math.random() > 0.5 ? 1 : -1;
            const car = {
                el, axis, dir,
                pos: rand(0, axis === 'h' ? W : H),
                lane: (axis === 'h' ? H : W) / 2 + rand(-8, 8),
                speed: rand(0.6, 1.8)
            };
            carLayer.appendChild(el);
            cars.push(car);
        }
        carCountEl.textContent = n + ' 车流';
    }

    function carLoop() {
        const H = carLayer.clientHeight, W = carLayer.clientWidth;
        for (const c of cars) {
            c.pos += c.speed * c.dir;
            const span = c.axis === 'h' ? W : H;
            if (c.pos > span + 30) c.pos = -30;
            if (c.pos < -30) c.pos = span + 30;
            if (c.axis === 'h') {
                c.el.style.transform = 'translate(' + c.pos.toFixed(1) + 'px,' + (c.lane - 5) + 'px) translateZ(3px)' + (c.dir < 0 ? ' rotateZ(180deg)' : '');
            } else {
                c.el.style.transform = 'translate(' + (c.lane - 11) + 'px,' + c.pos.toFixed(1) + 'px) translateZ(3px) rotateZ(90deg)' + (c.dir < 0 ? ' rotateZ(180deg)' : '');
            }
        }
        requestAnimationFrame(carLoop);
    }

    // === 粒子流场（环境氛围尘埃） ===
    const pCanvas = $('particle-field');
    const pCtx = pCanvas.getContext('2d');
    let particles = [];
    function resizeParticles() {
        pCanvas.width = innerWidth; pCanvas.height = innerHeight;
        particles = Array.from({ length: 70 }, () => ({
            x: rand(0, innerWidth), y: rand(0, innerHeight),
            vx: rand(-0.12, 0.12), vy: rand(-0.22, -0.04),
            r: rand(0.6, 2.1), a: rand(0.08, 0.4), phase: rand(0, Math.PI * 2)
        }));
    }
    function particleLoop(t) {
        pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
        const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#7c9bff';
        pCtx.fillStyle = accent;
        for (const p of particles) {
            p.x += p.vx + Math.sin(t * 0.0004 + p.phase) * 0.15;
            p.y += p.vy;
            if (p.y < -10) { p.y = innerHeight + 10; p.x = rand(0, innerWidth); }
            if (p.x < -10) p.x = innerWidth + 10;
            if (p.x > innerWidth + 10) p.x = -10;
            pCtx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t * 0.001 + p.phase));
            pCtx.beginPath();
            pCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            pCtx.fill();
        }
        pCtx.globalAlpha = 1;
        requestAnimationFrame(particleLoop);
    }

    // === 故事面板 ===
    let currentChapter = -1;
    function openChapter(index) {
        const d = DISTRICTS[index];
        currentChapter = index;
        focusDistrict(index);
        setActiveChapter(index);

        storyPanel.classList.add('open');
        storyGlyph.textContent = d.glyph;
        storyChapter.textContent = 'CHAPTER ' + String(index + 1).padStart(2, '0');
        storyTime.textContent = d.time;
        scrambleTo(storyTitle, d.name, 650);

        storyBody.innerHTML = '';
        d.story.forEach((line, i) => {
            const p = document.createElement('p');
            p.textContent = line;
            p.style.animationDelay = (180 + i * 160) + 'ms';
            storyBody.appendChild(p);
        });

        // 高亮选中街区
        document.querySelectorAll('.building.selected').forEach((b) => b.classList.remove('selected'));
        const districtBuildings = buildingLayer.querySelectorAll('.district');
        if (districtBuildings[index]) districtBuildings[index].classList.add('selected');

        chapterIndicator.textContent = 'CH ' + String(index + 1).padStart(2, '0') + ' · ' + d.name;
        overlayLabel.textContent = d.time + ' · ' + d.name;
    }

    function closeStory() {
        storyPanel.classList.remove('open');
        document.querySelectorAll('.building.selected').forEach((b) => b.classList.remove('selected'));
        chapterIndicator.textContent = '总览 · Overview';
        overlayLabel.textContent = 'ISCO CITY · STORY MAP';
    }

    function setActiveChapter(index) {
        chapterRail.querySelectorAll('.chapter-btn').forEach((b, i) => b.classList.toggle('active', i === index));
        storyProgress.querySelectorAll('.progress-dot').forEach((d, i) => d.classList.toggle('on', i === index));
    }

    $('story-close').addEventListener('click', focusOverview);
    $('btn-overview').addEventListener('click', focusOverview);
    $('story-prev').addEventListener('click', () => openChapter((currentChapter - 1 + DISTRICTS.length) % DISTRICTS.length));
    $('story-next').addEventListener('click', () => openChapter((currentChapter + 1) % DISTRICTS.length));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') focusOverview();
        if (storyPanel.classList.contains('open')) {
            if (e.key === 'ArrowRight') $('story-next').click();
            if (e.key === 'ArrowLeft') $('story-prev').click();
        }
    });

    // === 主题切换 ===
    $('theme-toggle').addEventListener('click', (e) => {
        const btn = e.target.closest('.theme-btn');
        if (!btn) return;
        document.body.dataset.theme = btn.dataset.theme;
        document.querySelectorAll('.theme-btn').forEach((b) => b.classList.toggle('active', b === btn));
        transitionFlash.classList.remove('fire');
        void transitionFlash.offsetWidth;
        transitionFlash.classList.add('fire');
    });

    // === 全屏 ===
    $('btn-fullscreen').addEventListener('click', () => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
        else document.exitFullscreen?.();
    });

    // === 光标辉光 ===
    let glowX = innerWidth / 2, glowY = innerHeight / 2, curX = glowX, curY = glowY;
    addEventListener('pointermove', (e) => { glowX = e.clientX; glowY = e.clientY; });
    (function glowLoop() {
        curX += (glowX - curX) * 0.09;
        curY += (glowY - curY) * 0.09;
        cursorGlow.style.transform = 'translate(' + (curX - 260) + 'px,' + (curY - 260) + 'px)';
        requestAnimationFrame(glowLoop);
    })();

    // === FPS 遥测 ===
    let frames = 0, lastFps = performance.now();
    (function fpsLoop(now) {
        frames++;
        if (now - lastFps >= 1000) {
            fpsCounter.textContent = frames + ' FPS';
            frames = 0; lastFps = now;
        }
        requestAnimationFrame(fpsLoop);
    })(lastFps);

    // === 启动 ===
    function boot() {
        buildCity();
        buildChapterRail();
        resizeParticles();
        spawnCars(9);
        camLoop(); carLoop(); particleLoop(performance.now());
        cam.s = cam.ts = clamp(viewport.clientWidth / 1150, 0.4, 1.15);
        addEventListener('resize', resizeParticles);
    }
    boot();
})();

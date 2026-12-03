/* ════════════════════════════════════════════════════════════════
   IsoCity Portfolio · 等距城市作品集
   Vanilla JS — 城市生成 / 弹簧相机 / 车流 / 粒子 / 详情面板
   ════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  // === Config & Data ==================================================

  const N = 12;               // 网格边长
  const T = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tile'));

  const PROJECTS = [
    {
      id: 'aurora', name: 'Aurora Engine', zh: '极光引擎',
      desc: '基于 GPU 实例化的百万级粒子引擎。Simplex 噪声流场驱动光尘起舞，为演唱会与发布会打造实时视觉装置。',
      year: '2026', role: 'Creative Technologist', status: 'Live',
      stack: ['WebGL2', 'GLSL', 'WASM', 'Web Audio'],
      metrics: [['粒子量', 92], ['帧率', 97], ['视觉冲击', 88]],
      link: '#', g: 1, c: 1, h: 190, district: 'DISTRICT 01 · VISUAL LAB'
    },
    {
      id: 'liquid', name: 'Liquid Glass DS', zh: '液态玻璃设计系统',
      desc: '一套微晶玻璃态设计语言：120+ 组件、流体渐变令牌与非线性动效曲线库，服务于三条产品线的统一体验。',
      year: '2025', role: 'Design Engineer', status: 'Live',
      stack: ['Figma', 'CSS3', 'Vanilla JS', 'Tokens'],
      metrics: [['组件数', 86], ['一致性', 94], ['采用率', 78]],
      link: '#', g: 5, c: 1, h: 150, district: 'DISTRICT 02 · DESIGN HALL'
    },
    {
      id: 'pulse', name: 'Pulse FM', zh: '脉冲电台',
      desc: '浏览器里的生成式电台。Web Audio 实时合成环境音景，频谱驱动城市灯光随节拍呼吸的音频可视化。',
      year: '2025', role: 'Audio Developer', status: 'Beta',
      stack: ['Web Audio', 'Canvas', 'Worklet'],
      metrics: [['音色库', 70], ['实时性', 95], ['氛围感', 90]],
      link: '#', g: 9, c: 1, h: 165, district: 'DISTRICT 03 · SOUND TOWER'
    },
    {
      id: 'grid', name: 'Grid Runner', zh: '网格行者',
      desc: '等距视角的霓虹跑酷小游戏。弹簧-阻尼物理驱动角色与关卡动效，上线两周收获 40 万次游玩。',
      year: '2024', role: 'Solo Dev', status: 'Shipped',
      stack: ['Canvas', 'Physics', 'PWA'],
      metrics: [['玩法', 88], ['手感', 93], ['留存', 74]],
      link: '#', g: 1, c: 6, h: 130, district: 'DISTRICT 04 · ARCADE BLOCK'
    },
    {
      id: 'inkwave', name: 'Inkwave Studio', zh: '墨浪工坊',
      desc: '面向创作者的手写动效工具。笔迹即刻化为流体墨韵动画，支持 12 种笔刷与 PNG/WebM 双导出。',
      year: '2024', role: 'Full-stack', status: 'Live',
      stack: ['Canvas', 'WebGL', 'FFmpeg.wasm'],
      metrics: [['笔刷数', 76], ['导出速度', 82], ['易用性', 91]],
      link: '#', g: 5, c: 6, h: 145, district: 'DISTRICT 05 · STUDIO ROW'
    },
    {
      id: 'cityos', name: 'CityOS Dashboard', zh: '城市操作系统',
      desc: '等距城市数据中枢：实时接入传感器流，楼宇高度即数据维度。本作品集的城市本身就是它的演示场。',
      year: '2023', role: 'Data Viz Engineer', status: 'Live',
      stack: ['D3', 'WebSocket', 'SVG', 'Canvas'],
      metrics: [['数据流', 89], ['可视化', 92], ['稳定', 85]],
      link: '#', g: 9, c: 6, h: 175, district: 'DISTRICT 06 · CIVIC CORE'
    }
  ];

  const THEMES = {
    aurora: ['#7dd3fc', '#c084fc', '#f0abfc'],
    dusk: ['#fb7185', '#fbbf24', '#fda4af'],
    abyss: ['#34d399', '#22d3ee', '#a7f3d0'],
    bloom: ['#f472b6', '#a78bfa', '#f9a8d4']
  };

  // 确定性随机 (mulberry32)
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // === DOM Elements ====================================================

  const world = document.getElementById('world');
  const ground = document.getElementById('ground');
  const stage = document.getElementById('stage');
  const panel = document.getElementById('panel');
  const stageHint = document.getElementById('stage-hint');
  const camReadout = document.getElementById('cam-readout');
  const dustCanvas = document.getElementById('dust');

  // === City Generation ================================================

  const rand = rng(20261203);
  const TILE_SIZE = 46;
  const projectTiles = new Set();
  PROJECTS.forEach(p => {
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) {
      projectTiles.add(`${p.g + dx},${p.c + dy}`);
    }
  });

  const isRoad = (x, y) => x % 4 === 3 || y % 4 === 3;
  const isProject = (x, y) => projectTiles.has(`${x},${y}`);

  const total = N * N;
  const tileEls = [];
  const buildingWraps = [];   // 所有建筑（含作品）
  let fillerCount = 0;

  function makeTile(x, y) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.style.left = (x * TILE_SIZE) + 'px';
    el.style.top = (y * TILE_SIZE) + 'px';

    if (isRoad(x, y)) {
      el.classList.add('road');
      if (y % 4 === 3) el.classList.add('h-lane');
      else el.classList.add('v-lane');
    } else if (isProject(x, y)) {
      // noop — 建筑由作品生成
    } else if (rand() < 0.09) {
      el.classList.add('park');
      const tree = document.createElement('div');
      tree.className = 'tree' + (rand() < 0.5 ? ' t2' : '');
      el.appendChild(tree);
    }
    return el;
  }

  function makeBuilding(x, y, w, h, color, label, project) {
    const wrap = document.createElement('div');
    wrap.className = 'bwrap';
    wrap.style.cssText = `left:${x * TILE_SIZE}px;top:${y * TILE_SIZE}px;width:${w * TILE_SIZE}px;height:${w * TILE_SIZE}px;`;
    if (rand() < 0.4 || project) wrap.classList.add('lit');

    const b = document.createElement('div');
    b.className = 'building';
    b.style.setProperty('--bc', color);
    b.dataset.targetH = h;

    const wallA = document.createElement('div'); wallA.className = 'wall w-a';
    const wallB = document.createElement('div'); wallB.className = 'wall w-b';
    const roof = document.createElement('div'); roof.className = 'roof';
    const ring = document.createElement('div'); ring.className = 'ring';

    b.append(wallA, wallB, roof);
    if (project) {
      const spire = document.createElement('div'); spire.className = 'spire';
      b.appendChild(spire);
      const lbl = document.createElement('div'); lbl.className = 'blabel';
      lbl.textContent = label;
      b.appendChild(lbl);
    }
    wrap.append(b, ring);
    wrap.dataset.project = project ? project.id : '';
    buildingWraps.push(wrap);
    return wrap;
  }

  function buildCity() {
    // 地块
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const t = makeTile(x, y);
        ground.appendChild(t);
        tileEls.push(t);
      }
    }
    // 作品建筑（2×2 街区，左上角瓦片承载）
    PROJECTS.forEach((p, i) => {
      const wrap = makeBuilding(p.g, p.c, 2, p.h, `var(--c${(i % 3) + 1})`, p.name, p);
      ground.appendChild(wrap);
    });
    // 填充建筑
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (isRoad(x, y) || isProject(x, y)) continue;
        if (x + 1 < N && y + 1 < N && !isRoad(x + 1, y) && !isRoad(x, y + 1) && !isProject(x + 1, y) && !isProject(x, y + 1) && !isProject(x + 1, y + 1) && rand() < 0.14) {
          // 2×2 大型填充楼
          const h = 70 + rand() * 90;
          const wrap = makeBuilding(x, y, 2, h, `rgba(150,170,210,0.5)`, '', null);
          markOccupied(x, y, 2);
          ground.appendChild(wrap);
          fillerCount++;
          continue;
        }
        if (rand() < 0.42) {
          const h = 22 + rand() * 64;
          const wrap = makeBuilding(x, y, 1, h, 'rgba(140,160,205,0.42)', '', null);
          ground.appendChild(wrap);
          fillerCount++;
        }
      }
    }
  }

  const occupied = new Set();
  function markOccupied(x, y, w) {
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < w; dy++) occupied.add(`${x + dx},${y + dy}`);
  }

  // 错峰生长动画：先归零，再逐个升高
  function growCity() {
    buildingWraps.forEach((wrap, i) => {
      const b = wrap.querySelector('.building');
      setTimeout(() => { b.style.setProperty('--h', b.dataset.targetH + 'px'); }, 250 + i * 26 + rand() * 180);
    });
  }

  // === Traffic 车流 ====================================================

  const cars = [];
  function spawnCars(count) {
    const palette = ['var(--c1)', 'var(--c2)', 'var(--c3)', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'car';
      const axis = rand() < 0.5 ? 'v' : 'h';
      const laneIdx = [3, 7, 11][Math.floor(rand() * 3)];
      const speed = 40 + rand() * 70;   // px/s
      const dir = rand() < 0.5 ? 1 : -1;
      const cc = palette[Math.floor(rand() * palette.length)];
      el.style.setProperty('--cc', cc);
      world.appendChild(el);
      cars.push({
        el, axis, lane: laneIdx * TILE_SIZE + TILE_SIZE / 2,
        pos: rand() * N * TILE_SIZE,
        speed: speed * dir,
        vertical: axis === 'v'
      });
    }
  }

  function updateCars(dt) {
    const L = N * TILE_SIZE;
    for (const c of cars) {
      c.pos += c.speed * dt;
      if (c.pos > L + 30) c.pos = -30;
      if (c.pos < -30) c.pos = L + 30;
      if (c.vertical) {
        c.el.style.transform = `translate3d(${c.lane}px, ${c.pos}px, 4px) rotateZ(90deg)`;
      } else {
        c.el.style.transform = `translate3d(${c.pos}px, ${c.lane}px, 4px)`;
      }
    }
  }

  // === Spring Camera 弹簧相机 ==========================================

  const cam = {
    rx: 58, rz: 45, s: 1, fx: 0, fy: 0,
    trx: 58, trz: 45, ts: 1, tfx: 0, tfy: 0,
    mx: 0.5, my: 0.5
  };

  const CENTER = () => N * TILE_SIZE / 2;

  function focusProject(p) {
    const cx = (p.g + 1) * TILE_SIZE;
    const cy = (p.c + 1) * TILE_SIZE;
    cam.tfx = CENTER() - cx;
    cam.tfy = CENTER() - cy;
    cam.ts = 1.5;
  }

  function resetCamera() {
    cam.tfx = 0; cam.tfy = 0; cam.ts = 1;
  }

  function updateCamera(dt) {
    // 视差目标（未聚焦时更明显）
    const parallaxScale = cam.ts > 1.05 ? 0.3 : 1;
    cam.trx = 58 + (cam.my - 0.5) * 5 * parallaxScale;
    cam.trz = 45 + (cam.mx - 0.5) * 6 * parallaxScale;

    const k = 1 - Math.pow(0.0018, dt);   // 帧率无关的弹簧平滑
    cam.rx += (cam.trx - cam.rx) * k;
    cam.rz += (cam.trz - cam.rz) * k;
    cam.s += (cam.ts - cam.s) * k;
    cam.fx += (cam.tfx - cam.fx) * k;
    cam.fy += (cam.tfy - cam.fy) * k;

    world.style.transform =
      `rotateX(${cam.rx}deg) rotateZ(${cam.rz}deg) scale(${cam.s}) translate3d(${cam.fx}px, ${cam.fy}px, 0)`;

    camReadout.textContent =
      `CAM ${cam.rx.toFixed(1)}° / ${cam.rz.toFixed(1)}° · ×${cam.s.toFixed(2)}`;
  }

  // === Panel 详情面板 ==================================================

  let activeId = null;

  function openPanel(p, accent) {
    panel.style.setProperty('--ac', accent);
    document.getElementById('p-kicker').textContent = p.district;
    document.getElementById('p-title').textContent = `${p.name} · ${p.zh}`;
    document.getElementById('p-desc').textContent = p.desc;
    document.getElementById('p-year').textContent = p.year;
    document.getElementById('p-role').textContent = p.role;
    document.getElementById('p-status').textContent = p.status;

    const stack = document.getElementById('p-stack');
    stack.innerHTML = '';
    p.stack.forEach(s => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = s;
      stack.appendChild(chip);
    });

    const metrics = document.getElementById('p-metrics');
    metrics.innerHTML = '';
    p.metrics.forEach(([name, v]) => {
      const row = document.createElement('div');
      row.className = 'metric-row';
      row.innerHTML = `
        <span class="metric-name">${name}</span>
        <span class="metric-bar"><span class="metric-fill" style="--v:${v}%"></span></span>
        <span class="metric-val mono">${v}</span>`;
      metrics.appendChild(row);
    });

    document.getElementById('p-link').href = p.link;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
  }

  function closePanel() {
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    activeId = null;
    buildingWraps.forEach(w => w.classList.remove('selected'));
    resetCamera();
  }

  // === Interactions ====================================================

  function bindInteractions() {
    buildingWraps.forEach(wrap => {
      wrap.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = wrap.dataset.project;
        buildingWraps.forEach(w => w.classList.remove('selected'));
        if (!id) {
          // 普通楼宇轻微抖动反馈
          wrap.animate(
            [{ transform: 'translateZ(16px)' }, { transform: 'translateZ(24px)' }, { transform: 'translateZ(16px)' }],
            { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
          return;
        }
        const p = PROJECTS.find(x => x.id === id);
        wrap.classList.add('selected');
        activeId = id;
        focusProject(p);
        const idx = PROJECTS.indexOf(p);
        openPanel(p, getComputedStyle(document.body).getPropertyValue(`--c${(idx % 3) + 1}`).trim());
        stageHint.classList.add('faded');
      });
    });

    stage.addEventListener('click', (e) => {
      if (e.target.closest('.bwrap')) return;
      closePanel();
    });

    document.getElementById('panel-close').addEventListener('click', closePanel);
    document.getElementById('btn-reset').addEventListener('click', () => {
      closePanel();
      stageHint.classList.remove('faded');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePanel();
      if (e.key.toLowerCase() === 'r') { closePanel(); stageHint.classList.remove('faded'); }
    });

    // 视差
    window.addEventListener('pointermove', (e) => {
      cam.mx = e.clientX / window.innerWidth;
      cam.my = e.clientY / window.innerHeight;
    });
  }

  // === Theme 主题切换 ==================================================

  function bindThemes() {
    const dots = document.querySelectorAll('.theme-dot');
    const setActive = (name) => {
      document.body.dataset.theme = name;
      dots.forEach(d => d.classList.toggle('active', d.dataset.theme === name));
    };
    dots.forEach(d => d.addEventListener('click', () => setActive(d.dataset.theme)));
    dots[0].classList.add('active');
  }

  // === Scramble Title 乱码揭示 =========================================

  function scrambleTitle() {
    const el = document.getElementById('title');
    const target = el.dataset.text;
    const glyphs = '▚▞▤▦▧▩◉◇◆■□ΔΞΨ';
    let frame = 0;
    const totalFrames = 34;
    const tick = () => {
      let out = '';
      const solved = Math.floor((frame / totalFrames) * target.length);
      for (let i = 0; i < target.length; i++) {
        out += i < solved ? target[i] : glyphs[Math.floor(Math.random() * glyphs.length)];
      }
      el.textContent = out;
      frame++;
      if (frame <= totalFrames) requestAnimationFrame(tick);
      else el.textContent = target;
    };
    requestAnimationFrame(tick);
  }

  // === Dust Particles 尘埃粒子 =========================================

  function initDust() {
    const ctx = dustCanvas.getContext('2d');
    let W, H;
    const resize = () => {
      W = dustCanvas.width = window.innerWidth;
      H = dustCanvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 70 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.6 + Math.random() * 1.8,
      vx: (Math.random() - 0.5) * 10,
      vy: -4 - Math.random() * 14,
      a: 0.08 + Math.random() * 0.3,
      ph: Math.random() * Math.PI * 2
    }));

    return (t) => {
      ctx.clearRect(0, 0, W, H);
      const c1 = getComputedStyle(document.body).getPropertyValue('--c1').trim();
      for (const p of particles) {
        p.x += p.vx * 0.016 + Math.sin(t / 1800 + p.ph) * 0.25;
        p.y += p.vy * 0.016;
        if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
        if (p.x < -10) p.x = W + 10;
        if (p.x > W + 10) p.x = -10;
        const tw = 0.6 + 0.4 * Math.sin(t / 900 + p.ph);
        ctx.globalAlpha = p.a * tw;
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
  }

  // === Stats 数字递增 ==================================================

  function countUp(el, target, suffix = '') {
    const dur = 1400;
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min((t - t0) / dur, 1);
      const e = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(e * target) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // === Main Loop =======================================================

  function loop(t) {
    const dt = Math.min((t - loop.last || 16) / 1000, 0.05);
    loop.last = t;
    updateCamera(dt);
    updateCars(dt);
    drawDust(t);
    requestAnimationFrame(loop);
  }

  // === Boot ============================================================

  buildCity();
  spawnCars(12);
  bindInteractions();
  bindThemes();
  scrambleTitle();

  const drawDust = initDust();

  countUp(document.getElementById('s-buildings'), buildingWraps.length);
  countUp(document.getElementById('s-districts'), PROJECTS.length);
  countUp(document.getElementById('s-traffic'), cars.length);

  requestAnimationFrame(loop);
  // 等首帧布局稳定后再让城市生长
  requestAnimationFrame(() => requestAnimationFrame(growCity));
})();

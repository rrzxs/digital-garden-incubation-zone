/**
 * ═══════════════════════════════════════════════════════════
 * Orbit Sphere Nav · 轨道球导航
 * 斐波那契球面节点分布 + 弹簧-阻尼惯性旋转 + 悬停力场
 * 点击聚焦弹簧推镜 + 乱码揭示 + 粒子流场 + 3 种布局形态
 * ═══════════════════════════════════════════════════════════
 */
(function () {
  'use strict';

  // === 配置与数据 ===
  const NODES = [
    { label: 'OVERVIEW', title: '总览', desc: '轨道球导航的核心概览——十六枚节点悬浮于斐波那契球面，拖拽即可巡游整个星域。', meta: ['SEED 001', 'CORE'] },
    { label: 'DESIGN', title: '设计语言', desc: '流体渐变背景在深空中呼吸，微晶玻璃态容器折射光雾，一切动效遵循非线性物理曲线。', meta: ['AESTHETIC', 'GLASS'] },
    { label: 'ORBIT', title: '轨道力学', desc: '弹簧-阻尼模型驱动球体惯性旋转，松手后的减速回弹模拟真实角动量衰减。', meta: ['PHYSICS', 'SPRING'] },
    { label: 'SPHERE', title: '球面拓扑', desc: '黄金角 137.5° 逐点分布节点，任意视角下节点间距均匀，如晶格般秩序井然。', meta: ['FIBONACCI', 'GOLDEN'] },
    { label: 'PULSE', title: '脉冲系统', desc: '点击 PULSE 释放行进冲击波，波前掠过之处节点被依次点亮，如涟漪扫过星海。', meta: ['WAVEFRONT', 'ENERGY'] },
    { label: 'FOCUS', title: '聚焦推镜', desc: '点击任意节点，球体以弹簧曲线将其推至正前方，同时微晶面板展开揭示完整档案。', meta: ['ZOOM', 'PANEL'] },
    { label: 'SCRAMBLE', title: '乱码揭示', desc: '标题并非直接出现——字符从噪声中逐位解密，如同深空信号被逐字破译。', meta: ['CIPHER', 'REVEAL'] },
    { label: 'MOOD', title: '氛围引擎', desc: '星云 / 极光 / 熔金 / 深渊四套配色实时迁移，背景流体与节点辉光同步换相。', meta: ['PALETTE', 'AMBIENT'] },
    { label: 'PARTICLE', title: '粒子流场', desc: 'Simplex 风格噪声流驱动的星尘在球体周围缓慢巡游，营造宇宙级纵深。', meta: ['FIELD', 'DUST'] },
    { label: 'LAYOUT', title: '形态切换', desc: 'SPHERE 球面 / ORBIT 同轴轨道 / BURST 爆发悬停——三种布局以弹簧插值平滑过渡。', meta: ['MORPH', 'MODES'] },
    { label: 'INERTIA', title: '惯性巡游', desc: '拖拽的角速度被实时采样，释放后球体带着惯性滑行，最终温柔归位。', meta: ['MOMENTUM', 'DRAG'] },
    { label: 'DEPTH', title: '景深层次', desc: '远侧节点缩小、变暗、降透明度，近侧节点明亮放大，透视纵深即刻建立。', meta: ['Z-AXIS', 'PERSPECTIVE'] },
    { label: 'GLOW', title: '辉光材质', desc: '节点以多层 box-shadow 构筑辉光晕，悬停时弹簧放大并点亮标签铭牌。', meta: ['LIGHT', 'EMISSIVE'] },
    { label: 'CONSOLE', title: '控制台', desc: '底部微晶控制台整合氛围、自转与布局控制，所有状态切换均为非线性缓动。', meta: ['HUD', 'CONTROL'] },
    { label: 'SIGNAL', title: '信号遥测', desc: '顶部 HUD 实时回显节点计数、偏航角与自转速率，仪器感十足。', meta: ['TELEMETRY', 'LIVE'] },
    { label: 'RETURN', title: '回归原点', desc: '每次探索的终点都是回到球心——那颗恒定呼吸的内核，是整个星域的心跳。', meta: ['CORE', 'HOME'] }
  ];

  const LAYOUTS = { sphere: 0, orbit: 1, burst: 2 };

  // === DOM Elements ===
  const body = document.body;
  const scene = document.getElementById('sphereScene');
  const nodeLayer = document.getElementById('nodeLayer');
  const focusPanel = document.getElementById('focusPanel');
  const panelIndex = document.getElementById('panelIndex');
  const panelTitle = document.getElementById('panelTitle');
  const panelDesc = document.getElementById('panelDesc');
  const panelMeta = document.getElementById('panelMeta');
  const panelClose = document.getElementById('panelClose');
  const moodRow = document.getElementById('moodRow');
  const modeRow = document.getElementById('modeRow');
  const spinRange = document.getElementById('spinRange');
  const pulseBtn = document.getElementById('pulseBtn');
  const readoutNode = document.getElementById('readout-node');
  const readoutYaw = document.getElementById('readout-yaw');
  const readoutSpin = document.getElementById('readout-spin');
  const canvas = document.getElementById('cosmos');
  const ctx = canvas.getContext('2d');

  // === 状态 ===
  const state = {
    yaw: 0, pitch: -0.28,
    yawVel: 0, pitchVel: 0,
    spin: 0.24,
    dragging: false,
    lastX: 0, lastY: 0,
    layout: LAYOUTS.sphere,
    layoutT: 0,
    activeIndex: -1,
    pulseWave: null,
    mouse: { x: -9999, y: -9999 }
  };

  // === 工具函数 ===
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hashNoise(x, y, t) {
    return (
      Math.sin(x * 1.7 + t * 0.6) * 0.5 +
      Math.sin(y * 2.3 - t * 0.4 + 1.7) * 0.3 +
      Math.sin((x + y) * 0.9 + t * 0.25) * 0.2
    );
  }

  // === 乱码揭示 ===
  const GLYPHS = '▚▞█▓▒░◇◈◉○●△▽/\\|<>{}[]#%&@*+=~';

  function scrambleTo(el, text, duration = 700) {
    const start = performance.now();
    function tick(now) {
      const p = clamp((now - start) / duration, 0, 1);
      const revealed = Math.floor(p * text.length);
      let out = text.slice(0, revealed);
      for (let i = revealed; i < text.length; i++) {
        out += text[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = text;
    }
    requestAnimationFrame(tick);
  }

  // === 球面节点系统 ===
  const orbs = [];

  function buildNodes() {
    const golden = Math.PI * (3 - Math.sqrt(5));
    NODES.forEach((data, i) => {
      const el = document.createElement('button');
      el.className = 'orb-node';
      el.innerHTML = `<span class="node-chip"></span><span class="node-label">${data.label}</span>`;
      el.setAttribute('aria-label', data.title);
      el.addEventListener('click', (e) => { e.stopPropagation(); focusNode(i); });
      nodeLayer.appendChild(el);

      // 基础球面坐标
      const y = 1 - (i / (NODES.length - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      const base = {
        x: Math.cos(theta) * radius,
        y,
        z: Math.sin(theta) * radius
      };

      // 轨道布局：同轴多环
      const orbitRing = i % 4;
      const orbitSlot = Math.floor(i / 4);
      const orbitAngle = (orbitSlot / 4) * Math.PI * 2 + orbitRing * 0.5;
      const orbitRadius = 0.55 + orbitRing * 0.16;
      const orbit = {
        x: Math.cos(orbitAngle) * orbitRadius,
        y: (1.5 - orbitRing) * 0.38,
        z: Math.sin(orbitAngle) * orbitRadius
      };

      // 爆发布局：伪随机外扩悬停
      const seedA = Math.sin(i * 12.9898) * 43758.5453;
      const seedB = Math.sin(i * 78.233) * 12543.2141;
      const burst = {
        x: (seedA - Math.floor(seedA) - 0.5) * 2.1,
        y: (seedB - Math.floor(seedB) - 0.5) * 1.7,
        z: base.z * 1.25
      };

      orbs.push({ el, base, orbit, burst, cur: { ...base }, scale: 1 });
    });
  }

  function targetFor(orb) {
    if (state.layout === LAYOUTS.orbit) return orb.orbit;
    if (state.layout === LAYOUTS.burst) return orb.burst;
    return orb.base;
  }

  // === 聚焦逻辑 ===
  let focusTargetYaw = null;
  let focusTargetPitch = null;

  function focusNode(i) {
    const wasActive = state.activeIndex === i;
    state.activeIndex = wasActive ? -1 : i;
    orbs.forEach((o, j) => {
      o.el.classList.toggle('active', j === i);
      o.el.classList.toggle('faded', i >= 0 && j !== i && !wasActive);
    });

    if (wasActive) {
      focusPanel.classList.remove('open');
      return;
    }

    // 弹簧推镜：将节点转到正前方
    const target = targetFor(orbs[i]);
    const targetYaw = Math.atan2(target.x, target.z);
    focusTargetYaw = targetYaw;
    focusTargetPitch = clamp(-target.y * 0.6, -0.7, 0.7);
    focusTargetPitch = -target.y * 0.45;

    const data = NODES[i];
    panelIndex.textContent = `NODE ${String(i + 1).padStart(2, '0')}`;
    scrambleTo(panelTitle, data.title, 650);
    panelDesc.textContent = data.desc;
    panelDesc.style.opacity = 0;
    requestAnimationFrame(() => {
      panelDesc.style.transition = 'opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1) 0.15s';
      panelDesc.style.opacity = 1;
    });
    panelMeta.innerHTML = data.meta.map((m) => `<span>${m}</span>`).join('');
    focusPanel.classList.add('open');
    spawnBurst(window.innerWidth * 0.72, window.innerHeight * 0.5, 26);
  }

  panelClose.addEventListener('click', () => {
    state.activeIndex = -1;
    focusPanel.classList.remove('open');
    orbs.forEach((o) => o.el.classList.remove('active', 'faded'));
  });

  // === 拖拽惯性 ===
  function bindDrag() {
    const down = (x, y) => {
      state.dragging = true;
      state.lastX = x; state.lastY = y;
      focusTargetYaw = null; focusTargetPitch = null;
      nodeLayer.classList.add('dragging');
    };
    const move = (x, y) => {
      if (!state.dragging) return;
      const dx = x - state.lastX;
      const dy = y - state.lastY;
      state.lastX = x; state.lastY = y;
      state.yawVel = dx * 0.0045;
      state.pitchVel = dy * 0.0035;
      state.yaw += state.yawVel;
      state.pitch = clamp(state.pitch + state.pitchVel, -1.1, 1.1);
    };
    const up = () => {
      state.dragging = false;
      nodeLayer.classList.remove('dragging');
    };

    nodeLayer.addEventListener('mousedown', (e) => down(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', up);
    nodeLayer.addEventListener('touchstart', (e) => down(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    window.addEventListener('touchmove', (e) => move(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    window.addEventListener('touchend', up);
  }

  // === 冲击波 ===
  function spawnShockwave(x, y) {
    const w = document.createElement('div');
    w.className = 'shockwave';
    w.style.left = x + 'px';
    w.style.top = y + 'px';
    w.style.transform = 'translate(-50%, -50%)';
    document.body.appendChild(w);
    setTimeout(() => w.remove(), 950);
  }

  pulseBtn.addEventListener('click', (e) => {
    const rect = scene.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    spawnShockwave(cx, cy);
    state.pulseWave = { x: 0, t: 0 };
    spawnBurst(cx, cy, 40);
  });

  // === 粒子系统 ===
  const particles = [];

  function initParticles() {
    for (let i = 0; i < 90; i++) {
      particles.push({
        x: Math.random(), y: Math.random(),
        vx: 0, vy: 0,
        size: 0.6 + Math.random() * 1.6,
        alpha: 0.15 + Math.random() * 0.4,
        seed: Math.random() * 100
      });
    }
  }

  function spawnBurst(x, y, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 4;
      particles.push({
        x: x / window.innerWidth, y: y / window.innerHeight,
        vx: Math.cos(a) * sp * 0.004, vy: Math.sin(a) * sp * 0.004,
        size: 1 + Math.random() * 2.4,
        alpha: 0.9, decay: true,
        seed: Math.random() * 100
      });
    }
  }

  function nodeColor() {
    return getComputedStyle(body).getPropertyValue('--node').trim() || '#9d8cff';
  }

  function drawParticles(dt, t) {
    const w = canvas.width, h = canvas.height;
    const color = nodeColor();
    ctx.clearRect(0, 0, w, h);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if (p.decay) {
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.96; p.vy *= 0.96;
        p.alpha -= 0.014;
        if (p.alpha <= 0) { particles.splice(i, 1); continue; }
      } else {
        const n = hashNoise(p.x * 6, p.y * 6, t * 0.3 + p.seed);
        p.x += Math.cos(n * Math.PI * 2) * 0.00045 + 0.00012;
        p.y += Math.sin(n * Math.PI * 2) * 0.00045;
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;
        if (p.y < -0.05) p.y = 1.05;
        if (p.y > 1.05) p.y = -0.05;
      }
      const tw = p.decay ? 1 : 0.6 + 0.4 * Math.sin(t * 2 + p.seed * 7);
      ctx.globalAlpha = p.alpha * tw;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // === 主循环：弹簧-阻尼旋转 + 节点投影 ===
  let lastTime = performance.now();

  function frame(now) {
    const dt = clamp((now - lastTime) / 16.67, 0, 3);
    const t = now / 1000;
    lastTime = now;

    // 布局形态弹簧插值
    const targetT = state.layout;
    state.layoutT = lerp(state.layoutT, targetT, 1 - Math.pow(0.92, dt));

    // 姿态：聚焦弹簧 / 惯性衰减 / 自转
    if (focusTargetYaw !== null && !state.dragging) {
      let diff = focusTargetYaw - state.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.yaw += diff * (1 - Math.pow(0.9, dt));
      state.pitch = lerp(state.pitch, focusTargetPitch, 1 - Math.pow(0.9, dt));
    } else {
      if (!state.dragging) {
        state.yawVel *= Math.pow(0.95, dt);
        state.pitchVel *= Math.pow(0.95, dt);
        state.yaw += state.yawVel * dt + state.spin * 0.0022 * dt;
        state.pitch = clamp(state.pitch + state.pitchVel * dt, -1.1, 1.1);
        state.pitch = lerp(state.pitch, -0.28, 1 - Math.pow(0.995, dt));
      }
    }

    // 冲击波波前推进
    if (state.pulseWave) {
      state.pulseWave.t += dt;
      state.pulseWave.x += 0.06 * dt;
      if (state.pulseWave.x > 2.2) state.pulseWave = null;
    }

    // 节点投影
    const rect = scene.getBoundingClientRect();
    const R = rect.width / 2;
    const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw);
    const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);

    orbs.forEach((orb, i) => {
      // 布局插值：sphere → orbit → burst
      const lt = state.layoutT;
      let tx, ty, tz;
      if (lt < 1) {
        const k = clamp(lt, 0, 1);
        tx = lerp(orb.base.x, orb.orbit.x, k);
        ty = lerp(orb.base.y, orb.orbit.y, k);
        tz = lerp(orb.base.z, orb.orbit.z, k);
      } else {
        const k = clamp(lt - 1, 0, 1);
        tx = lerp(orb.orbit.x, orb.burst.x, k);
        ty = lerp(orb.orbit.y, orb.burst.y, k);
        tz = lerp(orb.orbit.z, orb.burst.z, k);
      }

      // Y 轴旋转
      let x = tx * cy + tz * sy;
      let z = -tx * sy + tz * cy;
      // X 轴旋转
      let y2 = ty * cp - z * sp;
      let z2 = ty * sp + z * cp;

      // 深度：z2 ∈ [-1, 1]，越大越靠近观察者
      const depth = (z2 + 1) / 2;
      const px = x * R * 0.96;
      const py = y2 * R * 0.96;
      const scale = 0.55 + depth * 0.85;
      const opacity = 0.18 + depth * 0.82;

      // 呼吸微动 + 冲击波波前点亮
      const breath = 1 + 0.06 * Math.sin(t * 1.6 + i * 1.3);
      let boost = 1;
      if (state.pulseWave) {
        const d = Math.sqrt(tx * tx + ty * ty + tz * tz) / 1.35;
        const wave = Math.abs(d - state.pulseWave.x * 0.55);
        if (wave < 0.22) boost = 1 + (1 - wave / 0.22) * 1.6;
      }

      orb.cur.x = lerp(orb.cur.x, px, 1 - Math.pow(0.85, dt));
      orb.cur.y = lerp(orb.cur.y, py, 1 - Math.pow(0.85, dt));

      orb.el.style.transform =
        `translate3d(${orb.cur.x.toFixed(1)}px, ${orb.cur.y.toFixed(1)}px, ${(z2 * R * 0.5).toFixed(1)}px) scale(${(scale * breath * boost).toFixed(3)})`;
      orb.el.style.opacity = state.activeIndex >= 0 && state.activeIndex !== i ? Math.min(opacity, 0.3) : opacity;
      orb.el.style.zIndex = Math.round(depth * 100);
    });

    // HUD 遥测
    const yawDeg = ((state.yaw * 180 / Math.PI) % 360 + 360) % 360;
    readoutYaw.textContent = `YAW ${String(Math.round(yawDeg)).padStart(3, '0')}°`;
    readoutSpin.textContent = `SPIN ${(state.spin / 100).toFixed(2)}`;
    readoutNode.textContent = `NODE ${String(orbs.length).padStart(2, '0')}/16`;

    drawParticles(dt, t);
    requestAnimationFrame(frame);
  }

  // === 控制台绑定 ===
  function bindConsole() {
    moodRow.querySelectorAll('.mood-dot').forEach((dot) => {
      if (dot.dataset.mood === 'nebula') dot.classList.add('active');
      dot.addEventListener('click', () => {
        moodRow.querySelectorAll('.mood-dot').forEach((d) => d.classList.remove('active'));
        dot.classList.add('active');
        body.dataset.mood = dot.dataset.mood;
      });
    });

    modeRow.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        modeRow.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.layout = LAYOUTS[btn.dataset.layout];
        const rect = scene.getBoundingClientRect();
        spawnShockwave(rect.left + rect.width / 2, rect.top + rect.height / 2);
      });
    });

    spinRange.addEventListener('input', () => {
      state.spin = Number(spinRange.value);
    });

    window.addEventListener('mousemove', (e) => {
      state.mouse.x = e.clientX;
      state.mouse.y = e.clientY;
    });
  }

  // === 启动 ===
  function resizeCanvas() {
    canvas.width = window.innerWidth * devicePixelRatio;
    canvas.height = window.innerHeight * devicePixelRatio;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }

  function init() {
    buildNodes();
    initParticles();
    bindDrag();
    bindConsole();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const brandName = document.querySelector('.brand-name');
    setTimeout(() => scrambleTo(brandName, 'ORBIT SPHERE NAV', 900), 300);

    requestAnimationFrame(frame);
  }

  init();
})();

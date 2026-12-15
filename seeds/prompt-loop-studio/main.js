/* ============================================================
   Prompt Loop Studio — 提示词循环工作室
   种下一句提示词，观察它在循环轨道上一圈圈蜕变。
   免构建 · Vanilla JS · maintainer: EDEN
   ============================================================ */

(function () {
  'use strict';

  // === DOM Elements ===
  const fieldCanvas = document.getElementById('field-canvas');
  const loopCanvas = document.getElementById('loop-canvas');
  const stageEl = document.getElementById('stage');
  const stageEmpty = document.getElementById('stage-empty');
  const hudMode = document.getElementById('hud-mode');
  const hudLoop = document.getElementById('hud-loop');
  const hudFps = document.getElementById('hud-fps');
  const promptInput = document.getElementById('prompt-input');
  const btnRun = document.getElementById('btn-run');
  const btnPause = document.getElementById('btn-pause');
  const btnStep = document.getElementById('btn-step');
  const btnCopy = document.getElementById('btn-copy');
  const btnReset = document.getElementById('btn-reset');
  const modeGroup = document.getElementById('mode-group');
  const sliderChaos = document.getElementById('slider-chaos');
  const sliderSpeed = document.getElementById('slider-speed');
  const sliderRadius = document.getElementById('slider-radius');
  const valChaos = document.getElementById('val-chaos');
  const valSpeed = document.getElementById('val-speed');
  const valRadius = document.getElementById('val-radius');
  const themeGroup = document.getElementById('theme-group');
  const themeName = document.getElementById('theme-name');
  const ledgerList = document.getElementById('ledger-list');
  const ledgerCount = document.getElementById('ledger-count');
  const toastEl = document.getElementById('toast');

  // === State ===
  const state = {
    mode: 'refine',
    chaos: 0.4,
    speed: 1.0,
    fieldRadius: 140,
    running: false,
    loopCount: 0,
    iterations: [],      // { text, mode, index }
    loopAcc: 0,
    loopInterval: 3.2,   // 秒 / 圈（会随 speed 缩放）
    theme: 'aurora',
    palette: null
  };

  const SCRAMBLE_CHARS = '!<>-_\\/[]{}—=+*^?#________';

  // === 主题画布配色（与 CSS data-theme 对应）===
  const THEME_PALETTE = {
    aurora: { a: [138, 92, 246], b: [34, 211, 238], c: [236, 72, 153] },
    dusk: { a: [251, 146, 60], b: [244, 63, 94], c: [129, 90, 220] },
    neon: { a: [57, 255, 20], b: [0, 229, 255], c: [255, 0, 128] },
    mint: { a: [45, 212, 191], b: [96, 165, 250], c: [52, 211, 153] }
  };

  const rgba = (c, alpha) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // ============================================================
  // 变异引擎 Mutation Engine
  // 每种模式有自己的修饰词库与改写策略（纯本地、无 API）
  // ============================================================
  const MUTATION = {
    refine: {
      label: 'REFINE',
      openers: ['精确描绘', '聚焦于', '严谨刻画', '以写实笔法呈现'],
      tailors: ['去除冗余，仅保留核心意象', '构图克制，主体明确', '细节服务于意图', '一分不多，一分不少'],
      swaps: [['漂亮的', '凝练的'], ['很大的', '辽阔的'], ['好看', '耐看'], ['一些', '恰好必要的']]
    },
    drift: {
      label: 'DRIFT',
      openers: ['恍惚间', '似是而非地', '在梦的边缘', '带着一丝恍惚'],
      tailors: ['空气中有薄雾流动', '时间似乎慢了半拍', '边界微微晕开', '像隔着一层起雾的玻璃'],
      swaps: [['灯塔', '守夜的塔'], ['云海', '缓慢翻身的海'], ['暮色', '将熄未熄的光'], ['海面', '绸缎般的深色水面']]
    },
    amplify: {
      label: 'AMPLIFY',
      openers: ['极具冲击力地', '以最大张力', '毫无保留地', '戏剧性地'],
      tailors: ['体积光刺破天际', '色彩饱和到临界', '光影对比撕裂画面', '史诗级尺度与震撼透视'],
      swaps: [['漂浮', '巍然悬浮'], ['暮色', '熔金般的暮色'], ['灯塔', '刺破云层的巨塔'], ['之上', '之巅']]
    },
    diverge: {
      label: 'DIVERGE',
      openers: ['换个世界线：', '如果换一种物理：', '换一套感官：', '平行版本：'],
      tailors: ['一切都是纸雕工艺', '整个场景由微缩模型构成', '世界是一幅湿版照片', '所有物体带轻微磁悬浮'],
      swaps: [['灯塔', '天文台的圆顶'], ['云海', '静止的冰川群'], ['暮色', '永夜里的绿色极光'], ['画', '谱写']]
    }
  };

  function mutate(text, mode, chaos) {
    const bank = MUTATION[mode];
    let out = text;
    // 词组替换（chaos 越高，替换概率越大）
    for (const [from, to] of bank.swaps) {
      if (out.includes(from) && Math.random() < 0.35 + chaos * 0.5) {
        out = out.split(from).join(to);
      }
    }
    // 高混沌时随机丢弃尾部从句，模拟「突变」
    if (chaos > 0.7 && out.length > 24 && Math.random() < chaos * 0.4) {
      out = out.slice(0, Math.floor(out.length * rand(0.6, 0.9)));
    }
    // 句首注入
    if (Math.random() < 0.3 + chaos * 0.5) {
      out = pick(bank.openers) + out;
    }
    // 句尾注入（每圈都加，形成螺旋递进）
    out = out.replace(/[。，.]+$/, '') + '，' + pick(bank.tailors) + '。';
    // 防止无限膨胀：超过 72 字截断保留开头
    if (out.length > 72) out = out.slice(0, 72);
    return out;
  }

  // ============================================================
  // 环境粒子流场 Ambient Flow Field
  // ============================================================
  const Field = (() => {
    const ctx = fieldCanvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    const COUNT = 90;
    const parts = [];

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      fieldCanvas.width = W * dpr; fieldCanvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawn() {
      parts.length = 0;
      for (let i = 0; i < COUNT; i++) {
        parts.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: rand(-0.2, 0.2), vy: rand(-0.2, 0.2),
          size: rand(0.6, 2), phase: rand(0, Math.PI * 2)
        });
      }
    }

    function step(t, speed, pal) {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        // 流场：缓慢正弦风
        p.vx += Math.sin(t * 0.0002 + p.y * 0.002 + p.phase) * 0.004;
        p.vy += Math.cos(t * 0.00018 + p.x * 0.002) * 0.003;
        p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx * speed * 1.6; p.y += p.vy * speed * 1.6;
        if (p.x < -20) p.x = W + 20; if (p.x > W + 20) p.x = -20;
        if (p.y < -20) p.y = H + 20; if (p.y > H + 20) p.y = -20;
        const tw = 0.25 + 0.2 * Math.sin(t * 0.001 + p.phase);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = rgba(p.phase % 2 < 1 ? pal.a : pal.b, tw);
        ctx.fill();
      }
    }

    window.addEventListener('resize', () => { resize(); spawn(); });
    resize(); spawn();
    return { step };
  })();

  // ============================================================
  // 循环轨道舞台 Loop Orbit Stage
  // 节点 = 迭代；光标力场排斥 + 弹簧归位；点击冲击波
  // ============================================================
  const Loop = (() => {
    const ctx = loopCanvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, baseR = 150;
    const nodes = [];        // { ang, angV, ox, oy, vx, vy, born, text }
    const ringParts = [];    // 环上流动粒子
    const shocks = [];       // 冲击波
    const mouse = { x: -9999, y: -9999, in: false };

    function resize() {
      const rect = stageEl.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = rect.width; H = rect.height;
      loopCanvas.width = W * dpr; loopCanvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W / 2; cy = H / 2 + 8;
      baseR = Math.min(W, H) * 0.34;
    }

    function addNode(text) {
      const n = nodes.length;
      nodes.push({
        ang: -Math.PI / 2,               // 从顶部诞生
        angV: 0,                          // 由主循环统一驱动角度
        ox: 0, oy: 0, vx: 0, vy: 0,
        born: performance.now(),
        text
      });
      // 每次新增：环上粒子补齐
      while (ringParts.length < 40 + n * 6) {
        ringParts.push({ t: Math.random(), speed: rand(0.001, 0.003), r: rand(0.94, 1.06) });
      }
    }

    function clear() {
      nodes.length = 0;
      ringParts.length = 0;
      shocks.length = 0;
    }

    function shock(x, y) {
      shocks.push({ x, y, r: 0, life: 1 });
    }

    function step(t, dt, speed, pal) {
      ctx.clearRect(0, 0, W, H);
      const now = performance.now();

      // --- 底环轨道 ---
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(pal.b, 0.14);
      ctx.lineWidth = 1;
      ctx.stroke();
      // 呼吸内环
      const breathe = 1 + 0.02 * Math.sin(t * 0.0012);
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.82 * breathe, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(pal.a, 0.1);
      ctx.stroke();

      // --- 环上流动粒子 ---
      for (const p of ringParts) {
        p.t = (p.t + p.speed * dt * 0.06 * speed) % 1;
        const ang = p.t * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(ang) * baseR * p.r;
        const py = cy + Math.sin(ang) * baseR * p.r;
        ctx.beginPath();
        ctx.arc(px, py, 1.1, 0, Math.PI * 2);
        ctx.fillStyle = rgba(pal.b, 0.5);
        ctx.fill();
      }

      // --- 迭代节点 ---
      const n = nodes.length;
      nodes.forEach((node, i) => {
        // 沿环分布（诞生后向自己的槽位弹簧滑动）
        const targetAng = -Math.PI / 2 + (i / Math.max(n, 1)) * Math.PI * 2;
        let da = targetAng - node.ang;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        node.ang += da * (1 - Math.pow(0.001, dt)); // 帧率无关缓动

        let tx = cx + Math.cos(node.ang) * baseR;
        let ty = cy + Math.sin(node.ang) * baseR;

        // 光标力场（排斥）
        if (mouse.in) {
          const dx = tx + node.ox - mouse.x;
          const dy = ty + node.oy - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < state.fieldRadius && dist > 0.01) {
            const force = (1 - dist / state.fieldRadius) ** 2 * 3.2;
            node.vx += (dx / dist) * force;
            node.vy += (dy / dist) * force;
          }
        }

        // 冲击波推力
        for (const s of shocks) {
          const dx = tx + node.ox - s.x;
          const dy = ty + node.oy - s.y;
          const dist = Math.hypot(dx, dy);
          if (Math.abs(dist - s.r) < 34 && dist > 0.01) {
            const force = s.life * 2.4;
            node.vx += (dx / dist) * force;
            node.vy += (dy / dist) * force;
          }
        }

        // 弹簧-阻尼归位
        node.vx += -node.ox * 0.06;
        node.vy += -node.oy * 0.06;
        node.vx *= 0.86; node.vy *= 0.86;
        node.ox += node.vx; node.oy += node.vy;

        const x = tx + node.ox;
        const y = ty + node.oy;
        const age = Math.min((now - node.born) / 600, 1);
        const isLatest = i === n - 1;

        // 节点连线（与前一个相连，形成闭环）
        const prev = nodes[(i - 1 + n) % n];
        if (n > 1) {
          const px2 = cx + Math.cos(prev.ang) * baseR + prev.ox;
          const py2 = cy + Math.sin(prev.ang) * baseR + prev.oy;
          ctx.beginPath();
          ctx.moveTo(px2, py2);
          ctx.lineTo(x, y);
          ctx.strokeStyle = rgba(pal.a, isLatest ? 0.5 : 0.18);
          ctx.lineWidth = isLatest ? 1.6 : 1;
          ctx.stroke();
        }

        // 发光节点
        const size = (isLatest ? 15 : 10) * age + 2 * Math.sin(t * 0.003 + i);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 2.4);
        glow.addColorStop(0, rgba(isLatest ? pal.c : pal.a, 0.85 * age));
        glow.addColorStop(1, rgba(isLatest ? pal.c : pal.a, 0));
        ctx.beginPath();
        ctx.arc(x, y, size * 2.4, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, size * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = rgba([255, 255, 255], 0.9 * age);
        ctx.fill();

        // 序号
        ctx.font = '10px "Share Tech Mono", monospace';
        ctx.fillStyle = rgba(pal.b, 0.85 * age);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1).padStart(2, '0'), x, y + size * 0.32 + 12);
      });

      // --- 中心种子提示词（乱码呼吸） ---
      if (n > 0) {
        ctx.textAlign = 'center';
        ctx.font = '600 13px Inter, sans-serif';
        const seedText = promptInput.value.slice(0, 14) || '…';
        ctx.fillStyle = rgba([255, 255, 255], 0.35 + 0.08 * Math.sin(t * 0.002));
        ctx.fillText(seedText, cx, cy - 6);
        ctx.font = '9px "Share Tech Mono", monospace';
        ctx.fillStyle = rgba(pal.b, 0.5);
        ctx.fillText(`LOOP ${state.loopCount} · ${MUTATION[state.mode].label}`, cx, cy + 14);
      }

      // --- 冲击波 ---
      for (let i = shocks.length - 1; i >= 0; i--) {
        const s = shocks[i];
        s.r += 6.5;
        s.life -= 0.025;
        if (s.life <= 0) { shocks.splice(i, 1); continue; }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(pal.c, s.life * 0.5);
        ctx.lineWidth = 2 * s.life;
        ctx.stroke();
      }
    }

    stageEl.addEventListener('pointermove', (e) => {
      const rect = stageEl.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.in = true;
    });
    stageEl.addEventListener('pointerleave', () => { mouse.in = false; });
    stageEl.addEventListener('pointerdown', (e) => {
      const rect = stageEl.getBoundingClientRect();
      shock(e.clientX - rect.left, e.clientY - rect.top);
    });

    window.addEventListener('resize', resize);
    resize();
    return { step, addNode, clear, shock };
  })();

  // ============================================================
  // 乱码揭示 Scramble Reveal
  // ============================================================
  function scrambleReveal(el, target, duration = 700) {
    const start = performance.now();
    function frame(now) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 4);
      const reveal = Math.floor(eased * target.length);
      let out = target.slice(0, reveal);
      for (let i = reveal; i < target.length; i++) {
        out += target[i] === ' ' ? ' ' :
          SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = target;
    }
    requestAnimationFrame(frame);
  }

  // ============================================================
  // 迭代账本 Ledger
  // ============================================================
  function appendLedger(entry) {
    const placeholder = ledgerList.querySelector('.ledger-placeholder');
    if (placeholder) placeholder.remove();

    const item = document.createElement('div');
    item.className = 'ledger-item';
    item.innerHTML = `
      <span class="li-badge">LOOP <b>${String(entry.index).padStart(2, '0')}</b> · ${entry.modeLabel}</span>
      <span class="li-text"></span>
      <span class="li-tag">${new Date().toLocaleTimeString('zh-CN', { hour12: false })}</span>`;
    const textEl = item.querySelector('.li-text');
    scrambleReveal(textEl, entry.text, 800);
    item.addEventListener('click', () => {
      copyText(entry.text);
    });
    ledgerList.prepend(item);
    ledgerCount.textContent = `${state.iterations.length} ENTRIES`;
    // 滚动到顶
    ledgerList.scrollTop = 0;
  }

  // ============================================================
  // 循环运行器 Loop Runner
  // ============================================================
  function runOneLoop() {
    const seed = promptInput.value.trim() || '一枚安静的种子';
    const prev = state.iterations.length
      ? state.iterations[state.iterations.length - 1].text
      : seed;
    const text = mutate(prev, state.mode, state.chaos);
    state.loopCount += 1;
    const entry = { text, mode: state.mode, modeLabel: MUTATION[state.mode].label, index: state.loopCount };
    state.iterations.push(entry);
    Loop.addNode(text);
    appendLedger(entry);
    hudLoop.textContent = `LOOP ${state.loopCount}`;
    stageEmpty.classList.add('hidden');
    btnCopy.disabled = false;
    // 诞生冲击波（从环心扩散）
    Loop.shock(
      loopCanvas.getBoundingClientRect().width / 2,
      loopCanvas.getBoundingClientRect().height / 2
    );
  }

  function startLoop() {
    if (state.running) return;
    state.running = true;
    btnRun.innerHTML = '循环中… <span class="arrow">↻</span>';
    btnPause.disabled = false;
    btnPause.textContent = '暂停 Pause';
    if (state.loopCount === 0) runOneLoop();
    toast('循环已启动 · 每一圈都在蜕变');
  }

  function pauseLoop() {
    state.running = false;
    btnRun.innerHTML = '启动循环 <span class="arrow">↻</span>';
    btnPause.textContent = '继续 Resume';
    toast('循环已暂停');
  }

  function resetLoop() {
    state.running = false;
    state.loopCount = 0;
    state.iterations = [];
    state.loopAcc = 0;
    Loop.clear();
    ledgerList.innerHTML = '<p class="ledger-placeholder mono">// 每一次循环的蜕变都会记录在此</p>';
    ledgerCount.textContent = '0 ENTRIES';
    hudLoop.textContent = 'LOOP 0';
    stageEmpty.classList.remove('hidden');
    btnRun.innerHTML = '启动循环 <span class="arrow">↻</span>';
    btnPause.disabled = true;
    btnPause.textContent = '暂停 Pause';
    btnCopy.disabled = true;
    toast('已重置 · 等待新的种子');
  }

  // ============================================================
  // 剪贴板 & Toast
  // ============================================================
  function copyText(text) {
    const done = () => toast('已复制到剪贴板 ✓');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败'); }
    document.body.removeChild(ta);
  }

  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // ============================================================
  // UI 绑定
  // ============================================================
  btnRun.addEventListener('click', () => {
    if (state.running) pauseLoop(); else startLoop();
  });
  btnPause.addEventListener('click', pauseLoop);
  btnStep.addEventListener('click', () => { runOneLoop(); toast('单步完成一圈蜕变'); });
  btnCopy.addEventListener('click', () => {
    if (state.iterations.length) {
      copyText(state.iterations[state.iterations.length - 1].text);
    }
  });
  btnReset.addEventListener('click', resetLoop);

  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { resetLoop(); startLoop(); }
  });

  modeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg');
    if (!btn) return;
    modeGroup.querySelectorAll('.seg').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
    hudMode.textContent = `MODE·${MUTATION[state.mode].label}`;
    toast(`变异模式 → ${btn.textContent}`);
  });

  sliderChaos.addEventListener('input', () => {
    state.chaos = parseFloat(sliderChaos.value);
    valChaos.textContent = state.chaos.toFixed(2);
  });
  sliderSpeed.addEventListener('input', () => {
    state.speed = parseFloat(sliderSpeed.value);
    valSpeed.textContent = state.speed.toFixed(1) + '×';
  });
  sliderRadius.addEventListener('input', () => {
    state.fieldRadius = parseInt(sliderRadius.value, 10);
    valRadius.textContent = state.fieldRadius;
  });

  themeGroup.addEventListener('click', (e) => {
    const dot = e.target.closest('.theme-dot');
    if (!dot) return;
    themeGroup.querySelectorAll('.theme-dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    state.theme = dot.dataset.theme;
    document.body.dataset.theme = state.theme;
    themeName.textContent = state.theme.toUpperCase();
    toast(`氛围 → ${dot.title}`);
  });

  // ============================================================
  // 主循环 Main RAF Loop
  // ============================================================
  let lastT = performance.now();
  let fpsAcc = 0, fpsFrames = 0;

  function tick(now) {
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;

    // FPS 统计
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) {
      hudFps.textContent = `${Math.round(fpsFrames / fpsAcc)} FPS`;
      fpsAcc = 0; fpsFrames = 0;
    }

    // 自动循环推进
    if (state.running) {
      state.loopAcc += dt * state.speed;
      if (state.loopAcc >= state.loopInterval) {
        state.loopAcc = 0;
        runOneLoop();
      }
    }

    state.palette = THEME_PALETTE[state.theme];
    Field.step(now, state.speed, state.palette);
    Loop.step(now, dt, state.speed, state.palette);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);

  // 初始主题
  state.palette = THEME_PALETTE[state.theme];
})();

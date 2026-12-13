/* ============================================================
   Drawer Case Deck · 抽屉卡组陈列柜
   交互逻辑：抽屉开合 / 卡组扇形展开 / FLIP 飞卡 /
   3D 翻面 / 乱码揭示 / 洗牌 / 氛围配色 / 粒子与光标
   maintainer: EDEN
   ============================================================ */

// === 数据 ===
const CASES = [
  {
    name: '流体档案 Fluid',
    cards: [
      { glyph: '◍', title: '呼吸渐变', chips: ['MESH', 'LOOP'], desc: '四团流体色块以 26 秒以上的长周期彼此穿越，混合模式让每一次交汇都诞生新的色相。背景从不重复，正如没有两次相同的呼吸。' },
      { glyph: '≋', title: '噪声流场', chips: ['SIMPLEX', 'FIELD'], desc: '粒子沿噪声梯度滑行，轨迹交织成看不见的河。改变种子，整条河流便改道，一秒钟生成一片只属于此刻的星图。' },
      { glyph: '◉', title: '液态光球', chips: ['SPRING', 'GLOW'], desc: '软体光球被弹簧与阻尼牵引，点击时如水滴般颤动回弹。形变遵守物理，而不是时间轴——这是它活着的证据。' },
      { glyph: '⌁', title: '能量脉冲', chips: ['PULSE', 'WAVE'], desc: '每一次点击都向外发送一圈行进波前，途经的单元被依次推醒又缓缓入睡。冲击是瞬间的，涟漪是绵长的。' }
    ]
  },
  {
    name: '玻璃器皿 Glass',
    cards: [
      { glyph: '▤', title: '微晶抽屉', chips: ['BLUR 22', 'STROKE'], desc: 'backdrop-filter 将背后的流体世界研磨成雾，1px 发光描边勾出容器的轮廓。内容悬浮于模糊之上，像封存在树脂里的标本。' },
      { glyph: '⧉', title: '层叠面板', chips: ['DEPTH', 'Z-INDEX'], desc: '多层半透明面板按纵深排布，悬停时逐层点亮。视觉的层级即信息的层级——越重要的事物，离你越近。' },
      { glyph: '◫', title: '折射边框', chips: ['BORDER', 'LIGHT'], desc: '边框不只是边界，更是光的通道。掠过的高光沿边缘流动，模拟玻璃棱线对环境的折射。' },
      { glyph: '▨', title: '磨砂底座', chips: ['SATURATE', '1.4X'], desc: '饱和度被轻微提升，让雾化的背景重新透出色彩。模糊抹去细节，饱和还回情绪。' }
    ]
  },
  {
    name: '动效律法 Motion',
    cards: [
      { glyph: '⤳', title: '非线性曲线', chips: ['0.16,1,0.3,1'], desc: 'cubic-bezier(0.16, 1, 0.3, 1)——快速出发，漫长缓停。所有状态变化都拒绝生硬切换，抵达之前必先减速。' },
      { glyph: '⟳', title: '弹簧阻尼', chips: ['K', 'C', 'MASS'], desc: '刚度、阻尼与质量三参数决定每一次回弹的性格。调大阻尼是稳重的老者，调小阻尼是雀跃的幼兽。' },
      { glyph: '⇄', title: '错峰级联', chips: ['STAGGER', '60MS'], desc: '同类元素以 40~90ms 的间隔依次入场，像多米诺骨牌，也像雁群起飞。整齐划一属于机器，错落有致属于生命。' },
      { glyph: '↯', title: '冲击波前', chips: ['RIPPLE', 'EASE'], desc: '点击的能量以圆环形式扩散，途经元素短暂位移后归位。页面因此有了触感——你能推得动它。' }
    ]
  },
  {
    name: '字符星尘 Glyph',
    cards: [
      { glyph: '༚', title: '乱码揭示', chips: ['SCRAMBLE', 'MONO'], desc: '标题从字符雨中沉淀成形，Share Tech Mono 保证每一个乱码都来自等宽的赛博世界。解码完成的瞬间，意义抵达。' },
      { glyph: '⌘', title: '等宽脉搏', chips: ['MONO', 'RHYTHM'], desc: '等宽字体的字符宽度完全一致，令数字滚动与日志打印保持垂直的秩序感。它是终端时代的遗产。' },
      { glyph: '✦', title: '尘埃粒子', chips: ['CANVAS', 'DRIFT'], desc: '上百粒微尘在画布上缓慢漂移，靠近光标时被轻轻推开。它们不承载信息，只负责让空间显得真实。' },
      { glyph: '◐', title: '光标题字', chips: ['OUTFIT', '800'], desc: 'Outfit 以 800 字重扛起标题的仪式感，宽大的字腔与紧致的字距在此达成平衡。字即建筑。' }
    ]
  },
  {
    name: '陈列法则 Curate',
    cards: [
      { glyph: '⌖', title: '检阅台', chips: ['PODIUM', 'FLIP'], desc: '被选中的卡牌飞抵检阅台，点击翻面阅读背面铭文。一柜一台，收藏与审阅在此分离。' },
      { glyph: '⤨', title: '洗牌重组', chips: ['SHUFFLE', 'FLIP+'], desc: '一次洗牌让所有卡组以弹簧轨迹重新落位。顺序是临时的，卡池是永恒的。' },
      { glyph: '⌗', title: '氛围配色', chips: ['4', 'THEMES'], desc: '极光、熔岩、薄荷、夜幕——四种氛围一键切换整个世界的色相。背景流体、描边辉光与粒子同步迁移。' },
      { glyph: '∞', title: '留白呼吸', chips: ['SPACE', '1.6'], desc: '1.6 倍行高与克制的留白让眼睛有处可歇。密度是噪音，呼吸是信号。' }
    ]
  }
];

// === DOM 引用 ===
const el = {
  drawers: document.getElementById('drawers'),
  cabinetCount: document.getElementById('cabinet-count'),
  podium: document.getElementById('podium'),
  podiumEmpty: document.getElementById('podium-empty'),
  podiumDetail: document.getElementById('podium-detail'),
  podiumNo: document.getElementById('podium-no'),
  bigCard: document.getElementById('big-card'),
  bigGlyph: document.getElementById('big-glyph'),
  bigIndex: document.getElementById('big-index'),
  bigBackGlyph: document.getElementById('big-back-glyph'),
  bigBackIndex: document.getElementById('big-back-index'),
  infoCase: document.getElementById('info-case'),
  infoTitle: document.getElementById('info-title'),
  infoChips: document.getElementById('info-chips'),
  infoDesc: document.getElementById('info-desc'),
  btnPrev: document.getElementById('btn-prev'),
  btnNext: document.getElementById('btn-next'),
  btnReturn: document.getElementById('btn-return'),
  btnShuffle: document.getElementById('btn-shuffle'),
  btnCollapse: document.getElementById('btn-collapse'),
  themeDots: document.getElementById('theme-dots')
};

const TOTAL = CASES.reduce((n, c) => n + c.cards.length, 0);
const flatIndex = (ci, ii) => CASES.slice(0, ci).reduce((n, c) => n + c.cards.length, 0) + ii;

let openDrawer = -1;      // 当前展开的抽屉
let current = null;       // { caseIdx, itemIdx }
const state = CASES.map(() => 0); // 每个抽屉的洗牌序（恒等映射）

// === 工具 ===
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffled = (n) => {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// === 乱码揭示 ===
const GLYPPHS = '█▓▒░◇◈⌁≋◍⟐#%&@$§¤×÷≡';
function scrambleTo(node, text, speed = 34) {
  let frame = 0;
  const target = text.split('');
  clearInterval(node._scrTimer);
  node._scrTimer = setInterval(() => {
    frame++;
    const settled = Math.floor(frame / 2);
    node.textContent = target
      .map((ch, i) => (i < settled || ch === ' ') ? ch : GLYPPHS[Math.random() * GLYPPHS.length | 0])
      .join('');
    if (settled >= target.length) clearInterval(node._scrTimer);
  }, speed);
}

// === 抽屉柜构建 ===
function buildCabinet() {
  el.drawers.innerHTML = '';
  CASES.forEach((caseData, ci) => {
    const drawer = document.createElement('div');
    drawer.className = 'drawer';
    drawer.dataset.case = ci;

    const front = document.createElement('div');
    front.className = 'drawer-front';
    front.innerHTML = `
      <span class="drawer-handle"></span>
      <span class="drawer-name">${caseData.name}</span>
      <span class="drawer-meta mono">×${caseData.cards.length}</span>
      <span class="drawer-arrow">▸</span>`;

    const tray = document.createElement('div');
    tray.className = 'drawer-tray';
    const inner = document.createElement('div');
    inner.className = 'drawer-tray-inner';
    const cards = document.createElement('div');
    cards.className = 'tray-cards';
    inner.appendChild(cards);
    tray.appendChild(inner);

    front.addEventListener('click', () => toggleDrawer(ci));
    drawer.appendChild(front);
    drawer.appendChild(tray);
    el.drawers.appendChild(drawer);

    renderTrayCards(ci);
  });
  el.cabinetCount.textContent =
    `${String(CASES.length).padStart(2, '0')} CASES / ${TOTAL} CARDS`;
}

function renderTrayCards(ci) {
  const cards = el.drawers.children[ci].querySelector('.tray-cards');
  cards.innerHTML = '';
  const order = state[ci];
  order.forEach((itemIdx, pos) => {
    const card = CASES[ci].cards[itemIdx];
    const node = document.createElement('div');
    node.className = 'mini-card';
    node.style.setProperty('--d', `${(pos * 0.07 + 0.08).toFixed(2)}s`);
    node.dataset.case = ci;
    node.dataset.item = itemIdx;
    node.innerHTML = `<span class="mini-glyph">${card.glyph}</span>
                      <span class="mini-index mono">${String(flatIndex(ci, itemIdx) + 1).padStart(2, '0')}</span>`;
    node.addEventListener('click', (e) => {
      e.stopPropagation();
      pickCard(ci, itemIdx, node);
    });
    cards.appendChild(node);
  });
}

// === 抽屉开合（手风琴，同一时刻仅一屉开启） ===
function toggleDrawer(ci) {
  const willOpen = openDrawer !== ci;
  [...el.drawers.children].forEach((d, i) => d.classList.toggle('open', willOpen && i === ci));
  openDrawer = willOpen ? ci : -1;
}

// === 选卡：FLIP 飞行动画 + 检阅 ===
function pickCard(ci, ii, miniNode) {
  current = { ci, ii };
  markSelected();

  const rect = miniNode.getBoundingClientRect();
  const fly = document.createElement('div');
  fly.className = 'fly-card';
  fly.textContent = CASES[ci].cards[ii].glyph;
  Object.assign(fly.style, {
    left: `${rect.left}px`, top: `${rect.top}px`,
    width: `${rect.width}px`, height: `${rect.height}px`
  });
  document.body.appendChild(fly);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const target = el.bigCard.getBoundingClientRect();
    Object.assign(fly.style, {
      left: `${target.left}px`, top: `${target.top}px`,
      width: `${target.width}px`, height: `${target.height}px`,
      borderRadius: '18px', transform: 'rotate(8deg)'
    });
  }));
  wait(520).then(() => {
    fly.style.opacity = '0';
    fly.style.transition += ', opacity 0.3s';
    wait(300).then(() => fly.remove());
    showDetail();
  });
}

function markSelected() {
  document.querySelectorAll('.mini-card.selected')
    .forEach((n) => n.classList.remove('selected'));
  const node = el.drawers.children[current.ci]
    ?.querySelector(`.mini-card[data-item="${current.ii}"]`);
  if (node) node.classList.add('selected');
}

function showDetail() {
  const { ci, ii } = current;
  const card = CASES[ci].cards[ii];
  const no = flatIndex(ci, ii) + 1;

  el.podiumEmpty.classList.add('hidden');
  el.podiumDetail.classList.remove('hidden');
  el.podium.classList.add('active');
  // 重启入场动画
  el.podiumDetail.style.animation = 'none';
  void el.podiumDetail.offsetWidth;
  el.podiumDetail.style.animation = '';

  el.bigCard.classList.remove('flipped');
  el.bigGlyph.textContent = card.glyph;
  el.bigIndex.textContent = `NO.${String(no).padStart(2, '0')}`;
  el.bigBackGlyph.textContent = card.glyph;
  el.bigBackIndex.textContent = `${String(no).padStart(2, '0')} / ${TOTAL}`;
  el.podiumNo.textContent = `CARD ${String(no).padStart(2, '0')}`;

  el.infoCase.textContent = `CASE · ${CASES[ci].name}`;
  scrambleTo(el.infoTitle, card.title);
  el.infoChips.innerHTML = card.chips
    .map((c) => `<span class="chip">${c}</span>`).join('');
  scrambleTo(el.infoDesc, card.desc.replace(/(.{26})/g, '$1'), 12);
}

el.bigCard.addEventListener('click', () => el.bigCard.classList.toggle('flipped'));

// === 上一枚 / 下一枚（在当前抽屉的卡组内巡游） ===
function step(dir) {
  if (!current) {
    toggleDrawer(0);
    current = { ci: 0, ii: state[0][0] };
    markSelected(); showDetail(); return;
  }
  const { ci } = current;
  const order = state[ci];
  const pos = order.indexOf(current.ii);
  const nextPos = (pos + dir + order.length) % order.length;
  current = { ci, ii: order[nextPos] };
  const node = el.drawers.children[ci]
    .querySelector(`.mini-card[data-item="${current.ii}"]`);
  if (!el.drawers.children[ci].classList.contains('open')) toggleDrawer(ci);
  if (node) {
    markSelected();
    pickCard(ci, current.ii, node);
  }
}
el.btnPrev.addEventListener('click', () => step(-1));
el.btnNext.addEventListener('click', () => step(1));

// === 归还抽屉 ===
el.btnReturn.addEventListener('click', () => {
  el.podiumDetail.classList.add('hidden');
  el.podiumEmpty.classList.remove('hidden');
  el.podium.classList.remove('active');
  current = null;
  markSelected();
});

// === 洗牌：全部抽屉的卡序重排 + 弹簧级联重落 ===
el.btnShuffle.addEventListener('click', () => {
  CASES.forEach((c, ci) => {
    state[ci] = shuffled(c.cards.length);
    const drawer = el.drawers.children[ci];
    const wasOpen = drawer.classList.contains('open');
    renderTrayCards(ci);
    if (wasOpen) {
      drawer.classList.remove('open');
      wait(120).then(() => drawer.classList.add('open'));
    }
  });
});

// === 收拢所有抽屉 ===
el.btnCollapse.addEventListener('click', () => {
  [...el.drawers.children].forEach((d) => d.classList.remove('open'));
  openDrawer = -1;
});

// === 键盘：↑↓ 切换抽屉，←→ 巡游卡组，空格翻面 ===
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    const next = (openDrawer + (e.key === 'ArrowDown' ? 1 : -1) + CASES.length) % CASES.length;
    toggleDrawer(next);
  } else if (e.key === 'ArrowLeft') { step(-1); }
  else if (e.key === 'ArrowRight') { step(1); }
  else if (e.key === ' ' && current) { e.preventDefault(); el.bigCard.classList.toggle('flipped'); }
});

// === 氛围配色 ===
function setTheme(name) {
  document.documentElement.dataset.theme = name;
  document.querySelectorAll('.theme-dot')
    .forEach((d) => d.classList.toggle('active', d.dataset.theme === name));
}
el.themeDots.addEventListener('click', (e) => {
  const dot = e.target.closest('.theme-dot');
  if (dot) setTheme(dot.dataset.theme);
});

// === 点击涟漪环 ===
window.addEventListener('pointerdown', (e) => {
  const ring = document.createElement('div');
  ring.className = 'ripple-ring';
  const size = 140;
  Object.assign(ring.style, {
    left: `${e.clientX}px`, top: `${e.clientY}px`,
    width: `${size}px`, height: `${size}px`
  });
  document.body.appendChild(ring);
  ring.addEventListener('animationend', () => ring.remove());
  halo.classList.add('pressed');
});
window.addEventListener('pointerup', () => halo.classList.remove('pressed'));

// === 自定义光标：弹簧跟随 ===
const dot = document.querySelector('.cursor-dot');
const halo = document.querySelector('.cursor-halo');
const cursor = { x: innerWidth / 2, y: innerHeight / 2, hx: innerWidth / 2, hy: innerHeight / 2 };
window.addEventListener('pointermove', (e) => { cursor.x = e.clientX; cursor.y = e.clientY; });

// === 尘埃粒子流场 ===
const canvas = document.getElementById('dust');
const ctx = canvas.getContext('2d');
let dpr = Math.min(devicePixelRatio || 1, 2);
function resize() {
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
}
resize();
window.addEventListener('resize', resize);

const DUST = Array.from({ length: 90 }, () => ({
  x: Math.random() * innerWidth,
  y: Math.random() * innerHeight,
  vx: (Math.random() - 0.5) * 0.25,
  vy: (Math.random() - 0.5) * 0.25,
  r: Math.random() * 1.6 + 0.4,
  tw: Math.random() * Math.PI * 2
}));

function accentRGB() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--a2').trim();
  const m = v.match(/#(..)(..)(..)/);
  if (!m) return [125, 212, 200];
  return [1, 3, 5].map((i) => parseInt(m[i], 16));
}

// === 主循环 ===
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 16.67, 3);
  last = now;

  // 光标弹簧（halo 半临界阻尼）
  cursor.hx += (cursor.x - cursor.hx) * 0.14 * dt;
  cursor.hy += (cursor.y - cursor.hy) * 0.14 * dt;
  dot.style.transform = `translate(${cursor.x}px, ${cursor.y}px)`;
  halo.style.transform = `translate(${cursor.hx}px, ${cursor.hy}px)`;

  // 粒子漂移 + 光标避让
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const [r, g, b] = accentRGB();
  for (const p of DUST) {
    const dx = p.x - cursor.x, dy = p.y - cursor.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 16000 && d2 > 1) {
      const f = (16000 - d2) / 16000 * 0.35;
      const d = Math.sqrt(d2);
      p.vx += (dx / d) * f; p.vy += (dy / d) * f;
    }
    p.vx *= 0.985; p.vy *= 0.985;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.tw += 0.02 * dt;
    if (p.x < -10) p.x = innerWidth + 10;
    if (p.x > innerWidth + 10) p.x = -10;
    if (p.y < -10) p.y = innerHeight + 10;
    if (p.y > innerHeight + 10) p.y = -10;
    const a = 0.14 + Math.abs(Math.sin(p.tw)) * 0.3;
    ctx.beginPath();
    ctx.arc(p.x * dpr, p.y * dpr, p.r * dpr, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
    ctx.fill();
  }
  requestAnimationFrame(loop);
}

// === 启动 ===
buildCabinet();
setTheme('aurora');
scrambleTo(document.querySelector('[data-scramble]'), 'DRAWER·CASE·DECK', 46);
requestAnimationFrame(loop);

// 初始自动展开第一格抽屉，展示扇形展开仪式
wait(700).then(() => toggleDrawer(0));

/* ============================================================
   CLIP SHELF · 剪藏架 — 交互逻辑
   模块: 状态 / 渲染(FLIP) / 乱码揭示 / 拖拽重排 / 粒子流场 /
        冲击波 / 复制 / 氛围配色 / 导出
   ============================================================ */

(() => {
  'use strict';

  // === DOM Elements ===
  const grid = document.getElementById('clip-grid');
  const shelf = document.getElementById('shelf');
  const shelfHint = document.getElementById('shelf-hint');
  const input = document.getElementById('clip-input');
  const shelveBtn = document.getElementById('shelve-btn');
  const charCount = document.getElementById('char-count');
  const clipTally = document.getElementById('clip-tally');
  const exportBtn = document.getElementById('export-btn');
  const clearBtn = document.getElementById('clear-btn');
  const toast = document.getElementById('toast');
  const clock = document.getElementById('telemetry-clock');
  const canvas = document.getElementById('particle-canvas');

  // === State ===
  const STORE_KEY = 'clip-shelf:clips';
  const MOOD_KEY = 'clip-shelf:mood';
  let clips = load();
  let filterMode = 'all';
  let dragState = null;
  let uid = clips.reduce((m, c) => Math.max(m, c.id), 0) + 1;

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }
  function persist() { localStorage.setItem(STORE_KEY, JSON.stringify(clips)); }

  // === Simplex-ish 噪声（轻量伪噪声，供粒子流场） ===
  function noise2(x, y, t) {
    return (
      Math.sin(x * 1.7 + t * 0.6) * Math.cos(y * 1.3 - t * 0.4) +
      Math.sin((x + y) * 0.8 + t * 0.9) * 0.5
    ) * 0.5;
  }

  // === 粒子流场背景 ===
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  const particles = [];
  const P_COUNT = 70;

  function resizeCanvas() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  for (let i = 0; i < P_COUNT; i++) {
    particles.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      size: Math.random() * 1.8 + 0.4,
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.35 + 0.12,
    });
  }

  function particleRGB() {
    return getComputedStyle(document.body).getPropertyValue('--particle').trim() || '125,243,255';
  }

  let time = 0;
  function tickParticles() {
    time += 0.005;
    ctx.clearRect(0, 0, W, H);
    const rgb = particleRGB();
    for (const p of particles) {
      const a = noise2(p.x * 0.0016, p.y * 0.0016, time) * Math.PI * 2;
      p.x += Math.cos(a) * p.speed;
      p.y += Math.sin(a) * p.speed - 0.06;
      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10;
      if (p.y > H + 10) p.y = -10;
      const twinkle = 0.35 + Math.sin(time * 40 + p.phase) * 0.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb}, ${twinkle})`;
      ctx.fill();
    }
    requestAnimationFrame(tickParticles);
  }
  tickParticles();

  // === 乱码揭示 (Scramble Reveal) ===
  const GLYPHS = '░▒▓▮▯/=+*·<>[]{}#%&@$~';
  function scrambleReveal(el, targetText, duration = 700) {
    const start = performance.now();
    const len = targetText.length;
    function frame(now) {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const lockCount = Math.floor(eased * len);
      let out = '';
      for (let i = 0; i < len; i++) {
        const ch = targetText[i];
        if (i < lockCount || ch === '\n' || ch === ' ') out += ch;
        else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (t < 1) requestAnimationFrame(frame);
      else el.textContent = targetText;
    }
    requestAnimationFrame(frame);
  }

  // === 时间格式化 ===
  function fmtTime(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  // === 过滤 ===
  function visibleClips() {
    if (filterMode === 'pinned') return clips.filter((c) => c.pinned);
    if (filterMode === 'recent') return clips.filter((c) => Date.now() - c.ts < 1000 * 60 * 60 * 24);
    return clips;
  }

  // === FLIP 渲染 ===
  function capturePositions() {
    const map = new Map();
    grid.querySelectorAll('.clip-card').forEach((el) => {
      const r = el.getBoundingClientRect();
      map.set(el.dataset.id, { x: r.left, y: r.top });
    });
    return map;
  }

  function applyFLIP(before) {
    grid.querySelectorAll('.clip-card').forEach((el) => {
      const prev = before.get(el.dataset.id);
      if (!prev) return;
      const r = el.getBoundingClientRect();
      const dx = prev.x - r.left;
      const dy = prev.y - r.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: 'translate(0, 0)' },
        ],
        { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    });
  }

  function buildCard(clip, index) {
    const card = document.createElement('article');
    card.className = 'clip-card' + (clip.pinned ? ' pinned' : '');
    card.dataset.id = String(clip.id);
    card.draggable = false;

    const head = document.createElement('div');
    head.className = 'clip-head';
    const idx = document.createElement('span');
    idx.className = 'clip-index';
    idx.textContent = `NO.${String(index + 1).padStart(3, '0')}`;
    const pin = document.createElement('button');
    pin.className = 'clip-pin';
    pin.title = clip.pinned ? '取消置顶' : '置顶';
    pin.textContent = clip.pinned ? '📌' : '📍';
    pin.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePin(clip.id);
    });
    head.append(idx, pin);

    const body = document.createElement('p');
    body.className = 'clip-body';
    body.textContent = clip.text;

    const foot = document.createElement('div');
    foot.className = 'clip-foot';
    const timeEl = document.createElement('span');
    timeEl.className = 'clip-time';
    timeEl.textContent = fmtTime(clip.ts);
    const actions = document.createElement('div');
    actions.className = 'clip-actions';

    const copyBtn = document.createElement('button');
    copyBtn.className = 'chip-btn';
    copyBtn.title = '复制';
    copyBtn.textContent = '⧉';
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      copyClip(clip, copyBtn, card);
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'chip-btn del';
    delBtn.title = '移除';
    delBtn.textContent = '✕';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeClip(clip.id, card);
    });

    actions.append(copyBtn, delBtn);
    foot.append(timeEl, actions);
    card.append(head, body, foot);
    return card;
  }

  function render(opts = {}) {
    const before = opts.flip ? capturePositions() : null;
    const list = visibleClips();
    grid.innerHTML = '';
    const fresh = Boolean(opts.freshId);
    list.forEach((clip, i) => {
      const card = buildCard(clip, i);
      grid.appendChild(card);
      if (clip.id === opts.freshId) {
        const bodyEl = card.querySelector('.clip-body');
        scrambleReveal(bodyEl, clip.text, 760);
      }
      if (!fresh || opts.freshId === clip.id) {
        card.style.animation = 'none';
        void card.offsetWidth;
        card.style.animation = '';
      }
    });
    if (before) applyFLIP(before);
    shelfHint.classList.toggle('hidden', list.length > 0);
    clipTally.textContent = `${clips.length} CLIPS SHELVED`;
  }

  // === 收纳新剪藏 ===
  function shelve() {
    const text = input.value.trim();
    if (!text) {
      input.focus();
      composerNudge();
      return;
    }
    const clip = { id: uid++, text: text.slice(0, 280), ts: Date.now(), pinned: false };
    clips.unshift(clip);
    persist();
    input.value = '';
    syncInputMeta();
    render({ freshId: clip.id });
    spawnBurstAtComposer();
    input.focus();
  }

  function composerNudge() {
    const composer = document.getElementById('composer');
    composer.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-7px)' },
        { transform: 'translateX(6px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 380, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
    );
  }

  function spawnBurstAtComposer() {
    const rect = shelveBtn.getBoundingClientRect();
    spawnBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 10);
  }

  // === 复制 ===
  async function copyClip(clip, btn, card) {
    try {
      await navigator.clipboard.writeText(clip.text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = clip.text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    btn.classList.add('copied');
    btn.textContent = '✓';
    rippleOnCard(card, btn);
    showToast('已复制到剪贴板');
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.textContent = '⧉';
    }, 1300);
  }

  function rippleOnCard(card, anchor) {
    const rect = anchor.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const ink = document.createElement('span');
    ink.className = 'ripple-ink';
    const size = 46;
    ink.style.width = ink.style.height = size + 'px';
    ink.style.left = rect.left - cardRect.left - size / 2 + 'px';
    ink.style.top = rect.top - cardRect.top - size / 2 + 'px';
    card.appendChild(ink);
    setTimeout(() => ink.remove(), 720);
  }

  // === 移除（溶解离场 + 粒子迸散） ===
  function removeClip(id, card) {
    const rect = card.getBoundingClientRect();
    card.classList.add('leaving');
    spawnBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 14);
    setTimeout(() => {
      clips = clips.filter((c) => c.id !== id);
      persist();
      render({ flip: true });
    }, 380);
  }

  // === 置顶 ===
  function togglePin(id) {
    const clip = clips.find((c) => c.id === id);
    if (!clip) return;
    clip.pinned = !clip.pinned;
    if (clip.pinned) {
      clips = [clip, ...clips.filter((c) => c.id !== id)];
      const rect = grid.querySelector(`[data-id="${id}"]`)?.getBoundingClientRect();
      if (rect) spawnBurst(rect.left + rect.width / 2, rect.top + 20, 8);
    }
    persist();
    render({ flip: true });
  }

  // === 拖拽重排（指针驱动 + FLIP 弹簧落座） ===
  grid.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.clip-card');
    if (!card || e.target.closest('button')) return;
    const id = Number(card.dataset.id);
    dragState = {
      id, card, startX: e.clientX, startY: e.clientY,
      moved: false, placeholder: null,
    };
    card.setPointerCapture(e.pointerId);
  });

  grid.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) > 6) {
      dragState.moved = true;
      dragState.card.classList.add('dragging');
    }
    if (dragState.moved) {
      dragState.card.style.translate = `${dx}px ${dy}px`;
      dragState.card.style.rotate = `${Math.max(-6, Math.min(6, dx * 0.02))}deg`;
      highlightDropTarget(e.clientX, e.clientY);
    }
  });

  function highlightDropTarget(x, y) {
    grid.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
    const target = document.elementsFromPoint(x, y).find((el) => el.classList?.contains('clip-card') && el !== dragState.card);
    if (target) target.classList.add('drop-target');
  }

  grid.addEventListener('pointerup', (e) => {
    if (!dragState) return;
    const { card, id, moved } = dragState;
    card.style.translate = '';
    card.style.rotate = '';
    card.classList.remove('dragging');
    grid.querySelectorAll('.drop-target').forEach((el) => {
      el.classList.remove('drop-target');
      el.style.outline = '';
    });
    if (moved) {
      const target = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.classList?.contains('clip-card') && el !== card);
      if (target) {
        const targetId = Number(target.dataset.id);
        const from = clips.findIndex((c) => c.id === id);
        const to = clips.findIndex((c) => c.id === targetId);
        if (from > -1 && to > -1 && from !== to) {
          const [moved] = clips.splice(from, 1);
          clips.splice(to, 0, moved);
          persist();
        }
      }
      render({ flip: true });
    }
    dragState = null;
  });

  grid.addEventListener('pointercancel', () => {
    if (!dragState) return;
    dragState.card.style.translate = '';
    dragState.card.style.rotate = '';
    dragState.card.classList.remove('dragging');
    dragState = null;
  });

  // === 冲击波：点击架面空白 ===
  shelf.addEventListener('click', (e) => {
    if (e.target.closest('.clip-card') || e.target.closest('button')) return;
    spawnShockwave(e.clientX, e.clientY);
    nudgeAllClips(e.clientX, e.clientY);
  });

  function spawnShockwave(x, y) {
    const ring = document.createElement('div');
    ring.className = 'shockwave';
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 920);
  }

  function nudgeAllClips(originX, originY) {
    grid.querySelectorAll('.clip-card').forEach((card) => {
      const r = card.getBoundingClientRect();
      const cx = r.left + r.width / 2 - originX;
      const cy = r.top + r.height / 2 - originY;
      const dist = Math.max(Math.hypot(cx, cy), 1);
      const force = Math.min(2600 / (dist * dist), 0.55);
      const ang = Math.atan2(cy, cx);
      card.animate(
        [
          { transform: 'translate(0,0)' },
          { transform: `translate(${Math.cos(ang) * force * 60}px, ${Math.sin(ang) * force * 60}px) rotate(${(Math.random() - 0.5) * 8 * force}deg)` },
          { transform: 'translate(0,0)' },
        ],
        { duration: 720, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    });
  }

  // === 迸散粒子（DOM 火花） ===
  function spawnBurst(x, y, count) {
    const rgb = particleRGB();
    for (let i = 0; i < count; i++) {
      const spark = document.createElement('span');
      const size = Math.random() * 5 + 2;
      spark.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${size}px;height:${size}px;border-radius:50%;background:rgba(${rgb},${0.6 + Math.random() * 0.4});pointer-events:none;z-index:50;`;
      document.body.appendChild(spark);
      const ang = Math.random() * Math.PI * 2;
      const vel = 60 + Math.random() * 140;
      spark.animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          { transform: `translate(${Math.cos(ang) * vel}px, ${Math.sin(ang) * vel + 50}px) scale(0)`, opacity: 0 },
        ],
        { duration: 640 + Math.random() * 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      ).onfinish = () => spark.remove();
    }
  }

  // === 输入舱行为 ===
  function syncInputMeta() {
    charCount.textContent = `${input.value.length} / 280`;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  }
  input.addEventListener('input', syncInputMeta);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      shelve();
    }
  });
  shelveBtn.addEventListener('click', shelve);

  // === 过滤轨道 ===
  document.querySelectorAll('.rail-btn[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.rail-btn[data-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      filterMode = btn.dataset.filter;
      render({ flip: true });
    });
  });

  // === 导出 / 清空 ===
  exportBtn.addEventListener('click', () => {
    if (clips.length === 0) { showToast('架子上没有可导出的剪藏'); return; }
    const md = ['# Clip Shelf 剪藏导出', `> ${new Date().toLocaleString()} · ${clips.length} clips`, '']
      .concat(clips.map((c) => `- [${fmtTime(c.ts)}]${c.pinned ? ' 📌' : ''} ${c.text.replace(/\n/g, ' ')}`))
      .join('\n');
    const blob = new Blob([md], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'clip-shelf.md';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('已导出 Markdown');
  });

  clearBtn.addEventListener('click', () => {
    if (clips.length === 0) return;
    const rect = shelf.getBoundingClientRect();
    spawnBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 22);
    clips = [];
    persist();
    render({ flip: true });
    showToast('剪藏架已清空');
  });

  // === Toast ===
  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  }

  // === 氛围配色 ===
  const moodBtns = document.querySelectorAll('.mood-btn');
  function setMood(mood, announce) {
    document.body.dataset.mood = mood;
    localStorage.setItem(MOOD_KEY, mood);
    moodBtns.forEach((b) => b.classList.toggle('active', b.dataset.mood === mood));
    if (announce) showToast(`氛围切换 · ${mood.toUpperCase()}`);
  }
  moodBtns.forEach((btn) => {
    btn.addEventListener('click', () => setMood(btn.dataset.mood, true));
  });
  const savedMood = localStorage.getItem(MOOD_KEY);
  if (savedMood) setMood(savedMood, false);
  else setMood('aurora', false);

  // === 遥测时钟 ===
  function tickClock() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    clock.textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  setInterval(tickClock, 1000);
  tickClock();

  // === 初始化 ===
  render({ freshId: null });
  scrambleReveal(document.querySelector('.app-title'), 'CLIP SHELF', 900);
})();

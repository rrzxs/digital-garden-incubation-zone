/* ============================================================
   QUOTE DISTILLER · 语录蒸馏器 — 交互逻辑
   模块: 状态 / 蒸馏引擎(句子切分+评分) / 沸腾序列 / 乱码揭示 /
         粒子流场 / 冲击波涟漪 / 典藏架(localStorage) / 氛围配色
   ============================================================ */

(() => {
  'use strict';

  // === DOM Elements ===
  const input = document.getElementById('raw-input');
  const charCount = document.getElementById('char-count');
  const distillBtn = document.getElementById('distill-btn');
  const seedChips = document.getElementById('seed-chips');
  const retort = document.getElementById('retort');
  const retortLiquid = document.getElementById('retort-liquid');
  const retortBubbles = document.getElementById('retort-bubbles');
  const retortProgress = document.getElementById('retort-progress');
  const retortReadout = document.getElementById('retort-readout');
  const essence = document.getElementById('essence');
  const essenceBatch = document.getElementById('essence-batch');
  const essencePurity = document.getElementById('essence-purity');
  const essenceQuote = document.getElementById('essence-quote');
  const essenceSource = document.getElementById('essence-source');
  const reDistillBtn = document.getElementById('re-distill-btn');
  const copyBtn = document.getElementById('copy-btn');
  const archiveBtn = document.getElementById('archive-btn');
  const quoteGrid = document.getElementById('quote-grid');
  const archiveTally = document.getElementById('archive-tally');
  const clearBtn = document.getElementById('clear-btn');
  const toast = document.getElementById('toast');
  const clock = document.getElementById('telemetry-clock');
  const canvas = document.getElementById('particle-canvas');

  // === State ===
  const STORE_KEY = 'quote-distiller:bottles';
  const MOOD_KEY = 'quote-distiller:mood';
  let bottles = loadBottles();
  let batchNo = bottles.reduce((m, b) => Math.max(m, b.batch), 0);
  let lastRaw = '';
  let lastPools = [];
  let lastPick = -1;
  let distilling = false;
  let toastTimer = null;

  function loadBottles() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }
  function persist() { localStorage.setItem(STORE_KEY, JSON.stringify(bottles)); }

  // === 内置语料 ===
  const SEED_CORPUS = {
    ocean: '海是那种永远读不完的书。潮水每天来两次，带走一些沙，又还回一些贝壳。老渔民说，海没有记忆，可我见过它在月光下反复描摹同一道海岸线。我们都是海边的旅人，捡起一枚螺，就以为听见了整个深蓝的心跳。其实浪花从未许诺过什么，它只是不停地抵达，又不停地告别。',
    star: '城市熄灯之后，星星才敢出来排队。小时候我以为光是挤出来的，后来才知道，光是留出来的。天文学家说我们看到的星光都是很久以前的信，跨越亿万公里才落进眼睛。所以别急着回复夜空，先把此刻的自己照亮。黑暗并不吞噬什么，它只是让微小的火种学会了呼吸。',
    city: '地铁在早晨六点吞下一整座城市的哈欠。每个人握着一杯咖啡，像握着自己的小小的太阳。写字楼的玻璃幕墙上，云走得很慢，比deadline慢，比房租慢，比一句没说出口的喜欢更慢。我们搬运时间，也被时间搬运。可黄昏时分天光斜进巷口，所有人都慢了下来——那一刻，城市终于像家。'
  };

  // === 蒸馏引擎：句子切分 + 评分 ===
  const ESSENCE_WORDS = ['光', '海', '星', '梦', '心', '时', '爱', '家', '夜', '风', '书', '路', '自己', '时间', '世界', '记住', '抵达', '告别', '呼吸', '亮'];

  function splitSentences(text) {
    return text
      .replace(/\s+/g, ' ')
      .split(/(?<=[。！？；!?;])/)
      .map((s) => s.trim().replace(/^[，,、\s]+/, ''))
      .filter((s) => s.length >= 6);
  }

  function scoreSentence(s) {
    let score = 40;
    // 长度：14~28 字最浓
    if (s.length >= 14 && s.length <= 28) score += 26;
    else if (s.length > 28 && s.length <= 40) score += 12;
    else if (s.length < 10) score -= 10;
    // 精华词加成
    for (const w of ESSENCE_WORDS) if (s.includes(w)) score += 5;
    // 修辞结构加成
    if (/[，；].*[，；]/.test(s)) score += 6; // 复句节奏
    if (/(只是|其实|所以|可是|后来|直到|因为)/.test(s)) score += 5;
    if (/[0-9０-９]/.test(s)) score += 3;
    if (/[「」『』"'"]/.test(s)) score += 3;
    // 惩罚：罗列感 / 纯短句
    if (s.length > 48) score -= 8;
    // 随机扰动让"再蒸馏"有变化
    score += Math.random() * 9 - 4.5;
    return score;
  }

  function distill(text) {
    const pools = splitSentences(text);
    if (!pools.length) return null;
    const ranked = pools
      .map((s, i) => ({ s, i, score: scoreSentence(s) }))
      .sort((a, b) => b.score - a.score);
    const pick = ranked[Math.floor(Math.pow(Math.random(), 1.6) * Math.min(3, ranked.length))];
    const purity = Math.min(99.9, Math.max(60, pick.score + 30 + Math.random() * 6));
    return { pools, quote: pick.s.trim(), purity };
  }

  // === 乱码揭示 (Scramble Reveal) ===
  const GLYPHS = '░▒▓▮▯/=+*·<>[]{}#%&@$~';
  function scrambleReveal(el, targetText, duration = 800) {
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

  // === 粒子流场背景（含蒸汽与冲击波） ===
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  const particles = [];
  const P_COUNT = 70;
  const steam = [];   // 蒸馏时上升的蒸汽粒子
  const shocks = [];  // 点击冲击波环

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

  function noise2(x, y, t) {
    return (
      Math.sin(x * 1.7 + t * 0.6) * Math.cos(y * 1.3 - t * 0.4) +
      Math.sin((x + y) * 0.8 + t * 0.9) * 0.5
    ) * 0.5;
  }

  function particleRGB() {
    return getComputedStyle(document.body).getPropertyValue('--particle').trim() || '125,243,255';
  }

  function spawnSteam(x, y) {
    for (let i = 0; i < 3; i++) {
      steam.push({
        x: x + (Math.random() - 0.5) * 26,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 0.5,
        vy: -(Math.random() * 1.1 + 0.55),
        size: Math.random() * 2.6 + 1.2,
        life: 1,
        decay: Math.random() * 0.008 + 0.006,
      });
    }
    if (steam.length > 320) steam.splice(0, steam.length - 320);
  }

  function spawnShock(x, y) {
    shocks.push({ x, y, r: 4, max: 200 + Math.random() * 120, alpha: 0.55 });
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * 2.4 + 0.8;
      steam.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        size: Math.random() * 2 + 1,
        life: 1, decay: 0.02,
      });
    }
  }

  let time = 0;
  function tickParticles() {
    time += 0.005;
    ctx.clearRect(0, 0, W, H);
    const rgb = particleRGB();

    // 流场星尘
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

    // 蒸汽
    for (let i = steam.length - 1; i >= 0; i--) {
      const s = steam[i];
      s.x += s.vx + Math.sin(time * 30 + s.y * 0.02) * 0.3;
      s.y += s.vy;
      s.life -= s.decay;
      if (s.life <= 0) { steam.splice(i, 1); continue; }
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.5 + s.life * 0.7), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb}, ${s.life * 0.5})`;
      ctx.fill();
    }

    // 冲击波环
    for (let i = shocks.length - 1; i >= 0; i--) {
      const w = shocks[i];
      w.r += (w.max - w.r) * 0.09 + 1.2;
      w.alpha *= 0.955;
      if (w.alpha < 0.015 || w.r > w.max) { shocks.splice(i, 1); continue; }
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, ${w.alpha})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    requestAnimationFrame(tickParticles);
  }
  tickParticles();

  // === 蒸馏沸腾序列 ===
  const BOIL_GLYPHS = '·˚∴∵～≈◌◦＊';
  function runDistill() {
    const raw = input.value.trim();
    if (!raw) { showToast('先投入一些原料文字吧'); input.focus(); return; }
    if (distilling) return;
    distilling = true;
    distillBtn.classList.add('distilling');
    distillBtn.querySelector('.distill-label').textContent = '蒸馏中…';

    const result = distill(raw);
    lastRaw = raw;
    lastPools = result ? result.pools : [];
    lastPick = -1;

    // 1) 原液注入 + 沸腾
    retort.classList.add('boiling');
    essence.hidden = true;
    const preview = raw.length > 220 ? raw.slice(0, 220) + '…' : raw;
    retortLiquid.textContent = preview;
    scrambleReveal(retortLiquid, preview, 900);

    const rect = retort.getBoundingClientRect();
    const steamX = rect.left + rect.width / 2;
    const steamY = rect.top + 12;

    const DURATION = 2600;
    const start = performance.now();
    const bubbleTimer = setInterval(() => {
      // 釜内气泡
      const b = document.createElement('span');
      b.className = 'retort-bubble';
      const size = 4 + Math.random() * 9;
      b.style.width = b.style.height = size + 'px';
      b.style.left = Math.random() * 92 + 2 + '%';
      b.style.setProperty('--dur', (1.2 + Math.random() * 1.4) + 's');
      retortBubbles.appendChild(b);
      setTimeout(() => b.remove(), 2800);
      // 蒸汽粒子
      spawnSteam(steamX + (Math.random() - 0.5) * rect.width * 0.7, steamY);
    }, 70);

    function boilFrame(now) {
      const t = Math.min((now - start) / DURATION, 1);
      retortProgress.style.width = (t * 100).toFixed(1) + '%';
      const temp = Math.round(24 + t * 78);
      retortReadout.textContent = `TEMP ${temp}°C · ${Math.round(t * 100)}% DISTILLED`;
      // 沸腾抖动字符
      if (t < 1 && Math.random() < 0.45) {
        const chars = retortLiquid.textContent.split('');
        const idx = (Math.random() * chars.length) | 0;
        if (chars[idx] && chars[idx] !== ' ' && chars[idx] !== '\n') {
          chars[idx] = BOIL_GLYPHS[(Math.random() * BOIL_GLYPHS.length) | 0];
          retortLiquid.textContent = chars.join('');
        }
      }
      if (t < 1) requestAnimationFrame(boilFrame);
      else finishDistill(result);
    }
    requestAnimationFrame(boilFrame);

    function finishDistill(res) {
      clearInterval(bubbleTimer);
      retort.classList.remove('boiling');
      retortProgress.style.width = '0%';
      retortReadout.textContent = 'CONDENSED · 蒸馏完成';
      setTimeout(() => { retortReadout.textContent = 'AWAITING RAW MATERIAL'; }, 2400);

      if (!res) {
        showToast('原料太稀薄，蒸馏不出精华');
        distilling = false;
        resetBtn();
        return;
      }
      batchNo += 1;
      lastPick = res.quote;
      essence.hidden = false;
      essence.style.animation = 'none';
      void essence.offsetWidth;
      essence.style.animation = '';
      essenceBatch.textContent = `BATCH NO.${String(batchNo).padStart(3, '0')}`;
      essencePurity.textContent = `PURITY ${res.purity.toFixed(1)}%`;
      essenceSource.textContent = `FROM RAW · ${raw.length} CHARS · ${lastPools.length} SENTENCES`;
      scrambleReveal(essenceQuote, `「 ${res.quote} 」`, 1000);
      essence.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      spawnShock(rect.left + rect.width / 2, rect.top + rect.height / 2);
      distilling = false;
      resetBtn();
    }

    function resetBtn() {
      distillBtn.classList.remove('distilling');
      distillBtn.querySelector('.distill-label').textContent = '开始蒸馏';
    }
  }

  // === 再蒸馏：换一句 ===
  function reDistill() {
    if (!lastPools.length) { runDistill(); return; }
    const candidates = lastPools.filter((s) => s !== lastPick);
    const pool = candidates.length ? candidates : lastPools;
    const quote = pool[(Math.random() * pool.length) | 0];
    batchNo += 1;
    lastPick = quote;
    essence.hidden = false;
    essenceBatch.textContent = `BATCH NO.${String(batchNo).padStart(3, '0')}`;
    const purity = Math.min(99.9, 70 + Math.random() * 28);
    essencePurity.textContent = `PURITY ${purity.toFixed(1)}%`;
    scrambleReveal(essenceQuote, `「 ${quote} 」`, 800);
    const rect = essence.getBoundingClientRect();
    spawnShock(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  // === 典藏架 ===
  function fmtTime(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function buildCard(item) {
    const card = document.createElement('article');
    card.className = 'quote-card';
    card.style.animationDelay = Math.min(bottles.indexOf(item) * 0.05, 0.4) + 's';

    const top = document.createElement('div');
    top.className = 'quote-card-top';
    const batch = document.createElement('span');
    batch.className = 'quote-batch';
    batch.textContent = `NO.${String(item.batch).padStart(3, '0')}`;
    const del = document.createElement('button');
    del.className = 'quote-del';
    del.title = '打碎这瓶精华';
    del.textContent = '✕';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      const rect = card.getBoundingClientRect();
      spawnShock(rect.left + rect.width / 2, rect.top + rect.height / 2);
      card.style.transition = 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
      card.style.opacity = '0';
      card.style.transform = 'scale(0.85) translateY(8px)';
      card.style.filter = 'blur(6px)';
      setTimeout(() => {
        bottles = bottles.filter((b) => b.id !== item.id);
        persist();
        renderArchive();
      }, 380);
    });
    top.append(batch, del);

    const body = document.createElement('p');
    body.className = 'quote-body';
    scrambleReveal(body, item.quote, 600 + Math.random() * 300);

    const foot = document.createElement('div');
    foot.className = 'quote-card-foot';
    const timeEl = document.createElement('span');
    timeEl.className = 'quote-time';
    timeEl.textContent = fmtTime(item.ts);
    const copyMini = document.createElement('button');
    copyMini.className = 'chip-btn quote-copy';
    copyMini.textContent = '⧉ 复制';
    copyMini.addEventListener('click', (e) => {
      e.stopPropagation();
      copyText(item.quote);
    });
    foot.append(timeEl, copyMini);

    card.append(top, body, foot);
    return card;
  }

  function renderArchive() {
    quoteGrid.innerHTML = '';
    const hint = document.getElementById('archive-hint');
    if (!bottles.length) { hint.classList.remove('hidden'); }
    else {
      hint.classList.add('hidden');
      bottles.forEach((item) => quoteGrid.appendChild(buildCard(item)));
    }
    archiveTally.textContent = `${bottles.length} BOTTLED`;
  }

  function archiveEssence() {
    if (essence.hidden || !lastPick) { showToast('先蒸馏出一句精华'); return; }
    bottles.unshift({
      id: Date.now(),
      batch: batchNo,
      quote: `「 ${lastPick} 」`,
      ts: Date.now(),
    });
    persist();
    renderArchive();
    const rect = quoteGrid.getBoundingClientRect();
    spawnShock(rect.left + rect.width / 2, rect.top + Math.min(rect.height, 120));
    showToast('已收入典藏架');
  }

  // === 剪贴板 ===
  function copyText(text) {
    const done = () => showToast('已复制到剪贴板');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* noop */ }
    ta.remove();
    done();
  }

  // === Toast ===
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  }

  // === 氛围配色 ===
  const moodBtns = document.querySelectorAll('.mood-btn');
  function setMood(mood) {
    document.body.dataset.mood = mood;
    localStorage.setItem(MOOD_KEY, mood);
    moodBtns.forEach((b) => b.classList.toggle('active', b.dataset.mood === mood));
  }
  moodBtns.forEach((b) => b.addEventListener('click', () => setMood(b.dataset.mood)));
  const savedMood = localStorage.getItem(MOOD_KEY);
  if (savedMood && document.body.dataset.mood !== undefined) setMood(savedMood);
  else moodBtns[0].classList.add('active');

  // === 时钟 ===
  function tickClock() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    clock.textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  setInterval(tickClock, 1000);
  tickClock();

  // === 标题乱码揭示 ===
  const titleEl = document.querySelector('.app-title');
  if (titleEl) scrambleReveal(titleEl, titleEl.dataset.scramble || titleEl.textContent, 900);
  const archiveTitle = document.querySelector('.archive-title');
  if (archiveTitle) {
    setTimeout(() => scrambleReveal(archiveTitle, archiveTitle.dataset.scramble || archiveTitle.textContent, 700), 500);
  }

  // === 事件绑定 ===
  distillBtn.addEventListener('click', runDistill);
  reDistillBtn.addEventListener('click', reDistill);
  archiveBtn.addEventListener('click', archiveEssence);
  copyBtn.addEventListener('click', () => copyText(essenceQuote.textContent));

  clearBtn.addEventListener('click', () => {
    if (!bottles.length) return;
    bottles = [];
    persist();
    renderArchive();
    spawnShock(window.innerWidth / 2, window.innerHeight / 2);
    showToast('典藏架已清空');
  });

  seedChips.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-seed]');
    if (!btn) return;
    input.value = SEED_CORPUS[btn.dataset.seed] || '';
    input.dispatchEvent(new Event('input'));
    runDistill();
  });

  input.addEventListener('input', () => {
    charCount.textContent = `${input.value.length} / 2000`;
  });

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); runDistill(); return; }
    if (e.key === 'r' && !e.metaKey && !e.ctrlKey && document.activeElement !== input && !essence.hidden) {
      reDistill();
    }
  });

  // 点击任意空白处：冲击波涟漪
  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, textarea, a')) return;
    spawnShock(e.clientX, e.clientY);
  });

  // 初始渲染
  charCount.textContent = `0 / 2000`;
  renderArchive();
})();

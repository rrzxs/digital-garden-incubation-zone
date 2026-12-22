/* ============================================================
   Toon Chess Arena — 卡通棋斗场
   完整规则引擎（易位/吃过路兵/升变/将杀）+ 贪心 AI +
   弹簧动效 / 捕获星尘 / 乱码揭示 / 4 氛围配色
   ============================================================ */
(function () {
  'use strict';

  // === 常量 ===
  const GLYPH = {
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
  };
  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
  const BURST_GLYPHS = ['✦', '✧', '★', '✸', '✺', '❋'];
  const MOODS = ['candy', 'mint', 'night', 'lava'];

  // === DOM Elements ===
  const boardEl = document.getElementById('board');
  const boardWrap = document.getElementById('boardWrap');
  const fxLayer = document.getElementById('fxLayer');
  const turnChip = document.getElementById('turnChip');
  const turnDot = document.getElementById('turnDot');
  const turnLabel = document.getElementById('turnLabel');
  const trayWhite = document.getElementById('trayWhite');
  const trayBlack = document.getElementById('trayBlack');
  const scoreLine = document.getElementById('scoreLine');
  const moveLog = document.getElementById('moveLog');
  const promoPop = document.getElementById('promoPop');
  const promoRow = document.getElementById('promoRow');
  const gameoverVeil = document.getElementById('gameoverVeil');
  const gameoverEmoji = document.getElementById('gameoverEmoji');
  const gameoverTitle = document.getElementById('gameoverTitle');
  const gameoverSub = document.getElementById('gameoverSub');

  // === 游戏状态 ===
  // board: 64 长数组，索引 0 = a8 ... 63 = h1；元素 null 或 {t:'p', c:'w', id}
  let board = [];
  let turn = 'w';
  let castling = { wk: true, wq: true, bk: true, bq: true };
  let enPassant = -1; // 可被吃过路兵的目标格
  let halfmove = 0;
  let history = [];   // {san, snapshot}
  let selected = -1;
  let legalCache = [];
  let gameOver = false;
  let pieceSeq = 0;
  let aiThinking = false;

  // === 工具函数 ===
  const rc = (i) => [Math.floor(i / 8), i % 8];
  const idx = (r, c) => r * 8 + c;
  const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const isColor = (cell, color) => cell && cell.c === color;
  const other = (c) => (c === 'w' ? 'b' : 'w');

  function initialBoard() {
    const b = new Array(64).fill(null);
    const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let c = 0; c < 8; c++) {
      b[idx(0, c)] = { t: back[c], c: 'b', id: ++pieceSeq };
      b[idx(1, c)] = { t: 'p', c: 'b', id: ++pieceSeq };
      b[idx(6, c)] = { t: 'p', c: 'w', id: ++pieceSeq };
      b[idx(7, c)] = { t: back[c], c: 'w', id: ++pieceSeq };
    }
    return b;
  }

  function cloneState() {
    return {
      board: board.map((x) => (x ? { ...x } : null)),
      turn, castling: { ...castling }, enPassant, halfmove
    };
  }

  function restoreState(s) {
    board = s.board.map((x) => (x ? { ...x } : null));
    turn = s.turn;
    castling = { ...s.castling };
    enPassant = s.enPassant;
    halfmove = s.halfmove;
  }

  // === 走法生成 ===
  function pseudoMoves(sq, state) {
    const st = state || { board, castling, enPassant };
    const piece = st.board[sq];
    if (!piece) return [];
    const [r, c] = rc(sq);
    const moves = [];
    const push = (to, flags) => moves.push({ from: sq, to, ...flags });

    const slide = (dr, dc) => {
      let rr = r + dr, cc = c + dc;
      while (inBounds(rr, cc)) {
        const target = st.board[idx(rr, cc)];
        if (!target) push(idx(rr, cc));
        else {
          if (target.c !== piece.c) push(idx(rr, cc));
          break;
        }
        rr += dr; cc += dc;
      }
    };

    if (piece.t === 'p') {
      const dir = piece.c === 'w' ? -1 : 1;
      const startRow = piece.c === 'w' ? 6 : 1;
      if (inBounds(r + dir, c) && !st.board[idx(r + dir, c)]) {
        push(idx(r + dir, c));
        if (r === startRow && !st.board[idx(r + 2 * dir, c)]) push(idx(r + 2 * dir, c));
      }
      for (const dc of [-1, 1]) {
        const rr = r + dir, cc = c + dc;
        if (!inBounds(rr, cc)) continue;
        const target = st.board[idx(rr, cc)];
        if (target && target.c !== piece.c) push(idx(rr, cc));
        else if (idx(rr, cc) === st.enPassant) push(idx(rr, cc), { ep: true });
      }
    } else if (piece.t === 'n') {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        const rr = r + dr, cc = c + dc;
        if (!inBounds(rr, cc)) continue;
        const target = st.board[idx(rr, cc)];
        if (!target || target.c !== piece.c) push(idx(rr, cc));
      }
    } else if (piece.t === 'k') {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (!inBounds(rr, cc)) continue;
        const target = st.board[idx(rr, cc)];
        if (!target || target.c !== piece.c) push(idx(rr, cc));
      }
      // 易位
      const homeRow = piece.c === 'w' ? 7 : 0;
      const kSide = piece.c === 'w' ? st.castling.wk : st.castling.bk;
      const qSide = piece.c === 'w' ? st.castling.wq : st.castling.bq;
      if (r === homeRow && c === 4 && !attacked(idx(homeRow, 4), other(piece.c), st)) {
        if (kSide && !st.board[idx(homeRow,5)] && !st.board[idx(homeRow,6)]
          && !attacked(idx(homeRow, 5), other(piece.c), st)) {
          push(idx(homeRow, 6), { castle: 'k' });
        }
        if (qSide && !st.board[idx(homeRow,3)] && !st.board[idx(homeRow,2)] && !st.board[idx(homeRow,1)]
          && !attacked(idx(homeRow, 3), other(piece.c), st)) {
          push(idx(homeRow, 2), { castle: 'q' });
        }
      }
    } else {
      const dirs = piece.t === 'r'
        ? [[-1,0],[1,0],[0,-1],[0,1]]
        : piece.t === 'b'
          ? [[-1,-1],[-1,1],[1,-1],[1,1]]
          : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
      dirs.forEach(([dr, dc]) => slide(dr, dc));
    }
    return moves;
  }

  function attacked(sq, byColor, state) {
    const st = state || { board, castling, enPassant };
    for (let i = 0; i < 64; i++) {
      const p = st.board[i];
      if (!p || p.c !== byColor || p.t === 'k') continue;
      const ms = pseudoMoves(i, st);
      if (ms.some((m) => m.to === sq)) return true;
    }
    // 王的贴脸攻击
    const [r, c] = rc(sq);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (inBounds(rr, cc)) {
        const p = st.board[idx(rr, cc)];
        if (p && p.c === byColor && p.t === 'k') return true;
      }
    }
    return false;
  }

  function kingSquare(color, state) {
    const st = state || { board };
    for (let i = 0; i < 64; i++) {
      if (st.board[i] && st.board[i].t === 'k' && st.board[i].c === color) return i;
    }
    return -1;
  }

  function inCheck(color, state) {
    return attacked(kingSquare(color, state), other(color), state);
  }

  // 应用走法到状态（原地修改）
  function applyMove(m, state) {
    const st = state;
    const piece = st.board[m.from];
    const captured = m.ep ? st.board[m.to + (piece.c === 'w' ? 8 : -8)] : st.board[m.to];
    st.board[m.to] = piece;
    st.board[m.from] = null;
    if (m.ep) st.board[m.to + (piece.c === 'w' ? 8 : -8)] = null;

    if (m.castle === 'k') {
      const row = rc(m.to)[0];
      st.board[idx(row, 5)] = st.board[idx(row, 7)];
      st.board[idx(row, 7)] = null;
    } else if (m.castle === 'q') {
      const row = rc(m.to)[0];
      st.board[idx(row, 3)] = st.board[idx(row, 0)];
      st.board[idx(row, 0)] = null;
    }

    // 升变
    let promoted = null;
    if (piece.t === 'p' && (rc(m.to)[0] === 0 || rc(m.to)[0] === 7)) {
      promoted = m.promo || 'q';
      st.board[m.to] = { ...piece, t: promoted };
    }

    // 易位权与过路兵标记
    if (piece.t === 'k') {
      if (piece.c === 'w') { st.castling.wk = false; st.castling.wq = false; }
      else { st.castling.bk = false; st.castling.bq = false; }
    }
    if (piece.t === 'r') {
      if (m.from === idx(7, 0)) st.castling.wq = false;
      if (m.from === idx(7, 7)) st.castling.wk = false;
      if (m.from === idx(0, 0)) st.castling.bq = false;
      if (m.from === idx(0, 7)) st.castling.bk = false;
    }
    if (m.to === idx(7, 0)) st.castling.wq = false;
    if (m.to === idx(7, 7)) st.castling.wk = false;
    if (m.to === idx(0, 0)) st.castling.bq = false;
    if (m.to === idx(0, 7)) st.castling.bk = false;

    st.enPassant = piece.t === 'p' && Math.abs(rc(m.to)[0] - rc(m.from)[0]) === 2
      ? (m.from + m.to) / 2 : -1;
    st.turn = other(st.turn);
    return { captured, promoted };
  }

  function legalMoves(color, state) {
    const st = state || { board, castling, enPassant, turn };
    const results = [];
    for (let i = 0; i < 64; i++) {
      const p = st.board[i];
      if (!p || p.c !== (color || st.turn)) continue;
      for (const m of pseudoMoves(i, st)) {
        const probe = {
          board: st.board.map((x) => (x ? { ...x } : null)),
          castling: { ...st.castling }, enPassant: st.enPassant
        };
        applyMove(m, probe);
        if (!inCheck(p.c, probe)) results.push(m);
      }
    }
    return results;
  }

  // === SAN 记谱（简化版） ===
  function toSAN(m, stateBefore) {
    const piece = stateBefore.board[m.from];
    if (!piece) return '';
    const files = 'abcdefgh';
    const dest = files[rc(m.to)[1]] + (8 - rc(m.to)[0]);
    if (m.castle === 'k') return 'O-O';
    if (m.castle === 'q') return 'O-O-O';
    let s = '';
    if (piece.t !== 'p') {
      s += piece.t.toUpperCase();
      // 歧义消解
      const rivals = legalMoves(piece.c, stateBefore).filter((x) =>
        x.from !== m.from && stateBefore.board[x.from] &&
        stateBefore.board[x.from].t === piece.t && x.to === m.to);
      if (rivals.length) {
        if (!rivals.some((x) => rc(x.from)[1] === rc(m.from)[1])) s += files[rc(m.from)[1]];
        else if (!rivals.some((x) => rc(x.from)[0] === rc(m.from)[0])) s += String(8 - rc(m.from)[0]);
        else s += files[rc(m.from)[1]] + (8 - rc(m.from)[0]);
      }
    }
    const target = stateBefore.board[m.to] ||
      (m.ep ? stateBefore.board[m.to + (piece.c === 'w' ? 8 : -8)] : null);
    if (target) s += (piece.t === 'p' ? files[rc(m.from)[1]] : '') + 'x';
    s += dest;
    if (m.promo) s += '=' + m.promo.toUpperCase();
    const after = { board: stateBefore.board.map((x) => (x ? { ...x } : null)), castling: { ...stateBefore.castling }, enPassant: stateBefore.enPassant, turn: stateBefore.turn };
    applyMove({ ...m }, after);
    if (inCheck(after.turn, after)) s += legalMoves(after.turn, after).length ? '+' : '#';
    return s;
  }

  // === AI（贪心 + 浅层搜索） ===
  function boardScore(stBoard, color) {
    let s = 0;
    for (const p of stBoard) {
      if (!p) continue;
      s += (p.c === color ? 1 : -1) * VALUE[p.t];
    }
    return s;
  }

  function pickAIMove() {
    const color = turn;
    const moves = legalMoves(color);
    if (!moves.length) return null;
    let best = null, bestScore = -Infinity;
    for (const m of moves) {
      const probe = {
        board: board.map((x) => (x ? { ...x } : null)),
        castling: { ...castling }, enPassant
      };
      applyMove({ ...m }, probe);
      // 对手最佳回应（1 层极小化）
      let worst = Infinity;
      const replies = legalMoves(other(color), probe);
      if (inCheck(other(color), probe) && !replies.length) worst = -Infinity; // 将杀
      else {
        for (const r of replies) {
          const probe2 = {
            board: probe.board.map((x) => (x ? { ...x } : null)),
            castling: { ...probe.castling }, enPassant: probe.enPassant
          };
          applyMove({ ...r }, probe2);
          const sc = boardScore(probe2.board, color);
          if (sc < worst) worst = sc;
        }
        if (replies.length === 0) worst = boardScore(probe.board, color); // 逼和
      }
      const jitter = Math.random() * 14; // 卡通感：偶尔走出活泼棋
      if (worst + jitter > bestScore) { bestScore = worst + jitter; best = m; }
    }
    return best;
  }

  // === 渲染 ===
  function buildSquares() {
    boardEl.innerHTML = '';
    for (let i = 0; i < 64; i++) {
      const [r, c] = rc(i);
      const sq = document.createElement('div');
      sq.className = 'square' + ((r + c) % 2 ? ' dark' : '');
      sq.dataset.idx = i;
      sq.addEventListener('click', () => onSquareClick(i));
      boardEl.appendChild(sq);
    }
  }

  function pieceEl(cell) {
    const el = document.createElement('span');
    el.className = 'piece' + (cell.c === 'b' ? ' black' : '');
    el.textContent = GLYPH[cell.t];
    return el;
  }

  function render(options) {
    const opts = options || {};
    const checkSq = !gameOver && inCheck(turn) ? kingSquare(turn) : -1;
    legalCache = gameOver ? [] : legalMoves(turn);
    const squares = boardEl.children;
    for (let i = 0; i < 64; i++) {
      const sq = squares[i];
      sq.className = 'square' + ((Math.floor(i / 8) + i % 8) % 2 ? ' dark' : '');
      sq.innerHTML = '';
      const cell = board[i];
      if (cell) {
        const p = pieceEl(cell);
        if (opts.promoAt === i) p.classList.add('promoted');
        sq.appendChild(p);
      }
      if (opts.lastFrom === i || opts.lastTo === i) sq.classList.add('last-move');
      if (i === checkSq) sq.classList.add('in-check');
      if (selected === i) {
        sq.classList.add('last-move');
        const p = sq.querySelector('.piece');
        if (p) p.classList.add('selected');
      }
      if (selected >= 0 && legalCache.some((m) => m.from === selected && m.to === i)) {
        sq.classList.add(board[i] ? 'hint-capture' : 'hint');
      }
    }
    updateHud();
  }

  function updateHud() {
    const whiteTurn = turn === 'w';
    turnLabel.textContent = gameOver ? '对局结束' : whiteTurn ? '白方回合' : '黑方思考中…';
    turnDot.classList.toggle('black-side', !whiteTurn);
    turnChip.classList.toggle('pulse', !gameOver && !whiteTurn && aiThinking);
    let diff = 0;
    for (const p of board) if (p) diff += (p.c === 'w' ? 1 : -1) * (VALUE[p.t] === 20000 ? 0 : VALUE[p.t]);
    scoreLine.textContent = '材料差 ' + (diff >= 0 ? '+' : '') + (diff / 100).toFixed(1);
  }

  function renderTrays() {
    trayWhite.innerHTML = '';
    trayBlack.innerHTML = '';
    const caps = { w: [], b: [] };
    // 由历史推断被吃棋子
    const seen = { w: { p: 8, n: 2, b: 2, r: 2, q: 1 }, b: { p: 8, n: 2, b: 2, r: 2, q: 1 } };
    for (const p of board) if (p) seen[p.c][p.t]--;
    for (const color of ['w', 'b']) {
      for (const t of ['q', 'r', 'r', 'n', 'n', 'b', 'b']) {
        if (seen[color][t] > 0) { caps[color].push(t); seen[color][t]--; }
      }
      // 剩余全是兵
      while (seen[color].p > 0) { caps[color].push('p'); seen[color].p--; }
    }
    caps.b.forEach((t) => {
      const s = document.createElement('span');
      s.className = 'cap-piece piece black';
      s.textContent = GLYPH[t];
      trayWhite.appendChild(s); // 白方吃掉的黑子放白托盘
    });
    caps.w.forEach((t) => {
      const s = document.createElement('span');
      s.className = 'cap-piece piece';
      s.textContent = GLYPH[t];
      trayBlack.appendChild(s);
    });
  }

  // === 交互 ===
  function onSquareClick(i) {
    if (gameOver || aiThinking || turn !== 'w') return;
    const cell = board[i];

    if (selected >= 0) {
      const move = legalCache.find((m) => m.from === selected && m.to === i);
      if (move) {
        if (board[selected].t === 'p' && (Math.floor(i / 8) === 0 || Math.floor(i / 8) === 7)) {
          askPromotion(move);
          return;
        }
        commitMove(move);
        return;
      }
    }
    if (cell && cell.c === 'w') {
      selected = i;
      render();
      // 点选气泡
      const p = boardEl.children[i].querySelector('.piece');
      if (p && selected === i) speechAt(i, '!');
    } else {
      selected = -1;
      render();
    }
  }

  function askPromotion(moveTemplate) {
    promoRow.innerHTML = '';
    ['q', 'r', 'b', 'n'].forEach((t) => {
      const btn = document.createElement('button');
      btn.textContent = GLYPH[t];
      btn.addEventListener('click', () => {
        promoPop.hidden = true;
        commitMove({ ...moveTemplate, promo: t });
      });
      promoRow.appendChild(btn);
    });
    promoPop.hidden = false;
  }

  function commitMove(m, silentAI) {
    const stateBefore = cloneState();
    const san = toSAN(m, stateBefore);
    const mover = board[m.from];
    const isCapture = !!board[m.to] || m.ep;
    const captureSq = m.ep ? m.to + (mover.c === 'w' ? 8 : -8) : m.to;
    const capturedPiece = board[captureSq];

    // 捕获演出：棋子旋转飞出 + 星尘
    if (capturedPiece && captureSq !== m.from) {
      const victimEl = boardEl.children[captureSq].querySelector('.piece');
      if (victimEl) victimEl.classList.add('dying');
      burstAt(captureSq, capturedPiece.c === 'w' ? 'w' : 'b');
      speechAt(m.to, mover.c === 'w' ? ['GOTCHA!', 'POW!', 'BONK!'][Math.floor(Math.random() * 3)] : '!');
    }

    applyMove(m, { board, castling, enPassant, turn, halfmove });
    // 同步全局标量（board/castling 为引用已就地更新）
    turn = other(mover.c);
    enPassant = mover.t === 'p' && Math.abs(rc(m.to)[0] - rc(m.from)[0]) === 2
      ? (m.from + m.to) / 2 : -1;
    selected = -1;

    history.push({ san, snapshot: stateBefore });
    appendLog(san, mover.c);

    // 落座弹簧
    render({ lastFrom: m.from, lastTo: m.to, promoAt: m.promo ? m.to : -1 });
    renderTrays();
    const landedEl = boardEl.children[m.to].querySelector('.piece');
    if (landedEl && !m.promo) {
      landedEl.classList.add('landed');
      setTimeout(() => landedEl.classList.remove('landed'), 600);
    }
    if (isCapture) shakeBoard();

    // 终局检测
    const nextMoves = legalMoves(turn);
    const checked = inCheck(turn);
    if (!nextMoves.length) {
      endGame(checked ? other(turn) : null, checked);
      return;
    }
    if (checked) {
      speechAt(kingSquare(turn), checked ? '!!' : '?');
      shakeBoard();
    }

    // AI 回合
    if (turn === 'b' && !gameOver) {
      aiThinking = true;
      updateHud();
      setTimeout(() => {
        aiThinking = false;
        const aiMove = pickAIMove();
        if (aiMove) {
          if (board[aiMove.from].t === 'p' && (Math.floor(aiMove.to / 8) === 0 || Math.floor(aiMove.to / 8) === 7)) {
            aiMove.promo = 'q';
          }
          commitMove(aiMove, true);
        }
      }, 620 + Math.random() * 500);
    }
  }

  function appendLog(san, color) {
    const li = document.createElement('li');
    if (color === 'w') {
      li.innerHTML = '<span class="idx">' + Math.ceil(history.length / 2) + '.</span><b>' + san + '</b>';
      moveLog.appendChild(li);
    } else {
      const last = moveLog.lastElementChild;
      if (last) last.innerHTML += ' <b>' + san + '</b>';
      else { li.innerHTML = '<span class="idx">…</span><b>' + san + '</b>'; moveLog.appendChild(li); }
    }
    moveLog.scrollTop = moveLog.scrollHeight;
  }

  function endGame(winner, byCheckmate) {
    gameOver = true;
    gameoverEmoji.textContent = winner === 'w' ? '🏆' : winner === 'b' ? '😈' : '🤝';
    gameoverTitle.textContent = winner === 'w' ? '白方获胜！' : winner === 'b' ? '黑方获胜！' : '和棋 · 逼和';
    gameoverSub.textContent = byCheckmate ? 'CHECKMATE · 将杀' : 'STALEMATE · 无子可动';
    gameoverVeil.hidden = false;
    render();
    // 全屏庆祝星尘
    for (let k = 0; k < 26; k++) {
      setTimeout(() => {
        const star = document.createElement('span');
        star.className = 'fx-star';
        star.textContent = BURST_GLYPHS[Math.floor(Math.random() * BURST_GLYPHS.length)];
        star.style.left = (10 + Math.random() * 80) + 'vw';
        star.style.top = (20 + Math.random() * 60) + 'vh';
        star.style.setProperty('--fx-x', (Math.random() * 160 - 80) + 'px');
        star.style.setProperty('--fx-y', (-60 - Math.random() * 140) + 'px');
        star.style.setProperty('--fx-r', (Math.random() * 720 - 360) + 'deg');
        star.style.setProperty('--fx-dur', (0.8 + Math.random() * 0.8) + 's');
        star.style.color = 'var(--accent)';
        fxLayer.appendChild(star);
        setTimeout(() => star.remove(), 1800);
      }, k * 55);
    }
  }

  // === 微交互：气泡 / 星尘 / 抖动 ===
  function speechAt(sq, text) {
    const sqEl = boardEl.children[sq];
    if (!sqEl) return;
    const b = document.createElement('span');
    b.className = 'speech';
    b.textContent = text;
    sqEl.appendChild(b);
    setTimeout(() => b.remove(), 1250);
  }

  function burstAt(sq) {
    const rect = boardEl.children[sq].getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    for (let k = 0; k < 12; k++) {
      const star = document.createElement('span');
      star.className = 'fx-star';
      star.textContent = BURST_GLYPHS[Math.floor(Math.random() * BURST_GLYPHS.length)];
      const ang = (Math.PI * 2 * k) / 12 + Math.random() * 0.5;
      const dist = 40 + Math.random() * 70;
      star.style.left = cx + 'px';
      star.style.top = cy + 'px';
      star.style.setProperty('--fx-x', Math.cos(ang) * dist + 'px');
      star.style.setProperty('--fx-y', Math.sin(ang) * dist + 'px');
      star.style.setProperty('--fx-r', (Math.random() * 360 - 180) + 'deg');
      star.style.setProperty('--fx-dur', (0.55 + Math.random() * 0.5) + 's');
      star.style.color = Math.random() > 0.5 ? 'var(--accent)' : 'var(--accent-2)';
      fxLayer.appendChild(star);
      setTimeout(() => star.remove(), 1200);
    }
  }

  function shakeBoard() {
    boardEl.classList.remove('shaking');
    void boardEl.offsetWidth; // 重置动画
    boardEl.classList.add('shaking');
    setTimeout(() => boardEl.classList.remove('shaking'), 520);
  }

  // === 悔棋 / 重开 ===
  function undo() {
    if (aiThinking) return;
    // 弹出 AI + 玩家各一步
    let steps = turn === 'w' ? 2 : 1;
    while (steps-- > 0 && history.length) {
      const prev = history.pop();
      restoreState(prev.snapshot);
      if (moveLog.lastElementChild) {
        if (turn === 'b') moveLog.lastElementChild.remove();
        else {
          // 白方那步是 li 的前半段，直接移除整行
          moveLog.lastElementChild.remove();
          break;
        }
      }
    }
    gameOver = false;
    gameoverVeil.hidden = true;
    promoPop.hidden = true;
    selected = -1;
    render();
    renderTrays();
  }

  function reset() {
    board = initialBoard();
    turn = 'w';
    castling = { wk: true, wq: true, bk: true, bq: true };
    enPassant = -1;
    halfmove = 0;
    history = [];
    selected = -1;
    gameOver = false;
    aiThinking = false;
    gameoverVeil.hidden = true;
    promoPop.hidden = true;
    moveLog.innerHTML = '';
    render();
    renderTrays();
    scrambleTitle();
  }

  // === 乱码揭示标题 ===
  function scrambleTitle() {
    const el = document.querySelector('[data-scramble]');
    const target = 'TOON CHESS ARENA';
    const glyphs = '!<>-_\\/[]{}—=+*^?#$%&';
    let frame = 0;
    const total = 36;
    const tick = setInterval(() => {
      frame++;
      const reveal = Math.floor((frame / total) * target.length);
      let out = '';
      for (let i = 0; i < target.length; i++) {
        if (i < reveal || target[i] === ' ') out += target[i];
        else out += glyphs[Math.floor(Math.random() * glyphs.length)];
      }
      el.textContent = out;
      if (frame >= total) { el.textContent = target; clearInterval(tick); }
    }, 34);
  }

  // === 氛围切换 ===
  function bindMood() {
    const row = document.getElementById('moodRow');
    row.addEventListener('click', (e) => {
      const dot = e.target.closest('.mood-dot');
      if (!dot) return;
      document.body.dataset.mood = dot.dataset.mood;
      row.querySelectorAll('.mood-dot').forEach((d) => d.classList.toggle('active', d === dot));
      burstAtBoardCenter();
    });
    row.querySelector('[data-mood="candy"]').classList.add('active');
  }

  function burstAtBoardCenter() {
    const rect = boardEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    for (let k = 0; k < 16; k++) {
      const star = document.createElement('span');
      star.className = 'fx-star';
      star.textContent = '✦';
      const ang = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 120;
      star.style.left = cx + 'px';
      star.style.top = cy + 'px';
      star.style.setProperty('--fx-x', Math.cos(ang) * dist + 'px');
      star.style.setProperty('--fx-y', Math.sin(ang) * dist + 'px');
      star.style.setProperty('--fx-r', (Math.random() * 360) + 'deg');
      star.style.color = 'var(--accent)';
      fxLayer.appendChild(star);
      setTimeout(() => star.remove(), 1100);
    }
  }

  // === 启动 ===
  buildSquares();
  bindMood();
  document.getElementById('resetBtn').addEventListener('click', reset);
  document.getElementById('rematchBtn').addEventListener('click', reset);
  document.getElementById('undoBtn').addEventListener('click', undo);
  reset();
})();

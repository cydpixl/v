import {Chess} from 'chess.js';
import {reversiMoves} from './arcade-model.mjs';
import {escape as e, avatar} from '../util.js';
import {modal} from '../ui/kit.js';
import {icon} from '../ui/icons.js';

// Draws every board game. The same renderer is used for practice, matches with
// friends and games inside a call, so they always look and play the same.
const GLYPH = {k: '♚', q: '♛', b: '♝', n: '♞', p: '♟', r: '♜'}, PIECE = {k: 'King', q: 'Queen', b: 'Bishop', n: 'Knight', p: 'Pawn', r: 'Rook'};
export const HANDS = {rock: ['Rock', '✊'], paper: ['Paper', '✋'], scissors: ['Scissors', '✌️']};
const COLS = {'connect-four': 7, 'tic-tac-toe': 3, reversi: 8, chess: 8};
const VALUE = {p: 1, n: 3, b: 3, r: 5, q: 9};

export function createBoard(root, {me, person, play, sound = () => {}, onLeave}) {
  let state = null, selected = '', cells = [], game = '', seen = -1, cheered = '';
  root.classList.add('game');
  root.innerHTML = '<div class="game-vs"></div><p class="game-say" role="status"></p><div class="game-area"></div><div class="game-foot"></div>';
  const $ = q => root.querySelector(q), area = $('.game-area'), foot = $('.game-foot');
  const say = text => {if ($('.game-say').textContent !== text) $('.game-say').textContent = text;};
  const other = () => state.players.find(p => p !== me), name = uid => uid === me ? 'You' : person(uid).name;
  const mine = () => state.mode === 'playing' && state.turn === me;

  function render(next, note = '') {
    const fresh = !state || state.revision !== next.revision || state.mode !== next.mode;
    state = next;
    if (game !== state.game) {game = state.game; build();}
    if (fresh) selected = '';
    scores();
    if (game === 'rock-paper-scissors') hands(); else if (game === 'chess') chess(); else grid();
    const over = state.mode === 'finished' || state.mode === 'round-over', ready = state.mode !== 'playing' && !state.ready.includes(me);
    say(note || headline());
    foot.innerHTML = ready ? `<button class="btn primary" data-ready>${state.mode === 'waiting' ? 'Start' : state.mode === 'round-over' ? 'Next round' : 'Play again'}</button>` : '';
    foot.querySelector('[data-ready]')?.addEventListener('click', () => play({type: 'ready'}));
    root.classList.toggle('my-turn', mine()); root.classList.toggle('over', over);
    if (fresh && seen >= 0 && state.revision > seen && state.mode === 'playing' && game !== 'rock-paper-scissors') sound(mine() ? 'your-turn' : 'move');
    seen = state.revision;
    const done = state.mode === 'finished' ? state.round + ':' + state.revision : '';
    if (done && cheered !== done) {cheered = done; sound(state.winner === me ? 'win' : state.winner === 'draw' ? 'move' : 'lose'); if (state.winner === me) confetti(root);}
  }
  function headline() {
    const s = state, foe = name(other());
    if (s.mode === 'waiting') return s.ready.includes(me) ? `Waiting for ${foe}` : 'Ready when you are';
    if (s.winner) return s.winner === 'draw' ? 'It’s a draw' : s.winner === me ? 'You won!' : `${foe} won`;
    if (game === 'rock-paper-scissors') {
      if (s.mode === 'round-over') return s.revealed.winner === 'draw' ? 'Tied round' : s.revealed.winner === me ? 'You take the round' : `${foe} takes the round`;
      return s.choices[me] ? `Waiting for ${foe}` : 'Choose your hand';
    }
    if (game === 'chess' && s.check) return mine() ? 'You’re in check' : 'Check!';
    return mine() ? 'Your turn' : `${foe} is thinking`;
  }
  function scores() {
    const extra = p => {
      if (game === 'reversi') return state.board.filter(x => x === (p ? 'O' : 'X')).length + ' discs';
      return '';
    };
    const html = [me, other()].map(uid => {const p = state.players.indexOf(uid); return `<div class="vs-side p${p} ${state.mode === 'playing' && state.turn === uid && game !== 'rock-paper-scissors' ? 'turn' : ''}">${avatar(person(uid), 'sm', {presence: false})}<span><strong>${e(name(uid))}</strong><small>${extra(p)}</small></span><b>${state.scores[p]}</b></div>`;}).join('');
    if ($('.game-vs')._h !== html) {$('.game-vs')._h = html; $('.game-vs').innerHTML = html;}
  }
  function build() {
    area.className = 'game-area ' + game; cells = []; area.innerHTML = '';
    if (!COLS[game]) return;
    const board = document.createElement('div'); board.className = 'board ' + game;
    const n = COLS[game], count = game === 'connect-four' ? 42 : n * n;
    for (let i = 0; i < count; i++) {const b = document.createElement('button'); b.type = 'button'; b.className = 'cell'; b.dataset.i = i; board.append(b); cells.push(b);}
    area.append(board);
    if (game === 'connect-four') {
      board.addEventListener('pointerover', ev => {const c = ev.target.closest('.cell'); preview(c && mine() ? +c.dataset.i % 7 : -1);});
      board.addEventListener('pointerleave', () => preview(-1));
    }
    board.addEventListener('click', ev => {const c = ev.target.closest('.cell'); if (c && !c.disabled) tap(+c.dataset.i);});
    board.addEventListener('keydown', ev => {const d = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n}[ev.key], i = cells.indexOf(document.activeElement); if (d && i >= 0) {ev.preventDefault(); cells[i + d]?.focus();}});
  }
  const landing = col => {for (let r = 5; r >= 0; r--) if (!state.board[r * 7 + col]) return r * 7 + col; return -1;};
  function preview(col) {const at = col < 0 ? -1 : landing(col); cells.forEach((c, i) => {c.classList.toggle('col', col >= 0 && i % 7 === col); c.classList.toggle('ghost', i === at);});}
  function paint(i, cls, html, off, label) {
    const c = cells[i];
    cls = 'cell ' + cls; if (c._c !== cls) {c._c = cls; c.className = cls;}
    if (c._h !== html) {c._h = html; c.innerHTML = html;}
    c.disabled = off; if (c.getAttribute('aria-label') !== label) c.setAttribute('aria-label', label);
  }
  function grid() {
    const four = game === 'connect-four', rev = game === 'reversi', n = COLS[game], my = state.players[0] === me ? 'X' : 'O';
    const open = rev && mine() ? reversiMoves(state.board, my) : [];
    state.board.forEach((mark, i) => {
      const can = mine() && (rev ? open.includes(i) : four ? !state.board[i % 7] : !mark);
      paint(i, [mark && 'has ' + mark, state.lastMove === i && 'last', state.winningLine?.includes(i) && 'win', can && rev && 'legal'].filter(Boolean).join(' '),
        !mark ? '' : four || rev ? '<i class="disc"></i>' : mark === 'X' ? '<svg viewBox="0 0 40 40"><path d="M10 10l20 20M30 10L10 30"/></svg>' : '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="11"/></svg>',
        !can, four ? `Column ${i % 7 + 1}` : `Row ${Math.floor(i / n) + 1}, column ${i % n + 1}${mark ? ', taken' : ''}`);
      if (four) cells[i].style.setProperty('--fall', Math.floor(i / 7) + 1);
    });
  }
  let flip = false, legal = [];
  function chess() {
    const game = new Chess(state.fen), white = state.players[0] === me; flip = !white;
    legal = selected ? game.moves({square: selected, verbose: true}) : [];
    const flat = game.board().flat(), king = state.check ? flat.find(p => p?.type === 'k' && p.color === game.turn())?.square : '';
    for (let i = 0; i < 64; i++) {
      const at = flip ? 63 - i : i, p = flat[at], sq = 'abcdefgh'[at % 8] + (8 - Math.floor(at / 8)), to = legal.some(m => m.to === sq), own = p?.color === (white ? 'w' : 'b');
      cells[i].dataset.sq = sq;
      paint(i, [(at % 8 + Math.floor(at / 8)) % 2 ? 'dark' : 'light', sq === selected && 'picked', to && (p ? 'take' : 'dot'), king === sq && 'check', [state.lastMove?.from, state.lastMove?.to].includes(sq) && 'recent'].filter(Boolean).join(' '),
        (p ? `<span class="piece ${p.color}">${GLYPH[p.type]}</span>` : '') + (i % 8 === 0 ? `<em class="rank">${sq[1]}</em>` : '') + (i > 55 ? `<em class="file">${sq[0]}</em>` : ''), !(mine() && (own || to)), sq + (p ? ' ' + PIECE[p.type] : ''));
    }
    const taken = capturedBy(flat.filter(Boolean)), text = c => taken[c].map(t => GLYPH[t]).join('');
    let bar = area.querySelector('.taken'); if (!bar) {bar = document.createElement('div'); bar.className = 'taken'; area.append(bar);}
    const lead = Object.entries(VALUE).reduce((n, [t, v]) => n + v * (taken.b.filter(x => x === t).length - taken.w.filter(x => x === t).length), 0) * (white ? 1 : -1);
    bar.innerHTML = `<span class="piece ${white ? 'b' : 'w'}">${text(white ? 'b' : 'w')}</span>${lead ? `<b>${lead > 0 ? '+' : ''}${lead}</b>` : ''}`;
  }
  function tap(i) {
    if (game === 'chess') {
      const sq = cells[i].dataset.sq;
      if (!legal.some(m => m.to === sq)) {selected = selected === sq ? '' : sq; return chess();}
      const from = selected, send = promotion => play({type: 'move', from, to: sq, promotion, revision: state.revision}), rev = state.revision;
      selected = '';
      if (!legal.some(m => m.to === sq && m.promotion)) return send();
      const d = modal('Promote your pawn', `<div class="promote">${['q', 'r', 'b', 'n'].map(k => `<button data-k="${k}" aria-label="${PIECE[k]}">${GLYPH[k]}</button>`).join('')}</div>`, {size: 'small'});
      d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {d.close(); if (state.revision === rev) send(b.dataset.k);});
      return;
    }
    preview(-1);
    play({type: 'move', revision: state.revision, ...(game === 'connect-four' ? {column: i % 7} : {cell: i})});
  }
  function hands() {
    const picks = state.revealed || state.choices, can = state.mode === 'playing' && !state.choices[me], locked = uid => state.locked?.includes(uid);
    const html = `<div class="hands-show ${state.revealed ? 'revealed' : ''}">${[me, other()].map(uid => `<div class="hand ${state.revealed?.winner === uid ? 'won' : ''}"><span>${picks[uid] ? HANDS[picks[uid]][1] : locked(uid) ? '🔒' : '🤔'}</span><small>${e(name(uid))}</small></div>`).join('')}</div><p class="hint center">First to three rounds</p><div class="hands-pick">${Object.entries(HANDS).map(([k, [label, em]]) => `<button data-hand="${k}" class="${state.choices[me] === k ? 'picked' : ''}" ${can ? '' : 'disabled'}><span>${em}</span>${label}</button>`).join('')}</div>`;
    if (area._h !== html) {area._h = html; area.innerHTML = html; area.querySelectorAll('[data-hand]').forEach(b => b.onclick = () => play({type: 'choose', choice: b.dataset.hand}));}
  }
  void onLeave;
  return {render, say, state: () => state};
}
function capturedBy(pieces) {
  const full = {p: 8, n: 2, b: 2, r: 2, q: 1}, out = {w: [], b: []};
  for (const c of ['w', 'b']) for (const t of 'qrbnp') for (let n = pieces.filter(p => p.color === c && p.type === t).length; n < full[t]; n++) out[c].push(t);
  return out;
}

export function confetti(host) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({length: 46}, () => `<i style="--x:${Math.random() * 100}%;--d:${(Math.random() * .5).toFixed(2)}s;--r:${Math.round(Math.random() * 900 - 450)}deg;--c:${['#7b7bff', '#ff6f91', '#ffc75f', '#5ee6b5', '#6fc8ff'][Math.floor(Math.random() * 5)]};--w:${(Math.random() * 60 - 30).toFixed(0)}px"></i>`).join('');
  host.append(box); setTimeout(() => box.remove(), 3200);
}

// ---------- Computer opponent ----------
const pick = list => list[Math.floor(Math.random() * list.length)];
const best = (moves, score) => {let top = -Infinity, out = []; for (const m of moves) {const v = score(m); if (v > top + 1e-9) {top = v; out = [m];} else if (Math.abs(v - top) < 1e-9) out.push(m);} return pick(out);};
// level: 0 easy, 1 normal, 2 hard
export function botMove(state, bot, level = 1) {
  const base = {type: 'move', revision: state.revision}, mark = state.players[0] === bot ? 'X' : 'O';
  if (state.game === 'rock-paper-scissors') return {type: 'choose', choice: pick(Object.keys(HANDS))};
  if (state.game === 'connect-four') return {...base, column: four(state.board.slice(), mark, level)};
  if (state.game === 'tic-tac-toe') return {...base, cell: ttt(state.board.slice(), mark, level)};
  if (state.game === 'reversi') return {...base, cell: reversi(state.board, mark, level)};
  const m = chessMove(state.fen, level);
  return {...base, from: m.from, to: m.to, promotion: m.promotion};
}
const LINES3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function ttt(b, me, level) {
  const free = () => b.flatMap((x, i) => x ? [] : [i]), won = m => LINES3.some(l => l.every(i => b[i] === m)), foe = me === 'X' ? 'O' : 'X';
  if (Math.random() < [.7, .25, 0][level]) return pick(free());
  const go = (m, depth) => {if (won(m === me ? foe : me)) return m === me ? depth - 20 : 20 - depth; const f = free(); if (!f.length) return 0; const s = f.map(i => {b[i] = m; const v = go(m === me ? foe : me, depth + 1); b[i] = ''; return v;}); return m === me ? Math.max(...s) : Math.min(...s);};
  return best(free(), i => {b[i] = me; const v = go(foe, 1); b[i] = ''; return v;});
}
const FOURS = (() => {const out = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {const x = c + dx * 3, y = r + dy * 3; if (x >= 0 && x < 7 && y >= 0 && y < 6) out.push([0, 1, 2, 3].map(n => (r + dy * n) * 7 + c + dx * n));} return out;})();
function four(b, me, level) {
  const foe = me === 'X' ? 'O' : 'X', order = [3, 2, 4, 1, 5, 0, 6], land = c => {for (let r = 5; r >= 0; r--) if (!b[r * 7 + c]) return r * 7 + c; return -1;};
  const score = () => {let v = 0; for (const l of FOURS) {let a = 0, z = 0; for (const i of l) if (b[i] === me) a++; else if (b[i]) z++; if (a === 4) return 1e6; if (z === 4) return -1e6; if (!z) v += [0, 1, 6, 30][a]; if (!a) v -= [0, 1, 6, 34][z];} return v;};
  const search = (depth, alpha, beta, max) => {
    const s = score(); if (Math.abs(s) >= 1e6) return s > 0 ? s + depth : s - depth; if (!depth) return s;
    let any = false, v = max ? -Infinity : Infinity;
    for (const c of order) {const i = land(c); if (i < 0) continue; any = true; b[i] = max ? me : foe; const n = search(depth - 1, alpha, beta, !max); b[i] = ''; if (max) {v = Math.max(v, n); alpha = Math.max(alpha, v);} else {v = Math.min(v, n); beta = Math.min(beta, v);} if (alpha >= beta) break;}
    return any ? v : 0;
  };
  const moves = order.filter(c => land(c) >= 0);
  if (level === 0 && Math.random() < .35) return pick(moves);
  return best(moves, c => {const i = land(c); b[i] = me; const v = search([1, 3, 6][level], -Infinity, Infinity, false); b[i] = ''; return v;});
}
const RW = [120, -25, 20, 6, 6, 20, -25, 120, -25, -45, -4, -4, -4, -4, -45, -25, 20, -4, 14, 3, 3, 14, -4, 20, 6, -4, 3, 3, 3, 3, -4, 6];
const weight = i => RW[i < 32 ? i : 56 - (i & ~7) + (i & 7)];
function flipsOf(b, cell, m) {
  if (b[cell]) return []; const out = [], x = cell % 8, y = cell >> 3;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {const run = []; let a = x + dx, c = y + dy; while (a >= 0 && a < 8 && c >= 0 && c < 8) {const i = c * 8 + a; if (!b[i]) break; if (b[i] === m) {out.push(...run); break;} run.push(i); a += dx; c += dy;}}
  return out;
}
function reversi(board, me, level) {
  const foe = me === 'X' ? 'O' : 'X', put = (b, i, m) => {const n = b.slice(); for (const f of flipsOf(b, i, m)) n[f] = m; n[i] = m; return n;};
  const moves = (b, m) => b.flatMap((_, i) => flipsOf(b, i, m).length ? [i] : []);
  const value = b => {const left = b.filter(x => !x).length; let v = 0; b.forEach((x, i) => {if (x) v += (x === me ? 1 : -1) * (left < 8 ? 10 : weight(i));}); return v + 5 * (moves(b, me).length - moves(b, foe).length);};
  const search = (b, depth, alpha, beta, max) => {if (!depth) return value(b); const m = max ? me : foe, list = moves(b, m); if (!list.length) return moves(b, max ? foe : me).length ? search(b, depth - 1, alpha, beta, !max) : value(b); let v = max ? -Infinity : Infinity; for (const i of list) {const n = search(put(b, i, m), depth - 1, alpha, beta, !max); if (max) {v = Math.max(v, n); alpha = Math.max(alpha, v);} else {v = Math.min(v, n); beta = Math.min(beta, v);} if (alpha >= beta) break;} return v;};
  const list = moves(board, me);
  if (level === 0) return Math.random() < .5 ? pick(list) : best(list, i => flipsOf(board, i, me).length);
  return best(list, i => search(put(board, i, me), level === 1 ? 1 : 3, -Infinity, Infinity, false));
}
function chessMove(fen, level) {
  const game = new Chess(fen), moves = game.moves({verbose: true}), until = performance.now() + [30, 180, 450][level], us = game.turn();
  if (level === 0 && Math.random() < .3) return pick(moves);
  const evaluate = () => {let v = 0; game.board().forEach((row, y) => row.forEach((p, x) => {if (!p) return; const mid = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5)), up = p.color === 'w' ? 6 - y : y - 1; v += (p.color === us ? 1 : -1) * ((VALUE[p.type] || 0) * 100 + (p.type === 'p' ? up * 6 + mid * 4 : p.type === 'k' ? -mid * 10 : p.type === 'q' ? mid * 2 : mid * 9));})); return v;};
  const value = m => (VALUE[m.captured] || 0) * 10 - (m.captured ? VALUE[m.piece] || 0 : 0) + (m.promotion ? 80 : 0);
  const search = (depth, alpha, beta, max, noisy) => {
    if (performance.now() > until) return evaluate();
    if (depth <= 0) {const s = evaluate(); if (noisy <= 0) return s; if (max) {if (s >= beta) return s; alpha = Math.max(alpha, s);} else {if (s <= alpha) return s; beta = Math.min(beta, s);}
      let v = s; for (const m of game.moves({verbose: true}).filter(m => m.captured).sort((a, b) => value(b) - value(a)).slice(0, 5)) {game.move(m); const n = search(0, alpha, beta, !max, noisy - 1); game.undo(); v = max ? Math.max(v, n) : Math.min(v, n); if (max) alpha = Math.max(alpha, v); else beta = Math.min(beta, v); if (alpha >= beta) break;} return v;}
    const list = game.moves({verbose: true}); if (!list.length) return game.isCheck() ? (max ? -1e5 - depth : 1e5 + depth) : 0;
    let v = max ? -Infinity : Infinity;
    for (const m of list.sort((a, b) => value(b) - value(a))) {game.move(m); const n = search(depth - 1, alpha, beta, !max, noisy); game.undo(); if (max) {v = Math.max(v, n); alpha = Math.max(alpha, v);} else {v = Math.min(v, n); beta = Math.min(beta, v);} if (alpha >= beta) break;}
    return v;
  };
  // Look one move deeper each pass and keep the last pass that finished in time.
  let answer = moves.sort((a, b) => value(b) - value(a))[0];
  for (let depth = 0; depth <= level + 1; depth++) {
    let alpha = -Infinity; const scored = [];
    for (const m of moves) {game.move(m); const v = search(depth, alpha - 1, Infinity, false, level); game.undo(); if (performance.now() > until) break; scored.push([m, v + Math.random() * [60, 14, 3][level]]); alpha = Math.max(alpha, v);}
    if (scored.length < moves.length) break;
    scored.sort((a, b) => b[1] - a[1]); answer = scored[0][0]; moves.sort((a, b) => scored.findIndex(s => s[0] === a) - scored.findIndex(s => s[0] === b));
  }
  return answer;
}
void icon;

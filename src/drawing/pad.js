import {icon} from '../ui/icons.js';
import {iconButton} from '../ui/kit.js';

// One drawing surface for messages, the shared whiteboard and sketch & guess.
// Strokes use a fixed virtual size, so they land in the same place on every screen.
export const SIZE = [1600, 1000];
export const INKS = ['#1d2033', '#ffffff', '#6972fb', '#1f9dff', '#12b886', '#ffd43b', '#ff922b', '#fa5252', '#f06595', '#8d5b3e'];
const TOOLS = [['pen', 'pen', 'Pen'], ['marker', 'marker', 'Highlighter'], ['eraser', 'eraser', 'Eraser'], ['fill', 'fill', 'Fill'], ['line', 'slash', 'Line'], ['arrow', 'arrowDraw', 'Arrow'], ['box', 'box', 'Rectangle'], ['round', 'dot', 'Circle'], ['text', 'text', 'Text']];
const SHAPES = new Set(['line', 'arrow', 'box', 'round']);
const uid = () => Math.random().toString(36).slice(2, 10);

export function createPad(root, {onOp = () => {}, me = 'me', tools = TOOLS.map(t => t[0]), background = '#ffffff', extra = '', persist = true} = {}) {
  const [W, H] = SIZE, saved = (() => {try {return JSON.parse(localStorage.getItem('vela.next.pad')) || {};} catch {return {};}})();
  let tool = tools.includes(saved.tool) ? saved.tool : 'pen', color = saved.color || INKS[0], width = saved.width || 10, locked = false, queued = false, mine = null, pointer = null, paper = background;
  if (color === paper) color = INKS[2];
  const ops = [], undone = [], live = new Map();
  root.classList.add('pad');
  root.innerHTML = `<div class="pad-bar" role="toolbar" aria-label="Drawing tools"><div class="pad-tools">${TOOLS.filter(t => tools.includes(t[0])).map(([id, ic, label]) => iconButton(ic, label, `data-tool="${id}"`, 18)).join('')}</div><div class="pad-inks">${INKS.map(c => `<button type="button" class="ink" data-ink="${c}" style="--ink:${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="ink custom" data-tip="Any colour"><input type="color" value="#6972fb" aria-label="Any colour"></label></div><label class="pad-width"><i></i><input type="range" min="2" max="60" value="${width}" aria-label="Brush size"></label><div class="pad-acts">${iconButton('undo', 'Undo', 'data-undo', 18)}${iconButton('redo', 'Redo', 'data-redo', 18)}${iconButton('trash', 'Clear', 'data-clear', 18)}${extra}</div></div><div class="pad-desk"><canvas width="${W}" height="${H}" aria-label="Drawing"></canvas></div>`;
  const $ = q => root.querySelector(q), canvas = $('canvas'), g = canvas.getContext('2d'), desk = $('.pad-desk');
  const base = document.createElement('canvas'); base.width = W; base.height = H;
  const b = base.getContext('2d', {willReadFrequently: true});

  function draw(c, op) {
    const p = op.p, a = p[0], z = p.at(-1); if (!a) return;
    if (op.t === 'fill') return c === b ? flood(op) : undefined;
    c.save();
    c.globalCompositeOperation = op.t === 'eraser' ? 'destination-out' : 'source-over';
    c.globalAlpha = op.t === 'marker' ? .4 : 1;
    c.strokeStyle = c.fillStyle = op.c; c.lineCap = c.lineJoin = 'round';
    c.lineWidth = op.w * (op.t === 'marker' ? 3.2 : op.t === 'eraser' ? 3 : 1);
    if (op.t === 'text') {c.font = `600 ${Math.max(24, op.w * 5)}px Inter, system-ui, sans-serif`; c.textBaseline = 'middle'; String(op.s || '').split('\n').forEach((line, i) => c.fillText(line, a[0], a[1] + i * Math.max(24, op.w * 5) * 1.2)); c.restore(); return;}
    c.beginPath();
    if (op.t === 'box') c.roundRect(Math.min(a[0], z[0]), Math.min(a[1], z[1]), Math.abs(z[0] - a[0]), Math.abs(z[1] - a[1]), 4);
    else if (op.t === 'round') c.ellipse((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, Math.abs(z[0] - a[0]) / 2, Math.abs(z[1] - a[1]) / 2, 0, 0, Math.PI * 2);
    else if (op.t === 'line' || op.t === 'arrow') {
      c.moveTo(a[0], a[1]); c.lineTo(z[0], z[1]);
      if (op.t === 'arrow') {const r = Math.atan2(z[1] - a[1], z[0] - a[0]), n = 18 + op.w * 2; for (const d of [2.6, -2.6]) {c.moveTo(z[0], z[1]); c.lineTo(z[0] + Math.cos(r + d) * n, z[1] + Math.sin(r + d) * n);}}
    } else if (p.length === 1) {c.arc(a[0], a[1], c.lineWidth / 2, 0, Math.PI * 2); c.fill(); c.restore(); return;}
    else if (op.t === 'pen' && a.length > 2) {
      // A stylus varies the line with pressure.
      for (let i = 1; i < p.length; i++) {c.beginPath(); c.lineWidth = op.w * (.35 + 1.3 * (p[i][2] ?? 50) / 100); c.moveTo(p[i - 1][0], p[i - 1][1]); c.lineTo(p[i][0], p[i][1]); c.stroke();}
      c.restore(); return;
    } else {
      c.moveTo(a[0], a[1]);
      for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      c.lineTo(z[0], z[1]);
    }
    c.stroke(); c.restore();
  }
  function flood(op) {
    const x0 = Math.round(op.p[0][0]), y0 = Math.round(op.p[0][1]); if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return;
    const img = b.getImageData(0, 0, W, H), d = img.data, at = (y0 * W + x0) * 4, from = [d[at], d[at + 1], d[at + 2], d[at + 3]], n = parseInt(op.c.slice(1), 16), to = [n >> 16, n >> 8 & 255, n & 255];
    const seen = new Uint8Array(W * H), same = i => {const j = i * 4; return Math.abs(d[j + 3] - from[3]) < 90 && (from[3] < 90 || Math.abs(d[j] - from[0]) + Math.abs(d[j + 1] - from[1]) + Math.abs(d[j + 2] - from[2]) < 90);};
    const stack = [y0 * W + x0];
    while (stack.length) {
      let i = stack.pop(); if (seen[i]) continue;
      const row = i - i % W; let l = i, r = i;
      while (l > row && !seen[l - 1] && same(l - 1)) l--; while (r < row + W - 1 && !seen[r + 1] && same(r + 1)) r++;
      for (i = l; i <= r; i++) seen[i] = 1;
      for (const dy of [-W, W]) {let run = false; for (i = l + dy; i <= r + dy; i++) {if (i < 0 || i >= W * H) break; const ok = !seen[i] && same(i); if (ok && !run) stack.push(i); run = ok;}}
    }
    for (let i = 0; i < seen.length; i++) if (seen[i] || seen[i - 1] && i % W || seen[i + 1] && (i + 1) % W) {const j = i * 4; if (!seen[i] && d[j + 3] > 250) continue; d[j] = to[0]; d[j + 1] = to[1]; d[j + 2] = to[2]; d[j + 3] = 255;}
    b.putImageData(img, 0, 0);
  }
  function rebuild() {b.clearRect(0, 0, W, H); for (const op of ops) draw(b, op); paint();}
  function paint() {if (!queued) {queued = true; requestAnimationFrame(() => {queued = false; g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0); for (const op of live.values()) draw(g, op); if (mine) draw(g, mine);});}}
  function commit(op) {ops.push(op); if (ops.length > 900) ops.splice(0, ops.length - 900); draw(b, op); paint(); sync();}
  // Changes made by someone else (or replayed): {k:'s'|'m'|'e'|'x'|'c'|'o'}
  function apply(m, by = 'them') {
    if (!m || typeof m !== 'object') return;
    const points = l => Array.isArray(l) ? l.slice(0, 4000).filter(p => Array.isArray(p) && p.every(Number.isFinite)) : [];
    if (m.k === 's') live.set(m.id, clean({...m.op, id: m.id, by, p: points(m.op?.p)}));
    else if (m.k === 'm') {const op = live.get(m.id); if (op) {if (SHAPES.has(op.t)) op.p[1] = points(m.p).at(-1) || op.p[1]; else op.p.push(...points(m.p));}}
    else if (m.k === 'e') {const op = live.get(m.id); live.delete(m.id); if (op) commit(op);}
    else if (m.k === 'o') commit(clean({...m.op, by, p: points(m.op?.p)}));
    else if (m.k === 'x') {const i = ops.findIndex(o => o.id === m.id); if (i >= 0) {ops.splice(i, 1); rebuild();}}
    else if (m.k === 'c') {ops.length = 0; live.clear(); undone.length = 0; rebuild(); sync();}
    paint();
  }
  const clean = op => ({id: String(op.id || uid()).slice(0, 20), by: op.by, t: TOOLS.some(t => t[0] === op.t) ? op.t : 'pen', c: /^#[\da-f]{6}$/i.test(op.c) ? op.c : INKS[0], w: Math.max(1, Math.min(80, +op.w || 8)), p: op.p, ...(op.s ? {s: String(op.s).slice(0, 200)} : {})});

  const at = ev => {const r = canvas.getBoundingClientRect(), p = [Math.round((ev.clientX - r.left) * W / r.width), Math.round((ev.clientY - r.top) * H / r.height)]; if (ev.pointerType === 'pen' && ev.pressure) p.push(Math.round(ev.pressure * 100)); return p;};
  let pending = [], flushAt = 0;
  const flush = () => {if (mine && pending.length) {onOp({k: 'm', id: mine.id, p: pending}); pending = [];} flushAt = performance.now();};
  canvas.addEventListener('pointerdown', ev => {
    if (locked || pointer !== null || ev.button) return;
    ev.preventDefault();
    const p = at(ev), op = {id: uid(), by: me, t: tool, c: color, w: width, p: [p]};
    if (tool === 'text') return type(ev, op);
    if (tool === 'fill') {undone.length = 0; commit(op); onOp({k: 'o', op}); return;}
    pointer = ev.pointerId; canvas.setPointerCapture(pointer); mine = op; pending = []; flushAt = performance.now();
    onOp({k: 's', id: op.id, op: {...op, p: [p]}}); paint();
  });
  canvas.addEventListener('pointermove', ev => {
    if (ev.pointerId !== pointer || !mine) return;
    for (const one of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) {
      let p = at(one); const q = mine.p.at(-1);
      if (SHAPES.has(mine.t)) {
        const a = mine.p[0];
        if (ev.shiftKey) {const dx = p[0] - a[0], dy = p[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dy)); p = mine.t === 'line' || mine.t === 'arrow' ? Math.abs(dx) > 2 * Math.abs(dy) ? [p[0], a[1]] : Math.abs(dy) > 2 * Math.abs(dx) ? [a[0], p[1]] : [a[0] + Math.sign(dx) * n, a[1] + Math.sign(dy) * n] : [a[0] + Math.sign(dx) * n, a[1] + Math.sign(dy) * n];}
        mine.p[1] = p; pending = [p];
      } else if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 3) {
        // Light smoothing takes the shake out of mouse and finger lines.
        p[0] = Math.round(q[0] * .35 + p[0] * .65); p[1] = Math.round(q[1] * .35 + p[1] * .65);
        mine.p.push(p); pending.push(p);
      }
    }
    if (performance.now() - flushAt > 40) flush();
    paint();
  });
  const finish = ev => {
    if (ev.pointerId !== pointer) return;
    pointer = null; if (!mine) return;
    flush(); const op = mine; mine = null; undone.length = 0;
    onOp({k: 'e', id: op.id}); commit(op);
  };
  canvas.addEventListener('pointerup', finish); canvas.addEventListener('pointercancel', finish);
  function type(ev, op) {
    const r = desk.getBoundingClientRect(), k = r.width / desk.offsetWidth || 1, box = document.createElement('input');
    box.className = 'pad-text'; box.maxLength = 120; box.placeholder = 'Type, then Enter'; box.style.left = Math.min((ev.clientX - r.left) / k, desk.offsetWidth - 150) + 'px'; box.style.top = (ev.clientY - r.top) / k - 18 + 'px'; box.style.color = color;
    desk.append(box); setTimeout(() => box.focus());
    let ended = false; const done = keep => {if (ended) return; ended = true; const s = box.value.trim(); box.remove(); if (keep && s) {op.s = s; commit(op); onOp({k: 'o', op});}};
    box.onblur = () => done(true); box.onkeydown = e => {e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') {e.preventDefault(); done(false);}};
  }
  function undo() {const i = ops.findLastIndex(o => o.by === me); if (i < 0 || locked) return; const [op] = ops.splice(i, 1); undone.push(op); rebuild(); sync(); onOp({k: 'x', id: op.id});}
  function redo() {const op = undone.pop(); if (!op || locked) return; commit(op); onOp({k: 'o', op});}
  function clear(tell = true) {ops.length = 0; live.clear(); undone.length = 0; rebuild(); sync(); if (tell) onOp({k: 'c'});}
  function sync() {
    for (const x of root.querySelectorAll('[data-tool]')) x.setAttribute('aria-pressed', x.dataset.tool === tool);
    for (const x of root.querySelectorAll('[data-ink]')) x.setAttribute('aria-pressed', x.dataset.ink === color);
    $('.pad-width i').style.cssText = `background:${color};width:${4 + width / 3}px`;
    canvas.style.background = paper; canvas.dataset.tool = tool;
    $('[data-undo]').disabled = locked || !ops.some(o => o.by === me); $('[data-redo]').disabled = locked || !undone.length; $('[data-clear]').disabled = locked || !ops.length;
    root.classList.toggle('locked', locked);
    if (persist) localStorage.setItem('vela.next.pad', JSON.stringify({tool, color, width}));
  }
  root.addEventListener('click', ev => {
    const x = ev.target.closest('button'); if (!x) return;
    if (x.dataset.tool) tool = x.dataset.tool; else if (x.dataset.ink) {color = x.dataset.ink; if (tool === 'eraser') tool = 'pen';}
    else if ('undo' in x.dataset) return undo(); else if ('redo' in x.dataset) return redo(); else if ('clear' in x.dataset) return clear(); else return;
    sync();
  });
  $('[type=color]').oninput = ev => {color = ev.target.value; if (tool === 'eraser') tool = 'pen'; sync();};
  $('[type=range]').oninput = ev => {width = +ev.target.value; sync();};
  const key = ev => {if (!root.isConnected || !root.offsetWidth || ev.target.matches?.('input:not([type=range]),textarea,[contenteditable]')) return; if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {ev.preventDefault(); ev.shiftKey ? redo() : undo();}};
  addEventListener('keydown', key);
  // Keep the sheet's shape while filling the space there is.
  const fit = new ResizeObserver(() => {const w = desk.clientWidth, h = desk.clientHeight; if (!w || !h) return; const k = Math.min(w / W, h / H); canvas.style.width = W * k + 'px'; canvas.style.height = H * k + 'px';});
  fit.observe(desk); sync();
  return {
    apply, clear, undo, canvas, empty: () => !ops.length,
    lock(on) {if (locked !== on) {locked = on; if (on && mine) {mine = null; pointer = null; paint();} sync();}},
    setPaper(c) {paper = c; sync();}, snapshot: () => ops.map(o => ({...o})),
    restore(list) {ops.length = 0; live.clear(); for (const o of (Array.isArray(list) ? list : []).slice(-900)) if (Array.isArray(o?.p)) ops.push(clean(o)); rebuild(); sync();},
    image() {const out = document.createElement('canvas'); out.width = W; out.height = H; const c = out.getContext('2d'); if (paper !== 'transparent') {c.fillStyle = paper; c.fillRect(0, 0, W, H);} c.drawImage(base, 0, 0); return new Promise(done => out.toBlob(done, 'image/png'));},
    destroy() {removeEventListener('keydown', key); fit.disconnect();}
  };
}
void icon;

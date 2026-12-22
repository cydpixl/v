import {confetti} from '../games/boards.js';
// Air hockey. The host runs the physics; the other player sends their paddle
// and sees their own move instantly.
const W = 1000, H = 600, PR = 22, MR = 44, GOAL = 210, WIN = 7;
export function create({root, me, host, players, user, sound, send, solo, level = 1}) {
  root.innerHTML = `<div class="hockey"><canvas></canvas><div class="hockey-over" hidden><strong></strong><button class="btn primary">Play again</button></div></div>`;
  const box = root.firstElementChild, canvas = box.querySelector('canvas'), g = canvas.getContext('2d'), over = box.querySelector('.hockey-over');
  const seat = players.indexOf(me), playing = seat >= 0;
  const s = {p: {x: W / 2, y: H / 2, vx: 0, vy: 0}, m: [{x: 150, y: H / 2, vx: 0, vy: 0}, {x: W - 150, y: H / 2, vx: 0, vy: 0}], score: [0, 0], wait: 1.2, done: false};
  const aim = [{x: 150, y: H / 2}, {x: W - 150, y: H / 2}], sparks = [];
  let raf = 0, before = 0, bank = 0, sent = 0, portrait = false, k = 1, flash = 0, trail = [];
  const clampAim = (i, x, y) => ({x: Math.max(i ? W / 2 + MR : MR, Math.min(i ? W - MR : W / 2 - MR, x)), y: Math.max(MR, Math.min(H - MR, y))});
  function fit() {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    portrait = h > w * 1.05; const [a, b] = portrait ? [H, W] : [W, H]; k = Math.min(w / a, h / b);
    const dpr = Math.min(2, devicePixelRatio || 1); canvas.style.width = a * k + 'px'; canvas.style.height = b * k + 'px'; canvas.width = a * k * dpr; canvas.height = b * k * dpr;
  }
  const size = new ResizeObserver(fit); size.observe(box);
  // Your goal is always on the left, or at the bottom on an upright phone.
  const toView = () => {const c = canvas.width / (portrait ? H : W); g.setTransform(c, 0, 0, c, 0, 0); if (portrait) g.transform(0, -1, 1, 0, 0, W); if (seat === 1) g.transform(-1, 0, 0, -1, W, H);};
  const fromView = ev => {const r = canvas.getBoundingClientRect(); let x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height; if (portrait) [x, y] = [1 - y, x]; if (seat === 1) {x = 1 - x; y = 1 - y;} return [x * W, y * H];};
  let lastAim = 0;
  const move = ev => {if (!playing || ev.pointerType !== 'mouse' && !ev.buttons) return; const [x, y] = fromView(ev); aim[seat] = clampAim(seat, x + (ev.pointerType === 'mouse' ? 0 : seat ? -40 : 40), y); if (!host && performance.now() - lastAim > 16) {lastAim = performance.now(); send({m: [Math.round(aim[seat].x), Math.round(aim[seat].y)]});}};
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', ev => {canvas.setPointerCapture(ev.pointerId); move(ev);});
  function chase(m, to, dt, max) {const dx = to.x - m.x, dy = to.y - m.y, d = Math.hypot(dx, dy), n = Math.min(d, max * dt), ox = m.x, oy = m.y; if (d > .01) {m.x += dx / d * n; m.y += dy / d * n;} m.vx = m.vx * .5 + (m.x - ox) / dt * .5; m.vy = m.vy * .5 + (m.y - oy) / dt * .5;}
  function think() {
    const p = s.p, m = s.m[1], quick = [.55, .8, 1][level]; let tx, ty;
    if (p.x > W / 2 - 30 && p.x < m.x + 10 && Math.hypot(p.vx, p.vy) < [500, 900, 1500][level]) {tx = p.x + 6; ty = p.y;} else if (p.x >= m.x) {tx = W - MR; ty = p.y + (p.y < H / 2 ? 60 : -60);} else {tx = W - [120, 140, 160][level]; ty = H / 2 + (p.y + p.vy * .12 * quick - H / 2) * [.4, .6, .75][level];}
    aim[1] = clampAim(1, tx, ty);
  }
  function step(dt) {
    const p = s.p;
    if (solo) think();
    chase(s.m[0], aim[0], dt, 2600); chase(s.m[1], aim[1], dt, solo ? [420, 720, 1150][level] : 2600);
    if (s.done) return; if (s.wait > 0) {s.wait -= dt; return;}
    p.x += p.vx * dt; p.y += p.vy * dt; const drag = Math.exp(-.28 * dt); p.vx *= drag; p.vy *= drag;
    const mouth = Math.abs(p.y - H / 2) < GOAL / 2 - 4;
    if (p.y < PR) {p.y = PR; p.vy = Math.abs(p.vy) * .94; bump('wall', p.x, 0);} if (p.y > H - PR) {p.y = H - PR; p.vy = -Math.abs(p.vy) * .94; bump('wall', p.x, H);}
    if (!mouth) {if (p.x < PR) {p.x = PR; p.vx = Math.abs(p.vx) * .94; bump('wall', 0, p.y);} if (p.x > W - PR) {p.x = W - PR; p.vx = -Math.abs(p.vx) * .94; bump('wall', W, p.y);}}
    else if (p.x < -PR || p.x > W + PR) return goal(p.x < 0 ? 1 : 0);
    for (const m of s.m) {
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1, min = PR + MR; if (d >= min) continue;
      const nx = dx / d, ny = dy / d; p.x = m.x + nx * min; p.y = m.y + ny * min;
      const rel = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny; if (rel < 0) {p.vx -= 1.85 * rel * nx; p.vy -= 1.85 * rel * ny; bump('hit', p.x, p.y);}
      const v = Math.hypot(p.vx, p.vy); if (v > 1700) {p.vx *= 1700 / v; p.vy *= 1700 / v;}
      p.y = Math.max(PR, Math.min(H - PR, p.y));
    }
    // A puck resting dead against a wall gets a nudge back into play.
    if (Math.hypot(p.vx, p.vy) < 12) {s.idle = (s.idle || 0) + dt; if (s.idle > 4) {s.idle = 0; p.vx = (W / 2 - p.x) * .6 + 40; p.vy = (H / 2 - p.y) * .6;}} else s.idle = 0;
  }
  let bumpAt = 0; const events = [];
  function bump(kind, x, y) {if (performance.now() - bumpAt < 40) return; bumpAt = performance.now(); effect(kind, x, y); events.push([kind, Math.round(x), Math.round(y)]);}
  function effect(kind, x, y) {sound(kind); if (kind === 'hit') for (let i = 0; i < 6; i++) sparks.push({x, y, a: Math.random() * 6.3, t: 1});}
  function goal(who) {
    s.score[who]++; s.p = {x: W / 2 + (who ? -90 : 90), y: H / 2, vx: 0, vy: 0}; s.wait = 1; events.push(['goal', who]); scored(who);
    if (s.score[who] >= WIN) s.done = true;
    post(true); ending();
  }
  function scored(who) {flash = 1; trail = []; sound(who === seat ? 'good' : 'bad');}
  function ending() {over.hidden = !s.done; if (s.done && !over.dataset.on) {over.dataset.on = 1; const won = s.score[seat] >= WIN; over.querySelector('strong').textContent = !playing ? 'Game over' : won ? 'You won!' : `${user(players[1 - seat]).name} won`; sound(won ? 'win' : 'lose'); if (won) confetti(box);} if (!s.done) delete over.dataset.on;}
  function again() {s.score = [0, 0]; s.done = false; s.wait = 1.2; s.p = {x: W / 2, y: H / 2, vx: 0, vy: 0}; ending(); post(true);}
  over.querySelector('button').onclick = () => host ? again() : send({again: 1});
  function post(now) {if (solo || !now && performance.now() - sent < 30) return; sent = performance.now(); const r = Math.round; send({s: [r(s.p.x), r(s.p.y), r(s.p.vx), r(s.p.vy), r(s.m[0].x), r(s.m[0].y), r(s.m[1].x), r(s.m[1].y)], c: s.score, w: +s.wait.toFixed(2), d: s.done, ...(events.length ? {e: events.splice(0)} : {})});}
  function round(x, y, r, fill, ring) {g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); if (ring) {g.lineWidth = 5; g.strokeStyle = ring; g.stroke();}}
  function draw() {
    toView();
    const back = g.createLinearGradient(0, 0, W, 0); back.addColorStop(0, '#15264d'); back.addColorStop(.5, '#111a37'); back.addColorStop(1, '#3a1a3f');
    g.fillStyle = back; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 5; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 90, 0, 7); g.stroke();
    for (const [x, c] of [[0, '#58a8ff'], [W, '#ff7aa8']]) {g.strokeStyle = c; g.lineWidth = 16; g.beginPath(); g.moveTo(x, H / 2 - GOAL / 2); g.lineTo(x, H / 2 + GOAL / 2); g.stroke(); g.globalAlpha = .3; g.lineWidth = 5; g.beginPath(); g.arc(x, H / 2, GOAL / 2 + 25, 0, 7); g.stroke(); g.globalAlpha = 1;}
    g.save(); g.translate(W / 2, H / 2); if (seat === 1) g.rotate(Math.PI); if (portrait) g.rotate(Math.PI / 2);
    g.fillStyle = `rgba(255,255,255,${.16 + flash * .5})`; g.font = '800 150px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const own = seat === 1 ? 1 : 0;
    if (portrait) {g.fillText(s.score[own], 0, 190); g.fillText(s.score[1 - own], 0, -190);} else {g.fillText(s.score[own], -210, 8); g.fillText(s.score[1 - own], 210, 8);} g.restore();
    trail.push([s.p.x, s.p.y]); if (trail.length > 14) trail.shift(); trail.forEach(([x, y], i) => {g.globalAlpha = i / 45; round(x, y, PR * i / 14, '#fff');}); g.globalAlpha = 1;
    for (const x of sparks) {g.globalAlpha = x.t; round(x.x + Math.cos(x.a) * (1 - x.t) * 80, x.y + Math.sin(x.a) * (1 - x.t) * 80, 5, '#ffe28a');} g.globalAlpha = 1;
    round(s.p.x, s.p.y, PR, '#f8f9ff', '#b8c3ec');
    s.m.forEach((m, i) => {round(m.x, m.y, MR, i ? '#ff6b9c' : '#4b9dff', i ? '#ffb1ca' : '#a9d2ff'); round(m.x, m.y, MR * .45, i ? '#e2417a' : '#2b7be0');});
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - before) / 1000 || 0); before = t;
    if (host) {bank += dt; while (bank >= 1 / 240) {step(1 / 240); bank -= 1 / 240;} post(false);}
    else {if (s.wait <= 0 && !s.done) {s.p.x += s.p.vx * dt; s.p.y += s.p.vy * dt; s.p.y = Math.max(PR, Math.min(H - PR, s.p.y));} for (let i = 0; i < 2; i++) {const m = s.m[i], to = i === seat ? aim[i] : s.goto?.[i] || m, f = i === seat ? .75 : .45; m.x += (to.x - m.x) * f; m.y += (to.y - m.y) * f;}}
    flash = Math.max(0, flash - dt * 1.4); for (const x of sparks) x.t -= dt * 2.6; while (sparks[0]?.t <= 0) sparks.shift();
    if (canvas.offsetWidth) draw();
  }
  raf = requestAnimationFrame(frame);
  const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
  return {
    receive(from, d) {
      if (host) {if (from !== players[1]) return; if (nums(d?.m, 2)) aim[1] = clampAim(1, ...d.m); if (d?.again && s.done) again(); return;}
      if (from !== players[0] || !nums(d?.s, 8)) return;
      const [x, y, vx, vy, ax, ay, bx, by] = d.s, far = Math.hypot(x - s.p.x, y - s.p.y) > 120;
      s.p = {x: far ? x : s.p.x * .35 + x * .65, y: far ? y : s.p.y * .35 + y * .65, vx, vy}; s.goto = [{x: ax, y: ay}, {x: bx, y: by}];
      if (nums(d.c, 2)) s.score = d.c; s.wait = +d.w || 0; s.done = !!d.d; for (const e of (d.e || []).slice(0, 10)) e[0] === 'goal' ? scored(e[1]) : effect(e[0] === 'hit' ? 'hit' : 'wall', e[1], e[2]); ending();
    },
    snapshot: () => ({c: s.score, d: s.done}), restore(x) {if (!host && nums(x?.c, 2)) {s.score = x.c; s.done = !!x.d; ending();}},
    destroy() {cancelAnimationFrame(raf); size.disconnect();}
  };
}

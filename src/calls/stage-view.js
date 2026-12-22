import {Tile} from './tile.js';
import {packTiles, focusTiles, shouldFill, snapCorner} from './layout.mjs';
import {isPhone} from './device.js';

// Arranges tiles and owns every gesture on them: tap to focus, drag to swap
// places, drag your own camera to any corner, pinch or scroll to zoom.
export function createStageView({canvas, probe, prefs, onTap, onMenu, onFlip, onFullscreen}) {
  const tiles = new Map(), extras = new Map();
  let order = [], shown = [], focus = null, floating = null, instant = false, queued = false, gesture = null;
  let corner = localStorage.getItem('vela.next.call.corner') || 'br';
  const pointers = new Map();
  const scale = () => canvas.offsetWidth ? canvas.getBoundingClientRect().width / canvas.offsetWidth : 1;

  function set(list, {focusKey, floatKey, person, speaking}) {
    const keys = new Set(list.map(d => d.key));
    for (const [key, tile] of tiles) if (!keys.has(key)) {tile.remove(); tiles.delete(key);}
    for (const [key, x] of extras) if (!keys.has(key)) {x.el.remove(); extras.delete(key);}
    for (const d of list) {
      if (d.el) {
        if (extras.get(d.key)?.el !== d.el) {extras.get(d.key)?.el.remove(); extras.set(d.key, external(d));}
        continue;
      }
      let tile = tiles.get(d.key);
      if (!tile) {
        tile = new Tile(d.key, d.kind);
        tile.el._tile = tile;
        tiles.set(d.key, tile);
        tile.video.addEventListener('resize', schedule);
        tile.video.addEventListener('loadeddata', () => {schedule(); setTimeout(() => tile.glow(), 200);});
        canvas.append(tile.el);
      }
      tile.update(d, person(d.uid), prefs(), speaking(d));
    }
    order = order.filter(k => keys.has(k));
    for (const d of list) if (!order.includes(d.key)) order.push(d.key);
    shown = order; focus = keys.has(focusKey) ? focusKey : null; floating = keys.has(floatKey) ? floatKey : null;
    schedule();
  }
  // Watch together and activities supply their own element but are laid out the same way.
  function external(d) {
    if (d.el.parentElement !== canvas) canvas.append(d.el);
    let placed = false;
    return {key: d.key, el: d.el, get aspect() {return d.aspect?.() || 16 / 9;}, live: true, external: true, place(r) {
      if (!placed) d.el.classList.add('no-anim');
      Object.assign(d.el.style, {width: r.w + 'px', height: r.h + 'px', transform: `translate3d(${r.x}px, ${r.y}px, 0)`}); this.rect = r;
      if (!placed) {placed = true; requestAnimationFrame(() => requestAnimationFrame(() => d.el.classList.remove('no-anim')));}
    }};
  }
  const get = key => tiles.get(key) || extras.get(key);
  function schedule() {if (!queued) {queued = true; requestAnimationFrame(() => {queued = false; layout();});}}

  function layout() {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const main = shown.filter(k => k !== floating).map(get).filter(Boolean), phone = isPhone();
    const alone = main.length === 1, gap = phone ? 6 : 10, opts = {instant};
    if (alone) {
      const t = main[0], box = W / H;
      if (phone && !t.external) t.place({x: 0, y: 0, w: W, h: H}, {...opts, fill: t.kind === 'camera' && shouldFill(t.aspect, box, prefs().videoFit), round: false});
      else t.place(packTiles([t.aspect], W, H)[0], {...opts, fill: true});
      if (t.external && phone) t.place({x: 0, y: 0, w: W, h: H});
    } else if (main.length) {
      const shapes = main.map(t => t.aspect), i = main.findIndex(t => t.key === focus);
      const rects = i < 0 ? packTiles(shapes, W, H, gap) : focusTiles(shapes, i, W, H, gap, {fillFocus: main[i].external});
      main.forEach((t, n) => rects[n] && t.place(rects[n], {...opts, fill: true}));
    }
    for (const t of main) {t.el.classList.toggle('focus', t.key === focus); t.el.classList.remove('floating'); t.el.style.zIndex = '';}
    const own = floating && get(floating);
    if (own && gesture?.tile !== own) placeFloat(own, W, H);
    instant = false;
  }
  function floatBounds(W, H) {
    const css = getComputedStyle(probe), n = k => parseFloat(css[k]) || 0;
    return {l: n('paddingLeft') + 12, r: W - n('paddingRight') - 12, t: n('paddingTop') + 12, b: H - n('paddingBottom') - 12};
  }
  function floatSize(t, W, H) {
    const grow = +localStorage.getItem('vela.next.call.selfSize') || 1, area = Math.min(W * H * .055, 26000) * grow;
    const w = Math.min(W * .46, Math.sqrt(area * t.aspect)), h = Math.min(H * .46, w / t.aspect);
    return {w: h * t.aspect, h};
  }
  function placeFloat(t, W, H) {
    const {w, h} = floatSize(t, W, H), b = floatBounds(W, H);
    t.place({x: corner[1] === 'l' ? b.l : b.r - w, y: corner[0] === 't' ? b.t : Math.max(b.t, b.b - h), w, h}, {instant, fill: true});
    t.el.classList.add('floating'); t.el.classList.remove('focus'); t.el.style.zIndex = 5;
  }

  // ---------- Gestures ----------
  const tileOf = target => target.closest('.call-tile')?._tile;
  canvas.addEventListener('pointerdown', ev => {
    if (ev.target.closest('button,input,a,select,textarea,.watch-tile,.activity-tile') || ev.button > 0) return;
    const tile = tileOf(ev.target);
    pointers.set(ev.pointerId, {x: ev.clientX, y: ev.clientY});
    if (pointers.size === 2 && gesture) {
      const [a, b] = [...pointers.values()];
      gesture.pinch = {d: Math.hypot(a.x - b.x, a.y - b.y)}; gesture.moved = true;
      settle(gesture.tile);
      return;
    }
    gesture = {id: ev.pointerId, tile, x: ev.clientX, y: ev.clientY, lx: ev.clientX, ly: ev.clientY, k: scale(), rect: tile?.rect, moved: false, at: Date.now()};
    canvas.setPointerCapture?.(ev.pointerId);
    clearTimeout(gesture.hold);
    if (tile && ev.pointerType !== 'mouse') gesture.hold = setTimeout(() => {if (gesture && !gesture.moved) {gesture.held = true; navigator.vibrate?.(8); onMenu(tile, null, gesture.x, gesture.y);}}, 520);
  });
  canvas.addEventListener('pointermove', ev => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, {x: ev.clientX, y: ev.clientY});
    const g = gesture; if (!g) return;
    if (g.pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (g.tile?.key === floating) {const own = Math.max(.5, Math.min(2.6, (+localStorage.getItem('vela.next.call.selfSize') || 1) * (d / g.pinch.d) ** 2)); localStorage.setItem('vela.next.call.selfSize', own); instant = true; const t = g.tile; gesture.tile = null; layout(); gesture.tile = t;}
      else if (g.tile?.live) g.tile.zoomAt(d / g.pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      g.pinch.d = d;
      return;
    }
    if (ev.pointerId !== g.id || !g.tile) return;
    const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 7) return;
    clearTimeout(g.hold);
    if (g.held) return;
    g.moved = true;
    if (g.tile.zoom?.s > 1) {g.tile.setZoom(g.tile.zoom.s, g.tile.zoom.x + ev.clientX - g.lx, g.tile.zoom.y + ev.clientY - g.ly); g.lx = ev.clientX; g.ly = ev.clientY; return;}
    if (g.tile.key !== floating && shown.filter(k => k !== floating).length < 2) return;
    const {x, y} = g.rect;
    g.tile.el.classList.add('dragging');
    g.tile.el.style.transform = `translate3d(${x + dx / g.k}px, ${y + dy / g.k}px, 0)`;
    g.dropped = {x: x + dx / g.k, y: y + dy / g.k};
    const over = g.tile.key === floating ? null : target(ev, g.tile);
    canvas.querySelectorAll('.drop').forEach(el => el !== over?.el && el.classList.remove('drop'));
    over?.el.classList.add('drop');
  });
  function target(ev, skip) {
    const r = canvas.getBoundingClientRect(), k = scale(), x = (ev.clientX - r.left) / k, y = (ev.clientY - r.top) / k;
    return shown.map(get).find(t => t && t !== skip && t.key !== floating && t.rect && x >= t.rect.x && x <= t.rect.x + t.rect.w && y >= t.rect.y && y <= t.rect.y + t.rect.h);
  }
  function settle(tile) {tile?.el.classList.remove('dragging'); canvas.querySelectorAll('.drop').forEach(el => el.classList.remove('drop'));}
  function end(ev) {
    pointers.delete(ev.pointerId);
    const g = gesture;
    if (!g || pointers.size) return;
    gesture = null; clearTimeout(g.hold); settle(g.tile);
    if (g.held || ev.type === 'pointercancel') return schedule();
    if (!g.moved) return onTap(g.tile || null, ev);
    if (g.dropped && g.tile.key === floating) {
      // Follow the flick: a short throw is enough to reach the next corner.
      const speed = 160 / Math.max(120, Date.now() - g.at), fx = g.dropped.x + (ev.clientX - g.x) * speed, fy = g.dropped.y + (ev.clientY - g.y) * speed;
      corner = snapCorner(fx, fy, g.rect.w, g.rect.h, canvas.clientWidth, canvas.clientHeight);
      localStorage.setItem('vela.next.call.corner', corner);
    } else if (g.dropped) {
      const over = target(ev, g.tile);
      if (over) {const a = order.indexOf(g.tile.key), b = order.indexOf(over.key); [order[a], order[b]] = [order[b], order[a]]; if (focus === over.key) onTap(g.tile, ev, true);}
    }
    schedule();
  }
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', ev => {
    const tile = tileOf(ev.target);
    if (!tile?.live || tile.key === floating || !(ev.ctrlKey || tile.kind === 'screen' || tile.zoom.s > 1)) return;
    ev.preventDefault(); tile.zoomAt(Math.exp(-ev.deltaY * (ev.ctrlKey ? .01 : .0022)), ev.clientX, ev.clientY);
  }, {passive: false});
  canvas.addEventListener('dblclick', ev => {
    const tile = tileOf(ev.target); if (!tile || ev.target.closest('button')) return;
    if (tile.zoom.s > 1) tile.resetZoom(); else onFullscreen();
  });
  canvas.addEventListener('contextmenu', ev => {const tile = tileOf(ev.target); if (tile) {ev.preventDefault(); if (!gesture?.held) onMenu(tile, null, ev.clientX, ev.clientY);}});
  canvas.addEventListener('click', ev => {
    const b = ev.target.closest('[data-t]'), tile = tileOf(ev.target); if (!b || !tile) return;
    if (b.dataset.t === 'more') onMenu(tile, b); else if (b.dataset.t === 'flip') onFlip();
  });
  canvas.addEventListener('keydown', ev => {const tile = tileOf(ev.target); if (tile && ev.target === tile.el && (ev.key === 'Enter' || ev.key === ' ')) {ev.preventDefault(); onTap(tile, ev, true);}});
  new ResizeObserver(() => {instant = true; schedule();}).observe(canvas);
  setInterval(() => {if (canvas.isConnected && !document.hidden) for (const t of tiles.values()) t.glow();}, 2500);
  return {set, layout: schedule, tiles, clear() {for (const t of tiles.values()) t.remove(); for (const x of extras.values()) x.el.remove(); tiles.clear(); extras.clear(); order = []; shown = [];}, floating: () => floating};
}

import {icon} from '../ui/icons.js';
import {avatar} from '../util.js';
import {packTiles} from './layout.mjs';

// Picture in picture. By default only the other person's camera; settings can
// add your own camera and call buttons.
export function createPopout({pick, prefs, user, onMute, onLeave, muted, toast}) {
  let win = null, nodes = new Map(), box = null;
  const isOpen = () => !!win && !win.closed;
  async function open(only) {
    if (isOpen()) return win.close();
    if (window.documentPictureInPicture) {
      const first = pick(only)[0]?.aspect || 1.5, width = first >= 1 ? 420 : 270;
      try {win = await documentPictureInPicture.requestWindow({width, height: Math.round(width / first)});}
      catch {win = null; return native(only);}
      const d = win.document, style = d.createElement('style');
      style.textContent = `*{box-sizing:border-box}html,body{height:100%;margin:0;background:#05070d;overflow:hidden;font:600 13px/1.3 system-ui,sans-serif;color:#fff}.t{position:absolute;overflow:hidden;border-radius:10px;background:#141826;display:grid;place-items:center}.t.one{border-radius:0}video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.mirror{transform:scaleX(-1)}.a{width:72px;height:72px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#5b6cff;font-size:26px}.a img{width:100%;height:100%;object-fit:cover}.bar{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:10px;padding:26px 10px 10px;background:linear-gradient(transparent,#000b);opacity:0;transition:opacity .15s}body:hover .bar{opacity:1}.bar button{width:40px;height:40px;border:0;border-radius:50%;background:#fff3;color:#fff;display:grid;place-items:center;cursor:pointer}.bar button.off{background:#fff;color:#e5484d}.bar .end{background:#e5484d}[hidden]{display:none!important}`;
      d.head.append(style); d.title = 'Vela call';
      box = d.createElement('div'); box.style.cssText = 'position:absolute;inset:0';
      const bar = d.createElement('div'); bar.className = 'bar';
      bar.innerHTML = `<button data-m aria-label="Mute"></button><button class="end" data-l aria-label="Leave call">${icon('hangup', 18)}</button>`;
      bar.querySelector('[data-m]').onclick = () => {onMute(); sync();}; bar.querySelector('[data-l]').onclick = onLeave;
      d.body.append(box, bar); box._bar = bar; box._only = only;
      win.addEventListener('resize', sync);
      win.addEventListener('pagehide', () => {nodes.clear(); win = null; box = null;});
      sync();
      return;
    }
    return native(only);
  }
  // Safari and older browsers can float exactly one video.
  async function native(only) {
    const target = pick(only).find(x => x.video && x.stream)?.video;
    if (!target) return toast('Their camera needs to be on to pop out the call.');
    try {
      if (document.pictureInPictureElement) return await document.exitPictureInPicture();
      if (target.webkitSupportsPresentationMode?.('picture-in-picture')) return target.webkitSetPresentationMode(target.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
      await target.requestPictureInPicture();
    } catch {toast('This browser can’t pop out the call right now.');}
  }
  function sync() {
    if (!isOpen() || !box) return;
    const list = pick(box._only), d = win.document, rects = packTiles(list.map(x => x.aspect), win.innerWidth, win.innerHeight, 4);
    const keep = new Set(list.map(x => x.key));
    for (const [key, n] of nodes) if (!keep.has(key)) {n.el.remove(); nodes.delete(key);}
    list.forEach((x, i) => {
      let n = nodes.get(x.key);
      if (!n) {
        const el = d.createElement('div'); el.innerHTML = '<div class="a"></div><video autoplay muted playsinline></video>';
        n = {el, video: el.querySelector('video')}; nodes.set(x.key, n); box.append(el); n.video.onresize = sync;
      }
      const one = list.length === 1, r = one ? {x: 0, y: 0, w: win.innerWidth, h: win.innerHeight} : rects[i], person = user(x.uid);
      n.el.className = 't' + (one ? ' one' : ''); n.el.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
      n.el.querySelector('.a').innerHTML = avatar(person, 'xl', {presence: false}).replace(/^<span[^>]*>|<\/span>$/g, '');
      n.video.hidden = !x.stream; n.video.classList.toggle('mirror', !!x.mirror); n.video.style.objectFit = x.kind === 'screen' ? 'contain' : 'cover';
      if (n.video.srcObject !== x.stream) {n.video.srcObject = x.stream; if (x.stream) n.video.play().catch(() => {});}
    });
    box._bar.hidden = !prefs().pipControls;
    const m = box._bar.querySelector('[data-m]'); m.innerHTML = icon(muted() ? 'micOff' : 'mic', 18); m.classList.toggle('off', muted());
  }
  return {open, sync, close() {if (isOpen()) win.close(); if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});}, isOpen};
}

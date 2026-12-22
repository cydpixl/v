import {icon} from '../ui/icons.js';
import {iconButton} from '../ui/kit.js';
import {avatar} from '../util.js';

// The small call window that follows you while you look at something else.
export function createFloat({onReturn, onMute, onLeave}) {
  const el = document.createElement('div');
  el.className = 'call-float'; el.hidden = true;
  el.innerHTML = `<div class="float-video"><video autoplay playsinline muted></video><div class="float-face"></div></div><div class="float-top"><span></span></div><div class="float-bar">${iconButton('mic', 'Mute', 'data-act="mute"', 18)}${iconButton('expand', 'Back to call', 'data-act="return"', 18)}${iconButton('hangup', 'Leave call', 'data-act="leave" class="icon-btn danger"', 18)}</div><i class="float-grip" aria-hidden="true"></i>`;
  const video = el.querySelector('video'), face = el.querySelector('.float-face'), label = el.querySelector('.float-top span');
  const saved = (() => {try {return JSON.parse(localStorage.getItem('vela.next.float')) || {};} catch {return {};}})();
  let size = saved.size || 0, corner = saved.corner || 'br', drag = null, faceKey = '';
  const save = () => localStorage.setItem('vela.next.float', JSON.stringify({size, corner}));
  const aspect = () => video.srcObject && video.videoWidth ? Math.max(.56, Math.min(1.8, video.videoWidth / video.videoHeight)) : 1.5;
  function place() {
    if (el.hidden || drag) return;
    const small = innerWidth <= 760, base = size || (small ? 30000 : 48000), a = aspect();
    const w = Math.min(innerWidth * .8, Math.max(130, Math.sqrt(base * a))), h = w / a;
    el.style.width = w + 'px'; el.style.height = h + 'px';
    const css = getComputedStyle(document.documentElement), top = (parseFloat(css.getPropertyValue('--sat')) || 0) + (small ? 62 : 72), bottom = small ? 96 : 92, side = small ? 10 : 18;
    el.style.left = (corner[1] === 'l' ? side : innerWidth - w - side) + 'px';
    el.style.top = (corner[0] === 't' ? top : innerHeight - h - bottom) + 'px';
  }
  video.addEventListener('resize', place);
  addEventListener('resize', place);
  el.addEventListener('pointerdown', ev => {
    if (ev.target.closest('button')) return;
    const r = el.getBoundingClientRect();
    drag = {x: ev.clientX, y: ev.clientY, left: r.left, top: r.top, w: r.width, h: r.height, grip: !!ev.target.closest('.float-grip'), moved: false};
    el.setPointerCapture(ev.pointerId); el.classList.add('dragging');
  });
  el.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    if (drag.grip) {const w = Math.max(130, Math.min(innerWidth * .8, drag.w + dx)), h = w / (drag.w / drag.h); size = w * h; el.style.width = w + 'px'; el.style.height = h + 'px'; return;}
    el.style.left = Math.max(6, Math.min(innerWidth - drag.w - 6, drag.left + dx)) + 'px';
    el.style.top = Math.max(6, Math.min(innerHeight - drag.h - 6, drag.top + dy)) + 'px';
  });
  const end = ev => {
    if (!drag) return;
    const d = drag; drag = null; el.classList.remove('dragging');
    if (!d.moved) {if (ev.type === 'pointerup') matchMedia('(hover: none)').matches && !el.classList.contains('open') ? (el.classList.add('open'), setTimeout(() => el.classList.remove('open'), 3500)) : onReturn(); return;}
    const r = el.getBoundingClientRect();
    if (!d.grip) corner = (r.top + r.height / 2 < innerHeight / 2 ? 't' : 'b') + (r.left + r.width / 2 < innerWidth / 2 ? 'l' : 'r');
    save(); place();
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', ev => ({return: onReturn, mute: onMute, leave: onLeave})[ev.target.closest('[data-act]')?.dataset.act]?.());
  return {
    el, setLabel: text => {if (label.textContent !== text) label.textContent = text;},
    show(pick, person, muted, brighten) {
      el.hidden = false;
      const stream = pick?.stream || null;
      if (video.srcObject !== stream) {video.srcObject = stream; if (stream) video.play().catch(() => {});}
      video.hidden = !stream; face.hidden = !!stream; video.classList.toggle('contain', pick?.kind === 'screen');
      video.style.filter = brighten > 100 ? `brightness(${brighten / 100})` : '';
      const key = person.name + (person.avatar || '').length;
      if (key !== faceKey) {faceKey = key; face.innerHTML = avatar(person, 'lg', {presence: false});}
      const mic = el.querySelector('[data-act=mute]');
      if (mic.dataset.on !== String(muted)) {mic.dataset.on = muted; mic.innerHTML = icon(muted ? 'micOff' : 'mic', 18); mic.classList.toggle('off', muted);}
      place();
    },
    hide() {el.hidden = true; if (video.srcObject) video.srcObject = null;}
  };
}

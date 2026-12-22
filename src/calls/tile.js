import {iconButton} from '../ui/kit.js';
import {icon} from '../ui/icons.js';
import {avatar} from '../util.js';

// A participant's tile. The element is created once and only ever updated, so
// its video keeps playing while the layout around it changes.
export class Tile {
  constructor(key, kind) {
    this.key = key; this.kind = kind; this.zoom = {s: 1, x: 0, y: 0}; this.placed = false;
    const el = this.el = document.createElement('div');
    el.className = 'call-tile ' + kind;
    el.dataset.tile = key;
    el.tabIndex = 0;
    el.innerHTML = `<canvas class="tile-glow" width="24" height="24" aria-hidden="true"></canvas><video autoplay playsinline muted></video><div class="tile-face"></div><div class="tile-label"><span class="tile-icons"></span><span class="tile-name"></span></div><div class="tile-actions">${iconButton('flipCamera', 'Flip camera', 'data-t="flip" hidden', 17)}${iconButton('more', 'Options', 'data-t="more"', 17)}</div>`;
    this.video = el.querySelector('video');
    this.face = el.querySelector('.tile-face');
    this.nameEl = el.querySelector('.tile-name');
    this.iconsEl = el.querySelector('.tile-icons');
  }
  get live() {return !!this.data?.stream && (this.kind === 'screen' || this.data.cam);}
  // The camera's real shape, once known. People without video get a calm card.
  get aspect() {return this.live && this.video.videoWidth ? this.video.videoWidth / this.video.videoHeight : this.kind === 'screen' ? 16 / 9 : this.live ? 4 / 3 : 1.35;}
  update(data, person, prefs, speaking) {
    this.data = data; this.uid = data.uid; this.self = !!data.self;
    const {el, video} = this, live = this.live;
    el.classList.toggle('video-on', live);
    el.classList.toggle('ringing', !!data.ringing);
    el.classList.toggle('speaking', !!speaking);
    el.classList.toggle('self', this.self);
    const stream = live ? data.stream : null;
    if (video.srcObject !== stream) {video.srcObject = stream; this.resetZoom();}
    this.mirror = this.self && this.kind === 'camera' && prefs.mirror !== false;
    video.classList.toggle('mirror', this.mirror);
    const boost = this.kind === 'camera' ? prefs.brighten?.[data.uid] || 100 : 100;
    video.style.filter = boost > 100 ? `brightness(${boost / 100}) contrast(${1 + (boost - 100) / 900})` : '';
    if (stream && video.paused) video.play().catch(() => {});
    const face = person.name + '|' + (person.avatar || '').length;
    if (this.faceKey !== face) {this.faceKey = face; this.face.innerHTML = avatar(person, 'xl', {presence: false});}
    const name = data.ringing ? person.name : this.kind === 'screen' ? (this.self ? 'Your screen' : person.name + '’s screen') : this.self ? 'You' : person.name;
    if (this.nameEl.textContent !== name) this.nameEl.textContent = name;
    const icons = data.ringing ? '' : this.kind === 'screen' ? icon('share', 13) : data.deaf ? icon('deafen', 13) : !data.mic ? icon('micOff', 13) : '';
    if (this.iconsKey !== icons) {this.iconsKey = icons; this.iconsEl.innerHTML = icons;}
    el.setAttribute('aria-label', name + (data.ringing ? ', ringing' : ''));
  }
  place(rect, {instant = false, fill = false, round = true} = {}) {
    const {style} = this.el, first = !this.placed;
    if (instant || first) this.el.classList.add('no-anim');
    style.width = rect.w + 'px'; style.height = rect.h + 'px';
    style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
    this.rect = rect; this.placed = true;
    this.el.classList.toggle('fill', fill);
    this.el.classList.toggle('square', !round);
    const boxed = this.live && Math.abs(this.aspect - rect.w / rect.h) > .03;
    this.el.classList.toggle('boxed', boxed && !fill);
    if (instant || first) requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.remove('no-anim')));
  }
  // A blurred still behind a letterboxed camera costs almost nothing on battery.
  glow() {
    if (!this.el.classList.contains('boxed') || this.video.readyState < 2) return;
    this.el.querySelector('.tile-glow').getContext('2d').drawImage(this.video, 0, 0, 24, 24);
  }
  setZoom(s, x = this.zoom.x, y = this.zoom.y) {
    s = Math.max(1, Math.min(6, s));
    const {w = 0, h = 0} = this.rect || {}, mx = w * (s - 1) / 2, my = h * (s - 1) / 2;
    this.zoom = {s, x: s === 1 ? 0 : Math.max(-mx, Math.min(mx, x)), y: s === 1 ? 0 : Math.max(-my, Math.min(my, y))};
    this.video.style.transform = s === 1 ? '' : `translate(${this.zoom.x}px, ${this.zoom.y}px) scale(${this.mirror ? -s : s}, ${s})`;
    this.el.classList.toggle('zoomed', s > 1);
  }
  zoomAt(factor, clientX, clientY) {
    const r = this.el.getBoundingClientRect(), {s, x, y} = this.zoom, next = Math.max(1, Math.min(6, s * factor));
    const dx = clientX - r.left - r.width / 2, dy = clientY - r.top - r.height / 2;
    this.setZoom(next, (x - dx) * (next / s) + dx, (y - dy) * (next / s) + dy);
  }
  resetZoom() {if (this.zoom.s !== 1) this.setZoom(1);}
  remove() {this.video.srcObject = null; this.el.remove();}
}

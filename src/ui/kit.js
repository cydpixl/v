import {icon} from './icons.js';
import {escape as e} from '../util.js';

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export function toast(text, {tone = 'info', action, timeout = 5000} = {}) {
  const host = $('#toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast ' + tone;
  el.innerHTML = `<span>${e(text)}</span>${action ? `<button type="button">${e(action.label)}</button>` : ''}`;
  if (action) el.querySelector('button').onclick = () => {action.run(); el.remove();};
  host.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => {el.classList.remove('in'); setTimeout(() => el.remove(), 250);}, timeout);
}

export function iconButton(name, label, attrs = '', size = 20) {
  let cls = 'icon-btn';
  attrs = attrs.replace(/class="([^"]*)"/, (_, c) => {cls = c.includes('icon-btn') ? c : cls + ' ' + c; return '';});
  return `<button type="button" class="${cls}" aria-label="${e(label)}" data-tip="${e(label)}" ${attrs}>${icon(name, size)}</button>`;
}

// Accessible native <dialog>. Returns the dialog; closes on Escape/backdrop.
export function modal(title, html, {wide = false, size = '', onclose, className = ''} = {}) {
  closeMenu();
  const dialog = document.createElement('dialog');
  dialog.className = `modal ${wide ? 'wide' : ''} ${size} ${className}`;
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<div class="modal-card"><header class="modal-head"><h2>${e(title)}</h2>${iconButton('close', 'Close', 'data-close')}</header><div class="modal-body">${html}</div></div>`;
  $('#layers').append(dialog);
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('click', ev => {if (ev.target === dialog) dialog.close();});
  dialog.addEventListener('close', () => {onclose?.(); dialog.remove();});
  dialog.showModal();
  return dialog;
}

export function confirmDialog(title, text, {confirm = 'Confirm', danger = false} = {}) {
  return new Promise(resolve => {
    let done = false;
    const d = modal(title, `<p class="muted">${e(text)}</p><footer class="modal-actions"><button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${e(confirm)}</button></footer>`, {size: 'small', onclose: () => {if (!done) resolve(false);}});
    d.querySelector('[data-no]').onclick = () => d.close();
    d.querySelector('[data-yes]').onclick = () => {done = true; resolve(true); d.close();};
    d.querySelector('[data-yes]').focus();
  });
}

let openMenuEl = null;
export function closeMenu() {
  openMenuEl?.remove();
  openMenuEl = null;
}
// items: {label, icon, run, danger, disabled, hint} | 'sep' | {header}
export function menu(anchor, items, {align = 'start', x, y} = {}) {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'menu';
  el.setAttribute('role', 'menu');
  el.innerHTML = items.filter(Boolean).map((item, i) => item === 'sep' ? '<hr>' : item.header ? `<div class="menu-header">${e(item.header)}</div>` : item.html ? item.html : `<button type="button" role="menuitem" data-i="${i}" class="${item.danger ? 'danger' : ''} ${item.active ? 'active' : ''}" ${item.disabled ? 'disabled' : ''}>${item.icon ? icon(item.icon, 18) : '<span class="i-space"></span>'}<span>${e(item.label)}</span>${item.hint ? `<small>${e(item.hint)}</small>` : ''}${item.active ? icon('check', 16) : ''}</button>`).join('');
  document.body.append(el);
  const list = items.filter(Boolean);
  el.querySelectorAll('[data-i]').forEach(b => b.onclick = ev => {ev.stopPropagation(); const item = items.filter(Boolean)[+b.dataset.i]; closeMenu(); item.run?.();});
  void list;
  const r = anchor?.getBoundingClientRect?.() || {left: x, right: x, top: y, bottom: y};
  const w = el.offsetWidth, h = el.offsetHeight;
  let left = align === 'end' ? r.right - w : r.left, top = r.bottom + 6;
  if (x !== undefined) {left = x; top = y;}
  if (top + h > innerHeight - 8) top = Math.max(8, (x !== undefined ? y : r.top) - h - 6);
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  openMenuEl = el;
  el.querySelector('button:not([disabled])')?.focus({preventScroll: true});
  el.addEventListener('keydown', ev => {
    const buttons = $$('button:not([disabled])', el), i = buttons.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') {ev.preventDefault(); buttons[(i + 1) % buttons.length]?.focus();}
    if (ev.key === 'ArrowUp') {ev.preventDefault(); buttons[(i - 1 + buttons.length) % buttons.length]?.focus();}
    if (ev.key === 'Escape') {ev.preventDefault(); ev.stopPropagation(); closeMenu(); anchor?.focus?.();}
  });
  return el;
}
document.addEventListener('pointerdown', ev => {if (openMenuEl && !openMenuEl.contains(ev.target)) closeMenu();}, true);
addEventListener('resize', closeMenu);
addEventListener('blur', closeMenu);

export async function toggleFullscreen(el) {
  if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => {});
    if (document.fullscreenElement === el) return;
    if (!el) return;
  }
  if (!el) return;
  if (el.requestFullscreen) await el.requestFullscreen({navigationUI: 'hide'}).catch(() => {});
  else if (el.webkitEnterFullscreen) el.webkitEnterFullscreen();
}

// Media viewer: zoom (wheel / buttons / double-click), pan, keyboard, gallery, fullscreen, download.
export function lightbox(items, start = 0) {
  let index = start, scale = 1, tx = 0, ty = 0, rotation = 0;
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.tabIndex = -1;
  box.innerHTML = `<header><div class="lb-info"><strong></strong><small></small></div><div class="lb-tools">${iconButton('zoomOut', 'Zoom out', 'data-zoom-out')}${iconButton('zoomIn', 'Zoom in', 'data-zoom-in')}${iconButton('rotate', 'Rotate', 'data-rotate')}${iconButton('fullscreen', 'Fullscreen', 'data-fs')}<a class="icon-btn" data-download aria-label="Download" data-tip="Download">${icon('download')}</a>${iconButton('close', 'Close', 'data-close')}</div></header><div class="lb-stage"></div>${items.length > 1 ? `<button class="lb-nav prev" aria-label="Previous">${icon('back', 28)}</button><button class="lb-nav next" aria-label="Next">${icon('next', 28)}</button><div class="lb-strip"></div>` : ''}`;
  document.body.append(box);
  const stage = box.querySelector('.lb-stage');
  const apply = () => {const m = stage.firstElementChild; if (m) m.style.transform = `translate(${tx}px,${ty}px) scale(${scale}) rotate(${rotation}deg)`; box.classList.toggle('zoomed', scale > 1);};
  const reset = () => {scale = 1; tx = ty = 0; rotation = 0; apply();};
  function show(i) {
    index = (i + items.length) % items.length;
    const it = items[index];
    stage.innerHTML = it.video ? `<video src="${e(it.src)}" controls autoplay playsinline></video>` : `<img src="${e(it.src)}" alt="${e(it.name || '')}" draggable="false">`;
    box.querySelector('.lb-info strong').textContent = it.name || '';
    box.querySelector('.lb-info small').textContent = [it.sender, it.when].filter(Boolean).join(' · ');
    const dl = box.querySelector('[data-download]'); dl.href = it.src; dl.download = it.name || 'image';
    const strip = box.querySelector('.lb-strip');
    if (strip) {strip.innerHTML = items.map((x, n) => `<button class="${n === index ? 'on' : ''}" data-n="${n}">${x.video ? icon('play', 16) : `<img src="${e(x.src)}" alt="">`}</button>`).join(''); strip.querySelectorAll('[data-n]').forEach(b => b.onclick = () => show(+b.dataset.n));}
    reset();
  }
  const zoom = (f, cx, cy) => {const next = Math.min(8, Math.max(1, scale * f)); if (cx !== undefined) {const r = stage.getBoundingClientRect(); const dx = cx - r.left - r.width / 2, dy = cy - r.top - r.height / 2; tx = (tx - dx) * (next / scale) + dx; ty = (ty - dy) * (next / scale) + dy;} scale = next; if (scale === 1) tx = ty = 0; apply();};
  const close = () => {if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {}); box.remove(); removeEventListener('keydown', key, true);};
  const key = ev => {
    if (ev.key === 'Escape' && !document.fullscreenElement) {ev.preventDefault(); ev.stopImmediatePropagation(); close();}
    else if (ev.key === 'ArrowRight' && items.length > 1) show(index + 1);
    else if (ev.key === 'ArrowLeft' && items.length > 1) show(index - 1);
    else if (ev.key === '+' || ev.key === '=') zoom(1.25);
    else if (ev.key === '-') zoom(0.8);
    else if (ev.key.toLowerCase() === 'f') toggleFullscreen(box);
  };
  addEventListener('keydown', key, true);
  box.querySelector('[data-close]').onclick = close;
  box.querySelector('[data-zoom-in]').onclick = () => zoom(1.25);
  box.querySelector('[data-zoom-out]').onclick = () => zoom(0.8);
  box.querySelector('[data-rotate]').onclick = () => {rotation = (rotation + 90) % 360; apply();};
  box.querySelector('[data-fs]').onclick = () => toggleFullscreen(box);
  box.querySelector('.prev')?.addEventListener('click', () => show(index - 1));
  box.querySelector('.next')?.addEventListener('click', () => show(index + 1));
  stage.addEventListener('click', ev => {if (ev.target === stage) close();});
  stage.addEventListener('wheel', ev => {ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.15 : 0.87, ev.clientX, ev.clientY);}, {passive: false});
  stage.addEventListener('dblclick', ev => {if (ev.target.tagName === 'IMG') scale > 1 ? reset() : zoom(2.5, ev.clientX, ev.clientY);});
  let drag = null;
  stage.addEventListener('pointerdown', ev => {if (scale > 1 && ev.target.tagName === 'IMG') {drag = {x: ev.clientX - tx, y: ev.clientY - ty}; stage.setPointerCapture(ev.pointerId);}});
  stage.addEventListener('pointermove', ev => {if (drag) {tx = ev.clientX - drag.x; ty = ev.clientY - drag.y; apply();}});
  stage.addEventListener('pointerup', () => drag = null);
  show(start);
  box.focus();
  return box;
}

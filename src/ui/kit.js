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
  while (host.children.length > 4) host.firstElementChild.remove();
  // The top layer keeps messages visible above dialogs and full-screen calls.
  try {if (host.matches(':popover-open')) host.hidePopover(); host.popover = 'manual'; host.showPopover();} catch {}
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
  sheetDrag(dialog.querySelector('.modal-head'), dialog.querySelector('.modal-card'), () => dialog.close());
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

const phone = () => matchMedia('(max-width: 760px), (max-height: 480px) and (pointer: coarse)').matches;
// On phones, dialogs and menus are sheets: pull the top edge down to close.
function sheetDrag(handle, sheet, close) {
  let y = 0, dy = 0, on = false, at = 0;
  handle.addEventListener('pointerdown', ev => {if (!phone() || ev.target.closest('button,input,a')) return; on = true; y = ev.clientY; dy = 0; at = Date.now(); handle.setPointerCapture(ev.pointerId); sheet.style.transition = 'none';});
  handle.addEventListener('pointermove', ev => {if (on) {dy = Math.max(0, ev.clientY - y); sheet.style.transform = `translateY(${dy}px)`;}});
  const end = () => {if (!on) return; on = false; sheet.style.transition = ''; if (dy > 110 || dy > 30 && dy / (Date.now() - at) > .6) close(); else sheet.style.transform = '';};
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}

let openMenuEl = null, menuShade = null;
export function closeMenu() {
  openMenuEl?.remove(); menuShade?.remove();
  openMenuEl = menuShade = null;
}
// items: {label, icon, run, danger, disabled, hint} | 'sep' | {header}
export function menu(anchor, items, {align = 'start', above = false, x, y} = {}) {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'menu';
  el.setAttribute('role', 'menu');
  el.innerHTML = items.filter(Boolean).map((item, i) => item === 'sep' ? '<hr>' : item.header ? `<div class="menu-header">${e(item.header)}</div>` : item.html ? item.html : `<button type="button" role="menuitem" data-i="${i}" class="${item.danger ? 'danger' : ''} ${item.active ? 'active' : ''}" ${item.disabled ? 'disabled' : ''}>${item.icon ? icon(item.icon, 18) : '<span class="i-space"></span>'}<span>${e(item.label)}</span>${item.hint ? `<small>${e(item.hint)}</small>` : ''}${item.active ? icon('check', 16) : ''}</button>`).join('');
  // A menu has to live inside whatever is covering the page, or it can't be seen.
  const layer = anchor?.closest?.('dialog[open]') || document.fullscreenElement || document.body;
  if (phone()) {
    menuShade = document.createElement('div'); menuShade.className = 'menu-shade'; layer.append(menuShade);
    el.classList.add('sheet'); el.insertAdjacentHTML('afterbegin', '<div class="sheet-grip"><i></i></div>');
    sheetDrag(el.firstElementChild, el, closeMenu);
  }
  layer.append(el);
  el.querySelectorAll('[data-i]').forEach(b => b.onclick = ev => {ev.stopPropagation(); const item = items.filter(Boolean)[+b.dataset.i]; closeMenu(); item.run?.();});
  openMenuEl = el;
  if (el.classList.contains('sheet')) return el;
  const r = anchor?.getBoundingClientRect?.() || {left: x, right: x, top: y, bottom: y};
  // Dialogs can be scaled with the interface; menus inside them are too.
  const k = layer.currentCSSZoom || 1, w = el.offsetWidth * k, h = el.offsetHeight * k;
  let left = align === 'end' ? r.right - w : align === 'center' ? (r.left + r.right - w) / 2 : r.left, top = above ? Math.max(8, r.top - h - 8) : r.bottom + 6;
  if (x !== undefined) {left = x; top = y;}
  if (top + h > innerHeight - 8) top = Math.max(8, (x !== undefined ? y : r.top) - h - 6);
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  el.style.left = left / k + 'px';
  el.style.top = top / k + 'px';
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
addEventListener('resize', () => {if (!openMenuEl?.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') closeMenu();});
addEventListener('blur', () => setTimeout(() => {if (!document.hasFocus()) closeMenu();}, 50));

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
// items: [{src|fid, thumb, name, video, sender, when}]
export function lightbox(items, start = 0, {resolve = async it => it.src, thumb = async it => it.src, save} = {}) {
  let index = start, scale = 1, tx = 0, ty = 0, rotation = 0;
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.tabIndex = -1;
  box.innerHTML = `<header><div class="lb-info"><strong></strong><small></small></div><div class="lb-tools">${iconButton('zoomOut', 'Zoom out', 'data-zoom-out')}${iconButton('zoomIn', 'Zoom in', 'data-zoom-in')}${iconButton('rotate', 'Rotate', 'data-rotate')}${iconButton('fullscreen', 'Fullscreen', 'data-fs')}${iconButton('download', 'Download', 'data-download')}${iconButton('close', 'Close', 'data-close')}</div></header><div class="lb-stage"></div>${items.length > 1 ? `<button class="lb-nav prev" aria-label="Previous">${icon('back', 28)}</button><button class="lb-nav next" aria-label="Next">${icon('next', 28)}</button><div class="lb-strip"></div>` : ''}`;
  document.body.append(box);
  const stage = box.querySelector('.lb-stage');
  const apply = () => {const m = stage.firstElementChild; if (m) m.style.transform = `translate(${tx}px,${ty}px) scale(${scale}) rotate(${rotation}deg)`; box.classList.toggle('zoomed', scale > 1);};
  const reset = () => {scale = 1; tx = ty = 0; rotation = 0; apply();};
  let shown = 0;
  async function show(i) {
    index = (i + items.length) % items.length;
    const it = items[index], turn = ++shown;
    box.querySelector('.lb-info strong').textContent = it.name || '';
    box.querySelector('.lb-info small').textContent = [it.sender, it.when, items.length > 1 ? `${index + 1} of ${items.length}` : ''].filter(Boolean).join(' · ');
    box.querySelectorAll('.lb-strip [data-n]').forEach(b => b.classList.toggle('on', +b.dataset.n === index));
    box.querySelector('.lb-strip .on')?.scrollIntoView({block: 'nearest', inline: 'center'});
    stage.innerHTML = '<div class="spinner"></div>';
    let src = ''; try {src = await resolve(it);} catch {}
    if (turn !== shown || !box.isConnected) return;
    if (!src) {stage.innerHTML = '<p class="lb-error">This file couldn’t be opened. Check your connection and try again.</p>'; return;}
    const el = document.createElement(it.video ? 'video' : 'img');
    if (it.video) {el.controls = el.autoplay = true; el.playsInline = true;} else {el.alt = it.name || ''; el.draggable = false;}
    el.src = src;
    stage.replaceChildren(el);
    reset();
  }
  const strip = box.querySelector('.lb-strip');
  if (strip) {
    strip.innerHTML = items.map((x, n) => `<button data-n="${n}" aria-label="Item ${n + 1}">${x.video ? icon('play', 16) : ''}</button>`).join('');
    const seen = new IntersectionObserver(list => {for (const {isIntersecting, target} of list) if (isIntersecting) {seen.unobserve(target); const it = items[+target.dataset.n]; if (!it.video) Promise.resolve(thumb(it)).then(src => {if (src) {const im = new Image(); im.alt = ''; im.src = src; target.replaceChildren(im);}}).catch(() => {});}}, {root: strip, rootMargin: '0px 200px'});
    strip.querySelectorAll('[data-n]').forEach(b => {seen.observe(b); b.onclick = () => show(+b.dataset.n);});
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
  box.querySelector('[data-download]').onclick = async () => {const it = items[index]; if (save) return save(it); const a = document.createElement('a'); a.href = await resolve(it); a.download = it.name || 'image'; a.click();};
  box.querySelector('[data-fs]').onclick = () => toggleFullscreen(box);
  box.querySelector('.prev')?.addEventListener('click', () => show(index - 1));
  box.querySelector('.next')?.addEventListener('click', () => show(index + 1));
  stage.addEventListener('click', ev => {if (ev.target === stage) close();});
  stage.addEventListener('wheel', ev => {ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.15 : 0.87, ev.clientX, ev.clientY);}, {passive: false});
  stage.addEventListener('dblclick', ev => {if (ev.target.tagName === 'IMG') scale > 1 ? reset() : zoom(2.5, ev.clientX, ev.clientY);});
  let drag = null; const fingers = new Map();
  const spread = () => {const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y);};
  stage.addEventListener('pointerdown', ev => {
    if (ev.target.tagName !== 'IMG') return;
    fingers.set(ev.pointerId, {x: ev.clientX, y: ev.clientY}); stage.setPointerCapture(ev.pointerId);
    if (fingers.size === 2) drag = {pinch: spread()}; else drag = {x: ev.clientX, y: ev.clientY, tx, ty, at: Date.now()};
  });
  stage.addEventListener('pointermove', ev => {
    if (!drag || !fingers.has(ev.pointerId)) return;
    fingers.set(ev.pointerId, {x: ev.clientX, y: ev.clientY});
    if (drag.pinch) {if (fingers.size < 2) return; const d = spread(), [a, b] = [...fingers.values()]; zoom(d / drag.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); drag.pinch = d; return;}
    tx = drag.tx + ev.clientX - drag.x; ty = drag.ty + ev.clientY - drag.y;
    if (scale === 1 && ev.pointerType === 'mouse') tx = ty = 0;
    apply();
  });
  const drop = ev => {
    fingers.delete(ev.pointerId); if (!drag || fingers.size) return;
    const d = drag; drag = null; if (d.pinch || scale > 1) return;
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y; tx = ty = 0; apply();
    if (ev.pointerType === 'mouse') return;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && items.length > 1) show(index + (dx < 0 ? 1 : -1)); else if (dy > 110) close();
  };
  stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
  show(start);
  box.focus();
  return box;
}

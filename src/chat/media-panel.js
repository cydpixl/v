import {icon} from '../ui/icons.js';
import {escape as e, shortTime, time, dayLabel} from '../util.js';
import {watchMedia} from './media-cache.js';
import {attachmentsOf, isImage, isVideo, isMedia, fileCard} from './attachments.js';

const TABS = [['photos', 'Photos', 'image'], ['videos', 'Videos', 'film'], ['files', 'Files', 'file'], ['links', 'Links', 'link']];
const EMPTY = {photos: 'No photos yet', videos: 'No videos yet', files: 'No files yet', links: 'No links yet'};
const month = stamp => {const d = new Date(stamp), now = new Date(); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? 'This month' : new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'}).format(d);};
const saved = new Map();

// Everything shared in a conversation, newest first, loading more as you scroll.
export function openMediaPanel(body, {api, cid, user, onOpen}) {
  let tab = localStorage.getItem('vela.next.mediaTab') || 'photos', busy = false, gone = false;
  if (!TABS.some(t => t[0] === tab)) tab = 'photos';
  body.innerHTML = `<div class="media-tabs segmented" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}"><span>${label}</span></button>`).join('')}</div><div class="media-list"></div><div class="media-end"></div>`;
  const list = body.querySelector('.media-list'), end = body.querySelector('.media-end');
  const state = () => {const key = cid + tab; if (!saved.has(key)) saved.set(key, {messages: [], more: true, month: ''}); return saved.get(key);};
  const pickFiles = m => attachmentsOf(m.attachment).filter(a => tab === 'photos' ? isImage(a) : tab === 'videos' ? isVideo(a) : !a.kind && !isMedia(a));

  function append(messages, s) {
    for (const m of messages) {
      const who = m.sender === user().uid ? 'You' : user(m.sender).name, items = tab === 'links' ? [] : pickFiles(m);
      if (tab !== 'links' && !items.length) continue;
      const label = month(m.created); let group = list.lastElementChild;
      if (!group || s.month !== label) {s.month = label; list.insertAdjacentHTML('beforeend', `<section><h4>${e(label)}</h4><div class="${tab === 'photos' || tab === 'videos' ? 'media-wall' : 'media-rows'}"></div></section>`); group = list.lastElementChild;}
      const box = group.lastElementChild, when = dayLabel(m.created) + ', ' + time(m.created);
      if (tab === 'links') {
        for (const url of new Set((m.text || '').match(/https?:\/\/[^\s<>")\]]+/g) || [])) {let host = url; try {host = new URL(url).hostname.replace(/^www\./, '');} catch {} box.insertAdjacentHTML('beforeend', `<div class="link-row"><a href="${e(url)}" target="_blank" rel="noopener noreferrer"><span class="file-icon">${icon('link', 18)}</span><span><strong>${e(host)}</strong><small>${e(url.replace(/^https?:\/\/(www\.)?/, ''))}</small><small>${e(who)} · ${e(shortTime(m.created))}</small></span></a><button class="icon-btn" data-a="jump" data-id="${e(m.id)}" aria-label="Go to message" data-tip="Go to message">${icon('chat', 16)}</button></div>`);}
      } else if (tab === 'files') for (const a of items) box.insertAdjacentHTML('beforeend', `<div class="link-row">${fileCard(a, `${e(who)} · ${e(shortTime(m.created))}`)}<button class="icon-btn" data-a="jump" data-id="${e(m.id)}" aria-label="Go to message" data-tip="Go to message">${icon('chat', 16)}</button></div>`);
      else for (const a of items) box.insertAdjacentHTML('beforeend', `<button type="button" class="wall-item ${isImage(a) || !a.poster ? 'waiting' : ''}" data-open data-file="${e(a.id)}" data-name="${e(a.name)}" data-sender="${e(who)}" data-when="${e(when)}" ${isVideo(a) ? 'data-video="1"' : ''} aria-label="${e(`${a.name}, from ${who}, ${when}`)}">${isImage(a) ? `<img data-fid="${e(a.id)}" data-thumb="1" alt="">` : a.poster ? `<img class="ready" src="${e(a.poster)}" alt="">` : `<span class="wall-video">${icon('film', 22)}</span>`}${isVideo(a) ? `<span class="play-badge">${icon('play', 14)}</span>` : ''}<span class="wall-label"><b>${e(who)}</b>${e(shortTime(m.created))}</span></button>`);
    }
    watchMedia(list);
  }
  async function load(first) {
    const s = state(), at = tab;
    if (busy || gone || !first && !s.more) return;
    busy = true; end.innerHTML = '<div class="spinner small"></div>';
    try {
      const query = new URLSearchParams({conversation: cid, filter: tab === 'files' ? 'all' : tab, ...(!first && s.messages.length ? {before: String(s.messages.at(-1).created)} : {})});
      const data = await api('/search?' + query);
      if (gone || at !== tab) return;
      const known = new Set(s.messages.map(m => m.id)), fresh = (data.messages || []).filter(m => !known.has(m.id));
      if (first && s.messages.length) {
        // Coming back to a tab: show what's new on top of what was already here.
        if (fresh.length) {s.messages = [...fresh, ...s.messages].sort((a, b) => b.created - a.created); redraw();}
      } else {s.messages.push(...fresh); s.more = !!data.more && fresh.length > 0; append(fresh, s);}
      end.innerHTML = !list.childElementCount && !s.more ? `<div class="empty small">${icon(TABS.find(t => t[0] === tab)[2], 28)}<p>${EMPTY[tab]}</p></div>` : '';
    } catch (error) {end.innerHTML = `<div class="empty small"><p>${e(error.message)}</p><button class="btn ghost small" data-again>Try again</button></div>`; end.querySelector('button').onclick = () => load(first);}
    finally {
      busy = false;
      // Keep going until the panel is full: some pages hold few matches.
      if (!gone && at === tab && state().more && body.scrollHeight - body.scrollTop - body.clientHeight < 900 && !end.querySelector('[data-again]')) setTimeout(() => load(false), 60); else if (at !== tab) load(true);
    }
  }
  function redraw() {const s = state(); list.replaceChildren(); s.month = ''; append(s.messages, s);}
  function show(id) {
    tab = id; localStorage.setItem('vela.next.mediaTab', id);
    body.querySelectorAll('[data-tab]').forEach(b => {b.setAttribute('aria-selected', b.dataset.tab === id); b.setAttribute('aria-checked', b.dataset.tab === id);});
    body.scrollTop = 0; end.innerHTML = ''; redraw(); load(true);
  }
  const scroll = () => {if (body.scrollHeight - body.scrollTop - body.clientHeight < 900) load(false);};
  body.addEventListener('scroll', scroll, {passive: true});
  body.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => b.dataset.tab !== tab && show(b.dataset.tab));
  list.addEventListener('click', ev => {
    const b = ev.target.closest('[data-open]'); if (!b) return;
    const all = [...list.querySelectorAll('[data-open]')];
    onOpen(all.map(x => ({fid: x.dataset.file, name: x.dataset.name, video: !!x.dataset.video, sender: x.dataset.sender, when: x.dataset.when})), all.indexOf(b));
  });
  show(tab);
  return () => {gone = true; body.removeEventListener('scroll', scroll);};
}
export const forgetMediaPanel = cid => {for (const key of [...saved.keys()]) if (!cid || key.startsWith(cid)) saved.delete(key);};

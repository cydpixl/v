import {ACTIVITIES, activity, loadModule, activityCard} from './catalog.js';
import {modal, toast, iconButton} from '../ui/kit.js';
import {renderEmoji} from '../util.js';
import {sendTo} from '../calls/channels.js';
import {isPhone} from '../calls/device.js';

const uid = () => Math.random().toString(36).slice(2, 12), PART = 24_000;

// Shared activities run directly between the people in a call. Whoever starts
// one hosts it; everyone else follows, and late joiners get a fresh copy.
export function createActivities({engine, S, user, tones, watch, attach}) {
  let now = null, loading = null;
  const parts = new Map();
  const post = (link, message) => {
    const text = JSON.stringify(message);
    if (text.length < 55_000) return sendTo(link, 'activity', message);
    const id = uid(), of = Math.ceil(text.length / PART);
    for (let n = 0; n < of; n++) if (!sendTo(link, 'activity', {a: 'part', id, n, of, s: text.slice(n * PART, (n + 1) * PART)})) return false;
    return true;
  };
  const all = message => {let n = 0; for (const link of engine.links.values()) if (post(link, message)) n++; return n;};
  const peers = () => [...engine.links.values()].filter(l => l.activity?.readyState === 'open').map(l => l.uid);
  const invite = () => ({a: 'open', type: now.type.id, id: now.id, players: now.players, snap: now.mod?.snapshot?.() ?? null});

  function open() {
    if (!engine.info) return toast('Join a call first.');
    const d = modal('Do something together', `<div class="play-grid">${ACTIVITIES.map(activityCard).join('')}</div>`, {wide: true, className: 'play-dialog'});
    renderEmoji(d);
    d.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {d.close(); start(b.dataset.play);});
  }
  async function start(id) {
    if (id === 'watch') return watch.open();
    const type = activity(id), them = [...engine.remote.keys()];
    if (!type || !engine.info) return;
    if (now) stop(true);
    await mount(type, uid(), S.user.uid, [S.user.uid, them[0] || ''], null);
    if (now && them.length) all(invite());
    engine.change();
  }
  async function mount(type, id, host, players, snap) {
    const el = document.createElement('div'); el.className = 'call-tile activity-tile'; el.dataset.tile = 'activity';
    el.innerHTML = `<header class="activity-head"><strong>${type.name}</strong><span class="activity-note" role="status"></span>${iconButton('refresh', 'Start over', 'data-a="again"', 16)}${iconButton('close', 'Close for everyone', 'data-a="close"', 16)}</header><div class="activity-body ${type.id}"><div class="spinner"></div></div>`;
    const mine = now = {type, id, host, players, el, body: el.querySelector('.activity-body'), mod: null, early: []};
    el.querySelector('[data-a=close]').onclick = () => stop(true);
    el.querySelector('[data-a=again]').onclick = () => {if (mine.host === S.user.uid) start(type.id); else all({a: 'again', id});};
    engine.change(); note();
    let module;
    try {module = await (loading = loadModule(type));} catch {if (now === mine) stop(false); return toast('That couldn’t be loaded. Check your connection and try again.', {tone: 'error'});}
    if (now !== mine) return;
    mine.body.replaceChildren(); run(module, snap);
    for (const [from, d] of mine.early) mine.mod.receive?.(from, d);
    mine.early = [];
  }
  function run(module, snap) {
    const mine = now;
    mine.module = module;
    mine.mod = module.create({
      root: mine.body, me: S.user.uid, host: mine.host === S.user.uid, hostId: mine.host, players: mine.players, type: mine.type.id, user, sound: tones, attach, peers,
      send: d => now === mine && all({a: 'm', id: mine.id, d}),
      sendTo: (to, d) => now === mine && post(engine.links.get(to), {a: 'm', id: mine.id, d}),
      typing: () => mine.body.contains(document.activeElement) || !document.activeElement?.matches('input,textarea,[contenteditable]')
    });
    if (snap !== null && snap !== undefined) mine.mod.restore?.(snap);
  }
  function note() {
    if (!now) return;
    const el = now.el.querySelector('.activity-note'), them = [...engine.remote.keys()], ready = peers(), missing = them.filter(u => !ready.includes(u));
    const text = !them.length ? 'Waiting for someone to join' : missing.length ? `${missing.map(u => user(u).name).join(', ')} can’t see this yet. If it stays, ask them to reload Vela.` : '';
    if (el.textContent !== text) el.textContent = text;
  }
  function stop(tell) {
    if (!now) return;
    const {id, el, mod} = now;
    if (tell) all({a: 'close', id});
    now = null; try {mod?.destroy?.();} catch {}
    el.remove(); engine.change();
  }
  function message(from, m) {
    if (m.a === 'part') {
      if (typeof m.s !== 'string' || !(m.of > 0 && m.of < 200) || !(m.n >= 0 && m.n < m.of)) return;
      const key = from + m.id, got = parts.get(key) || []; got[m.n] = m.s; parts.set(key, got);
      if (parts.size > 6) parts.delete(parts.keys().next().value);
      if (got.filter(x => typeof x === 'string').length === m.of) {parts.delete(key); try {message(from, JSON.parse(got.join('')));} catch {}}
      return;
    }
    if (m.a === 'open') {
      const type = activity(m.type); if (!type || type.id === 'watch' || typeof m.id !== 'string' || !Array.isArray(m.players)) return;
      if (now?.id === m.id) {if (from === now.host) now.mod?.restore?.(m.snap); return;}
      // Two people starting something at the same moment: one side wins, the same way for both.
      if (now && now.host === S.user.uid && Date.now() - (now.at ||= Date.now()) < 1500 && S.user.uid < from) return;
      const fresh = !now; stop(false);
      if (fresh) toast(`${user(from).name} started ${type.name}`);
      mount(type, m.id, from, m.players.slice(0, 2).map(String), m.snap ?? null);
      return;
    }
    if (!now || m.id !== now.id) return;
    if (m.a === 'close') {const name = now.type.name; stop(false); toast(`${user(from).name} closed ${name}`);}
    else if (m.a === 'again' && now.host === S.user.uid) start(now.type.id);
    else if (m.a === 'm') now.mod ? now.mod.receive?.(from, m.d) : now.early.push([from, m.d]);
  }
  engine.addEventListener('activity-message', ev => {try {message(ev.detail.uid, ev.detail.data);} catch (error) {console.warn('Activity message ignored', error);}});
  engine.addEventListener('activity-link', ev => {
    if (now?.host === S.user.uid && ev.detail.open) {
      // The second seat may still be empty if this was started before anyone joined.
      if (!now.players[1]) {const {type, id} = now; now.mod?.destroy?.(); now.players = [S.user.uid, ev.detail.uid]; now.body.replaceChildren(); if (now.module) run(now.module, null); void type; void id;}
      post(engine.links.get(ev.detail.uid), invite());
    }
    note();
  });
  engine.addEventListener('change', () => {
    if (!now) return;
    if (!engine.info) return stop(false);
    if (now.host !== S.user.uid && !engine.remote.has(now.host)) {const name = now.type.name; clearTimeout(now.gone); const id = now.id; now.gone = setTimeout(() => {if (now?.id === id && !engine.remote.has(now.host)) {stop(false); toast(`${name} ended because the other person left.`);}}, 12_000);}
    note();
  });
  void loading;
  return {open, start, stop, tile: () => now?.el || null, aspect: () => isPhone() ? .8 : now?.type.aspect || 1.5, active: () => now?.type.id || ''};
}

// Playing alone, in a dialog.
export async function openSolo(id, {S, user, tones, level = 1, onLevel, back}) {
  const type = activity(id), rival = {uid: 'vela', name: 'Vela'}, levels = type.board && id !== 'rock-paper-scissors' || id === 'hockey';
  const d = modal(type.name, `${levels ? `<div class="segmented levels" role="radiogroup" aria-label="Difficulty">${['Easy', 'Normal', 'Hard'].map((l, i) => `<button type="button" role="radio" aria-checked="${i === level}" data-level="${i}"><span>${l}</span></button>`).join('')}</div>` : ''}<div class="activity-body solo ${id}"><div class="spinner"></div></div>`, {wide: !type.board && id !== 'words', className: 'solo-dialog', onclose: () => {mod?.destroy?.(); mod = null;}});
  if (back) {d.querySelector('.modal-head').insertAdjacentHTML('afterbegin', iconButton('arrowLeft', 'All games', 'data-back', 18)); d.querySelector('[data-back]').onclick = () => {d.close(); back();};}
  let mod = null, module;
  try {module = await loadModule(type);} catch {d.close(); return toast('That couldn’t be loaded. Check your connection and try again.', {tone: 'error'});}
  const body = d.querySelector('.activity-body');
  const run = () => {
    mod?.destroy?.(); body.replaceChildren();
    mod = module.create({root: body, me: S.user.uid, host: true, hostId: S.user.uid, players: [S.user.uid, 'vela'], solo: true, level, type: id, user: u => u === 'vela' ? rival : user(u), sound: tones, send() {}, sendTo() {}, peers: () => [], typing: () => true});
  };
  if (!d.isConnected) return;
  run();
  d.querySelectorAll('[data-level]').forEach(b => b.onclick = () => {level = +b.dataset.level; onLevel?.(level); d.querySelectorAll('[data-level]').forEach(x => x.setAttribute('aria-checked', x === b)); run();});
}

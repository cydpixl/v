import '@fontsource-variable/inter';
import './styles/app.css';
import './styles/studio.css';
import {syncAvatarMotion} from './studio/profile.js';
import {auth, persistAuthSession, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut} from './auth.js';
import {apiURL, assetURL, socketURL, API_ORIGIN, API_DIRECT_ORIGIN} from './config.js';
import {requestApiWithRecovery} from './api-transport.mjs';
import {uploadRequest as sendUploadRequest} from './upload-transport.js';
import {createOutboxPump} from './outbox.js';
import {createUploadQueue} from './upload-queue.js';
import {customEmojiIds} from './emoji-size.js';
import {CallEngine} from './call.js';
import {createCallUI} from './calls-ui.js';
import {createWatchTogether} from './watch-together.js';
import {openSettings} from './settings.js';
import {registerPWA, pwa} from './pwa.js';
import {icon} from './ui/icons.js';
import {$, $$, toast, modal, menu, closeMenu, confirmDialog, iconButton, lightbox} from './ui/kit.js';
import {openPicker, closePicker} from './ui/pickers.js';
import {escape as e, time, dayLabel, shortTime, bytes, avatar, presenceOf, online, safeURL, messageHTML, previewText, renderEmoji, setExpressionLinks, expressionURL, mediaError} from './util.js';

const BOT = 'vela-system-bot-v1';
const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉'];
const root = $('#app');
const S = {user: null, friends: [], conversations: [], blocks: [], blockedBy: [], active: null, view: 'chats', friendTab: 'online', messages: [], more: false, detached: false, reply: null, editing: null, uploads: [], uploading: [], outbox: [], prefs: {}, options: {}, convOptions: {}, incoming: null, live: false, panel: null, highlight: null, listFilter: ''};
const defaults = {theme: 'night', accent: '#6972fb', textSize: 15, compact: false, reduced: false, bubbles: true, sounds: true, notify: true, previews: true, muted: false, volume: 100, userVolumes: {}, noise: true, echo: true, gain: true, mirror: true, input: '', output: '', camera: '', hideNoVideo: false, joinMuted: false};
let engine, callUI, watch, queue, live, liveRetry, liveGen = 0, liveFails = 0, refreshTimer, refreshing = null, dirty = false, authMode = 'login';
const cache = new Map();
const typingPeople = new Map();
let typingPulse = null;
const mobile = () => matchMedia('(max-width: 760px)').matches;

// ---------------------------------------------------------------- API
let clockOffset = 0;
async function api(path, {method = 'GET', ...options} = {}) {
  const token = await auth.currentUser?.getIdToken();
  const headers = {...options.headers, ...(token ? {Authorization: 'Bearer ' + token} : {})};
  let body = options.body;
  if (body && !(body instanceof Blob) && typeof body !== 'string') {headers['Content-Type'] = 'application/json'; body = JSON.stringify(body);}
  const started = Date.now();
  const res = await (body instanceof Blob && options.onUploadProgress ? sendUploadRequest(apiURL(path), {...options, method, body, headers}) : requestApiWithRecovery(path, {...options, method, body, headers}, {primaryOrigin: API_ORIGIN, fallbackOrigin: API_DIRECT_ORIGIN}));
  const stamp = Date.parse(res.headers.get('Date'));
  if (Number.isFinite(stamp)) clockOffset = stamp + 500 - (started + Date.now()) / 2;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), {status: res.status});
  return data;
}
const act = fn => Promise.resolve().then(fn).catch(error => toast(error.message, {tone: 'error'}));

// ---------------------------------------------------------------- helpers
const active = () => S.conversations.find(c => c.id === S.active);
const conversation = cid => S.conversations.find(c => c.id === cid);
function user(uid) {
  if (uid === BOT) return {uid, name: 'Vela', handle: 'vela', status: 'bot'};
  if (S.user?.uid === uid) return S.user;
  return S.conversations.flatMap(c => c.members).find(m => m.uid === uid) || S.friends.find(f => f.uid === uid) || {uid, name: 'Unknown user', handle: ''};
}
const others = c => (c?.members || []).filter(m => m.uid !== S.user.uid);
const other = c => others(c)[0] || S.user;
const title = c => !c ? 'Conversation' : c.name || (c.kind === 'direct' ? other(c)?.name : others(c).map(m => m.name.split(' ')[0]).join(', ')) || 'Conversation';
const isGroup = c => c?.kind === 'group';
const presenceLabel = u => ({online: 'Online', idle: 'Away', dnd: 'Do not disturb', offline: 'Offline'})[presenceOf(u)] || 'Offline';
function convAvatar(c, size = 'md') {
  if (!isGroup(c)) return avatar(other(c), size);
  const people = others(c).slice(0, 2);
  return `<span class="group-avatar ${size}">${people.map(p => avatar(p, 'xs', {presence: false})).join('')}${people.length < 2 ? `<span class="avatar xs"><span>${icon('users', 12)}</span></span>` : ''}</span>`;
}
const soundCache = new Map();
function sound(name, loop = false) {
  if (S.prefs.sounds === false) return {pause() {}};
  const a = new Audio(assetURL('sounds/' + name + '.mp3'));
  a.loop = loop;
  a.volume = name.startsWith('call_') ? 0.5 : 0.35;
  if (S.prefs.output && a.setSinkId) a.setSinkId(S.prefs.output).catch(() => {});
  a.play().catch(() => {});
  soundCache.set(name, a);
  return a;
}
function notify({title: t, body, tag, cid}) {
  if (S.prefs.notify === false || !('Notification' in window) || Notification.permission !== 'granted' || S.user?.status === 'dnd') return;
  if (document.visibilityState === 'visible' && document.hasFocus() && (!cid || cid === S.active)) return;
  try {const n = new Notification(t, {body: S.prefs.previews === false ? 'New message' : body, tag, icon: assetURL('icons/icon-192.png')}); n.onclick = () => {focus(); if (cid) openChat(cid); n.close();};} catch {}
}
function draftKey(cid) {return 'vela.next.draft.' + S.user.uid + '.' + cid;}
function readJSON(key, fallback) {try {const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback;} catch {return fallback;}}

// ---------------------------------------------------------------- prefs
const systemDark = matchMedia('(prefers-color-scheme: dark)');
function applyPrefs() {
  const p = S.prefs, html = document.documentElement;
  const theme = p.theme === 'system' ? (systemDark.matches ? 'dark' : 'light') : p.theme;
  html.dataset.theme = theme;
  html.style.colorScheme = theme === 'light' ? 'light' : 'dark';
  html.dataset.density = p.compact ? 'compact' : 'comfy';
  html.dataset.motion = p.reduced ? 'reduced' : 'full';
  html.dataset.align = p.bubbles === false ? 'left' : 'bubbles';
  html.style.setProperty('--accent', p.accent || defaults.accent);
  html.style.setProperty('--msg-size', (p.textSize || 15) + 'px');
  const accent = p.accent || defaults.accent;
  const rgb = (accent.match(/[0-9a-f]{2}/ig)||[]).map(h => parseInt(h,16)/255).map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
  html.style.setProperty('--accent-ink', rgb[0]*.2126 + rgb[1]*.7152 + rgb[2]*.0722 > .32 ? '#10121e' : '#fff');
  syncAvatarMotion();
  const color = getComputedStyle(html).getPropertyValue('--bg').trim();
  $$('meta[name=theme-color]').forEach(m => m.setAttribute('content', color));
}
systemDark.addEventListener('change', () => S.prefs.theme === 'system' && applyPrefs());
function loadPrefs() {S.prefs = {...defaults, ...readJSON('vela.next.prefs.' + S.user.uid, {})}; applyPrefs();}
function savePrefs() {
  localStorage.setItem('vela.next.prefs.' + S.user.uid, JSON.stringify(S.prefs));
  applyPrefs();
  if (engine) engine.settings = S.prefs;
  callUI?.update();
}

// ---------------------------------------------------------------- auth
function authScreen(error = '') {
  const signup = authMode === 'signup';
  root.innerHTML = `<main class="auth"><div class="auth-art" aria-hidden="true"><div class="orb a"></div><div class="orb b"></div></div><form class="auth-card" id="auth-form"><img class="auth-logo" src="${assetURL('vela-mark.svg')}" alt=""><h1>${signup ? 'Create your account' : 'Welcome back'}</h1><p class="muted">${signup ? 'Pick a name and username to get started.' : 'Sign in to keep chatting.'}</p>${signup ? '<label class="field"><span>Display name</span><input name="name" autocomplete="name" maxlength="48" required></label>' : ''}<label class="field"><span>${signup ? 'Username' : 'Username or email'}</span><input name="handle" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="100" required></label><label class="field"><span>Password</span><input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="6" required></label><p class="form-error" role="alert">${e(error)}</p><button class="btn primary block" type="submit">${signup ? 'Create account' : 'Sign in'}</button><p class="auth-switch">${signup ? 'Already have an account?' : 'New to Vela?'} <button type="button" class="link" data-toggle>${signup ? 'Sign in' : 'Create an account'}</button></p>${signup ? '' : '<button type="button" class="link subtle" data-reset>Forgot your password?</button>'}</form></main>`;
  const form = $('#auth-form');
  form.querySelector('[data-toggle]').onclick = () => {authMode = signup ? 'login' : 'signup'; authScreen();};
  form.querySelector('[data-reset]')?.addEventListener('click', async () => {
    const v = form.handle.value.trim();
    if (!v.includes('@')) return form.querySelector('.form-error').textContent = 'Enter the email on your account to reset your password.';
    await sendPasswordResetEmail(auth, v).then(() => toast('Password reset email sent.', {tone: 'success'})).catch(err => form.querySelector('.form-error').textContent = err.message);
  });
  form.onsubmit = async ev => {
    ev.preventDefault();
    const handle = form.handle.value.trim().toLowerCase(), email = handle.includes('@') ? handle : handle + '@users.connections.invalid', name = form.name?.value.trim() || '';
    const err = form.querySelector('.form-error');
    if (signup && (!name || !/^[a-z0-9_]{3,20}$/.test(handle))) return err.textContent = 'Use a display name and a username of 3–20 letters, numbers or underscores.';
    form.querySelectorAll('button,input').forEach(x => x.disabled = true);
    err.textContent = '';
    pendingSignup = signup ? {name, handle} : null;
    try {
      await persistAuthSession();
      await (signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, email, form.password.value);
    } catch (error) {
      pendingSignup = null;
      err.textContent = {'auth/invalid-credential': 'That username or password is incorrect.', 'auth/email-already-in-use': 'That username is taken. Sign in instead.', 'auth/too-many-requests': 'Too many attempts. Try again later.', 'auth/network-request-failed': 'Can’t reach sign-in. Check your connection.'}[error.code] || error.message;
      form.querySelectorAll('button,input').forEach(x => x.disabled = false);
    }
  };
}
let pendingSignup = null;
function profileSetup(fbUser, values = {}, error = '') {
  root.innerHTML = `<main class="auth"><div class="auth-art" aria-hidden="true"><div class="orb a"></div><div class="orb b"></div></div><form class="auth-card" id="setup"><img class="auth-logo" src="${assetURL('vela-mark.svg')}" alt=""><h1>Finish your profile</h1><p class="muted">Choose how friends will find you.</p><label class="field"><span>Display name</span><input name="name" maxlength="48" required value="${e(values.name || '')}"></label><label class="field"><span>Username</span><input name="handle" maxlength="20" required autocapitalize="none" value="${e(values.handle || '')}"></label><p class="form-error" role="alert">${e(error)}</p><button class="btn primary block">Continue</button><button type="button" class="link subtle" data-out>Use another account</button></form></main>`;
  $('#setup [data-out]').onclick = () => signOut(auth);
  $('#setup').onsubmit = ev => {
    ev.preventDefault();
    const f = ev.currentTarget, name = f.name.value.trim(), handle = f.handle.value.trim().toLowerCase();
    if (!name || !/^[a-z0-9_]{3,20}$/.test(handle)) return f.querySelector('.form-error').textContent = 'Use a display name and a username of 3–20 letters, numbers or underscores.';
    f.querySelectorAll('button,input').forEach(x => x.disabled = true);
    startup(fbUser, {name, handle});
  };
}
function splash(text = '') {root.innerHTML = `<div class="splash"><img src="${assetURL('vela-mark.svg')}" alt=""><div class="spinner"></div>${text ? `<p>${e(text)}</p>` : ''}</div>`;}

async function startup(fbUser, profile) {
  const current = () => auth.currentUser?.uid === fbUser.uid;
  try {
    const data = await api('/me');
    if (!current()) return;
    S.user = data.user;
    if (!S.user) {
      if (!profile) return profileSetup(fbUser);
      try {S.user = (await api('/me', {method: 'PUT', body: profile})).user;} catch (error) {return profileSetup(fbUser, profile, error.message);}
    }
    loadPrefs();
    S.outbox = readJSON('vela.next.outbox.' + S.user.uid, []);
    engine = new CallEngine({api, user: S.user, settings: S.prefs});
    watch = createWatchTogether({api, engine, S, user, host: () => callUI.stageTileHost()});
    callUI = createCallUI({attachCapture:attachToChat,engine, S, api, user, title, other, conversation, openChat, sound, refresh, savePrefs, watch, notify, profile: showProfile, openSettings: page => settings(page), onChange: () => {renderSideCall(); placeStage(false);}, onClock: status => {const s = $('#side-call small'), c = conversation(engine.info?.conversation); if (s) s.textContent = title(c) + ' · ' + status;}});
    queue = createUploadQueue({api, self: () => S.user, modal, toast, onReady: async (job, {explicit} = {}) => {if (explicit && job.conversation !== S.active) await openChat(job.conversation); if (job.conversation !== S.active || !job.upload) return toast(job.name + ' is ready in Uploads.'); if (!S.uploads.some(u => u.id === job.upload.id)) S.uploads.push(job.upload); renderTray();}});
    shell();
    document.body.append(callUI.float, callUI.ring);
    await api('/session', {method: 'POST'}).catch(() => {});
    await Promise.all([refresh(), api('/preferences').then(d => {S.options = d.preferences || {}; S.convOptions = d.conversations || {};}).catch(() => {}), queue.load().catch(() => {})]);
    renderSidebar();
    const params = new URLSearchParams(location.search);
    if (params.get('message')) jump(params.get('message')).catch(() => {});
    else if (params.get('c') && conversation(params.get('c'))) openChat(params.get('c'));
    else if (params.get('view') === 'friends') {S.view = 'friends'; renderSidebar(); renderFriends();}
    else if (params.get('new')) {renderMain(); newConversation();}
    else if (!mobile()) {const last = localStorage.getItem('vela.next.last.' + S.user.uid); if (last && conversation(last)) openChat(last); else renderMain();}
    else renderMain();
    connectLive();
    clearInterval(refreshTimer);
    refreshTimer = setInterval(() => {if (!document.hidden && navigator.onLine) refresh().catch(() => {});}, 30000);
    outbox.flush();
    registerPWA({toast});
  } catch (error) {
    if (!current()) return;
    if (profile && !S.user) return profileSetup(fbUser, profile, error.message);
    root.innerHTML = `<main class="auth"><div class="auth-card"><img class="auth-logo" src="${assetURL('vela-mark.svg')}" alt=""><h1>${navigator.onLine ? 'Can’t connect' : 'You’re offline'}</h1><p class="muted">${e(navigator.onLine ? error.message : 'Reconnect to load your conversations.')}</p><button class="btn primary block" data-retry>Try again</button><button class="link subtle" data-out>Use another account</button></div></main>`;
    $('[data-retry]').onclick = () => location.reload();
    $('[data-out]').onclick = () => signOut(auth);
  }
}
async function logout() {
  try {await engine?.leave();} catch {}
  await api('/session', {method: 'DELETE'}).catch(() => {});
  await signOut(auth);
  location.reload();
}

// ---------------------------------------------------------------- state
async function refresh() {
  if (refreshing) {dirty = true; return refreshing;}
  const uid = S.user?.uid;
  refreshing = (async () => {
    do {
      dirty = false;
      const data = await api('/state');
      if (S.user?.uid !== uid) return;
      Object.assign(S, {user: data.user, friends: data.friends || [], conversations: data.conversations || [], blocks: data.blocks || [], blockedBy: data.blockedBy || []});
      if (S.active && !active()) {S.active = null; renderMain();}
      renderSidebar();
      if (S.view === 'friends' && !S.active) renderFriends();
      if (S.active) {renderHead(); renderReceipts(); if (S.panel === 'info') renderPanel();}
      callUI?.syncIncoming();
      callUI?.update();
      const unread = S.conversations.reduce((n, c) => n + (S.convOptions[c.id]?.muted ? 0 : +c.unread || 0), 0);
      document.title = (unread ? `(${unread}) ` : '') + 'Vela';
      pwa.badge(unread);
    } while (dirty && S.user?.uid === uid);
  })();
  try {await refreshing;} finally {refreshing = null;}
}

// ---------------------------------------------------------------- shell
function shell() {
  root.innerHTML = `<div class="app">
    <aside class="sidebar" aria-label="Conversations">
      <div class="side-head"><div class="brand"><img src="${assetURL('vela-mark.svg')}" alt=""><strong>Vela</strong></div><div class="side-actions">${iconButton('games', 'Games', 'data-a="games"')}${iconButton('addUser', 'Add friend', 'data-a="add-friend"')}${iconButton('compose', 'New message', 'data-a="compose"')}</div></div>
      <button class="search-trigger" data-a="search">${icon('search', 16)}<span>Search</span><kbd>Ctrl K</kbd></button>
      <nav class="side-tabs" role="tablist"><button role="tab" data-tab="chats">${icon('chats', 16)}Chats<b class="badge" data-badge="chats" hidden></b></button><button role="tab" data-tab="friends">${icon('users', 16)}Friends<b class="badge" data-badge="friends" hidden></b></button></nav>
      <div class="conv-list" id="conv-list" role="list"></div>
      <div id="side-call"></div>
      <div class="me-bar" id="me-bar"></div>
    </aside>
    <main class="main" id="main"></main>
    <aside class="panel" id="panel" hidden></aside>
  </div><div class="drop-zone" hidden><div>${icon('attach', 40)}<strong>Drop to upload</strong><span>Up to 10 files</span></div></div><div class="offline-bar" id="offline-bar" hidden></div>`;
  $$('.side-tabs [data-tab]').forEach(b => b.onclick = () => {S.view = b.dataset.tab; if (S.view === 'friends') {S.active = null; renderFriends();} else if (!S.active) renderMain(); renderSidebar();});
  root.addEventListener('click', onClick);
  bindGlobalKeys();
  bindDrop();
  addEventListener('online', () => {connectLive(); outbox.flush(); connectionBar();});
  addEventListener('offline', connectionBar);
}

function onClick(ev) {
  const el = ev.target.closest('[data-a]');
  if (!el) {
    const conv = ev.target.closest('[data-conv]');
    if (conv) return act(() => openChat(conv.dataset.conv));
    const prof = ev.target.closest('[data-profile]');
    if (prof) return showProfile(prof.dataset.profile, prof);
    const media = ev.target.closest('[data-media]');
    if (media) return openMedia(media);
    const r = ev.target.closest('[data-react]');
    if (r) return act(() => react(r.dataset.react, r.dataset.emoji));
    return;
  }
  const a = el.dataset.a, id = el.dataset.id;
  const handlers = {
    'games': () => act(openGames), 'draw': () => act(openDrawing), 'compose': newConversation, 'add-friend': () => {S.view = 'friends'; S.active = null; S.friendTab = 'add'; renderSidebar(); renderFriends();},
    'search': globalSearch, 'settings': () => settings(), 'status': () => statusMenu(el), 'me': () => meMenu(el),
    'back': () => {S.active = null; document.body.classList.remove('chat-open'); renderMain(); renderSidebar();},
    'call': () => act(() => callUI.start(S.active, 'voice')), 'video': () => act(() => callUI.start(S.active, 'video')),
    'join-call': () => act(() => callUI.join(active().call)), 'go-call': () => callUI.goToCall(),
    'panel': () => togglePanel(el.dataset.panel), 'close-panel': () => togglePanel(null),
    'conv-menu': () => conversationMenu(el, id || S.active), 'older': () => act(() => loadMessages(true)),
    'latest': () => {S.detached ? act(() => loadMessages()) : scrollLatest(true);},
    'reply': () => startReply(id), 'edit': () => startEdit(id), 'react-menu': () => reactMenu(el, id), 'msg-menu': () => messageMenu(el, id),
    'retry': () => {const m = S.outbox.find(x => x.id === id); if (m) {m.failed = false; m.retryAt = 0; outbox.flush(); renderMessages();}},
    'discard': () => {S.outbox = S.outbox.filter(x => x.id !== id); persistOutbox(); renderMessages();},
    'cancel-reply': () => {S.reply = null; renderReply();}, 'attach': () => attachMenu(el), 'chat-camera': openComposerCamera, 'emoji': () => openPicker(el, {tab: 'emoji', api, onEmoji: insertText, onGif: sendGif,owner:S.user.uid}),
    'gif': () => openPicker(el, {tab: 'gif', api, onEmoji: insertText, onGif: sendGif,owner:S.user.uid}), 'remove-upload': () => {S.uploads = S.uploads.filter(u => u.id !== id); renderTray();},
    'friend-tab': () => {S.friendTab = el.dataset.tab; renderFriends();}, 'message-user': () => act(() => chatWith(id)), 'call-user': () => act(async () => {await chatWith(id); await callUI.start(S.active, 'voice');}),
    'friend-menu': () => friendMenu(el, id), 'accept': () => friendAction(id, 'accept'), 'decline': () => friendAction(id, 'decline'), 'cancel': () => friendAction(id, 'cancel'),
    'unblock': () => act(async () => {await api('/blocks', {method: 'POST', body: {target: id, blocked: false}}); await refresh(); renderFriends();}),
    'jump': () => act(() => jump(id)), 'install': () => act(() => pwa.install()), 'uploads': () => queue.open(), 'saved': savedMessages,
    'mute-call': () => callUI.toggleMute(), 'deafen-call': () => callUI.toggleDeafen(), 'leave-call': () => callUI.leave(),
    'group-add': () => groupAdd(), 'group-rename': () => groupRename(), 'group-leave': () => groupLeave(), 'member-menu': () => memberMenu(el, id),
    'unread-jump': () => scrollLatest(true)
  };
  handlers[a]?.();
}

// ---------------------------------------------------------------- sidebar
function renderSidebar() {
  if (!$('#conv-list')) return;
  $$('.side-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === S.view && (S.view === 'chats' || !S.active)));
  const pending = S.friends.filter(f => f.status === 'pending' && f.requested_by !== S.user.uid).length;
  const fb = $('[data-badge="friends"]'); fb.hidden = !pending; fb.textContent = pending;
  const unreadConvs = S.conversations.filter(c => +c.unread && !S.convOptions[c.id]?.muted).length;
  const cb = $('[data-badge="chats"]'); cb.hidden = !unreadConvs; cb.textContent = unreadConvs;
  const pin = c => S.convOptions[c.id]?.pinned ? 1 : 0;
  const list = [...S.conversations].sort((a, b) => pin(b) - pin(a) || (b.updated || 0) - (a.updated || 0));
  const outgoing = id => S.outbox.filter(m => m.conversation === id).at(-1);
  $('#conv-list').innerHTML = list.length ? list.map(c => {
    const opt = S.convOptions[c.id] || {}, unread = +c.unread || 0, last = outgoing(c.id);
    const typing = [...typingPeople].some(([k]) => k.startsWith(c.id + ':'));
    const preview = typing ? '<em class="typing-text">typing…</em>' : e(last ? 'You: ' + previewText(last.text, last.attachment) : c.preview || (isGroup(c) ? others(c).length + 1 + ' members' : 'Say hi 👋'));
    const inCall = c.call && c.call.status !== 'ended';
    return `<button class="conv ${c.id === S.active ? 'on' : ''} ${unread && !opt.muted ? 'unread' : ''} ${opt.muted ? 'muted' : ''}" data-conv="${e(c.id)}" role="listitem" aria-current="${c.id === S.active}">${convAvatar(c)}<span class="conv-text"><span class="conv-top"><strong>${e(title(c))}</strong>${opt.pinned ? icon('pin', 12) : ''}${opt.muted ? icon('bellOff', 12) : ''}<time>${e(shortTime(c.updated))}</time></span><span class="conv-bottom">${inCall ? `<span class="in-call-tag">${icon('phone', 12)} In call</span>` : `<span class="conv-preview">${preview}</span>`}${unread && !opt.muted ? `<b class="badge">${unread > 99 ? '99+' : unread}</b>` : ''}</span></span></button>`;
  }).join('') : `<div class="empty small">${icon('chats', 28)}<p>No conversations yet</p><button class="btn primary small" data-a="compose">Start a chat</button></div>`;
  renderEmoji($('#conv-list'));
  renderMe();
}
function renderMe() {
  const u = S.user;
  $('#me-bar').innerHTML = `<button class="me" data-a="me" aria-label="Your account">${avatar(u, 'sm')}<span><strong>${e(u.name)}</strong><small>${e(presenceLabel({...u, last_seen: Date.now()}))}</small></span></button><div class="me-actions">${iconButton(S.prefs.muted ? 'micOff' : 'mic', S.prefs.muted ? 'Unmute' : 'Mute', `data-a="mute-call" class="icon-btn ${S.prefs.muted ? 'off' : ''}"`, 18)}${iconButton('settings', 'Settings', 'data-a="settings"', 18)}</div>`;
}
function renderSideCall() {
  const box = $('#side-call');
  if (!box) return;
  const info = engine?.info;
  if (!info) {box.innerHTML = ''; delete box.dataset.call; return;}
  if (box.dataset.call !== info.id) {
    box.dataset.call = info.id;
    box.innerHTML = `<div class="side-call"><button class="sc-info" data-a="go-call"><span class="live-dot"></span><span><strong></strong><small></small></span></button><div class="sc-actions">${iconButton('mic', 'Mute', 'data-a="mute-call" data-sc="mute"', 18)}${iconButton('headphones', 'Deafen', 'data-a="deafen-call" data-sc="deafen"', 18)}${iconButton('hangup', 'Leave call', 'data-a="leave-call" class="icon-btn danger"', 18)}</div></div>`;
  }
  const c = conversation(info.conversation);
  const set = (sel, text) => {const n = box.querySelector(sel); if (n && n.textContent !== text) n.textContent = text;};
  set('strong', engine.status === 'Connected' ? 'Connected' : engine.status || 'Connecting');
  if (!box.querySelector('small').textContent) set('small', title(c));
  const flip = (sel, on, ic, label) => {const b = box.querySelector(sel); if (b.dataset.on !== String(on)) {b.dataset.on = on; b.innerHTML = icon(ic, 18); b.classList.toggle('off', on); b.setAttribute('aria-label', label); b.dataset.tip = label;}};
  flip('[data-sc="mute"]', engine.muted, engine.muted ? 'micOff' : 'mic', engine.muted ? 'Unmute' : 'Mute');
  flip('[data-sc="deafen"]', engine.deafened, engine.deafened ? 'deafen' : 'headphones', engine.deafened ? 'Undeafen' : 'Deafen');
  const mb = $('#me-bar [data-a="mute-call"]'); if (mb && mb.dataset.on !== String(engine.muted)) {mb.dataset.on = engine.muted; mb.innerHTML = icon(engine.muted ? 'micOff' : 'mic', 18); mb.classList.toggle('off', engine.muted);}
}
function statusMenu(anchor) {
  const set = status => act(async () => {S.user = (await api('/me', {method: 'PUT', body: {status}})).user; renderMe();});
  menu(anchor, [{header: 'Status'}, ...[['online', 'Online', 'dot'], ['idle', 'Away', 'idle'], ['dnd', 'Do not disturb', 'dnd', 'Mutes notifications and calls'], ['invisible', 'Invisible', 'invisible', 'Appear offline']].map(([v, l, ic, hint]) => ({label: l, icon: ic, hint, active: (S.user.status || 'online') === v, run: () => set(v)}))]);
}
function meMenu(anchor) {
  menu(anchor, [{html: `<div class="menu-profile">${avatar(S.user, 'lg')}<div><strong>${e(S.user.name)}</strong><small>@${e(S.user.handle)}</small></div></div>`}, 'sep', {label: 'Set status', icon: 'dot', run: () => statusMenu(anchor)}, {label: 'Edit profile', icon: 'profile', run: () => settings('profile')}, {label: 'Saved messages', icon: 'bookmark', run: savedMessages}, {label: 'Uploads', icon: 'download', run: () => queue.open()}, ...(!pwa.standalone() ? [{label: 'Install app', icon: 'phoneDevice', run: () => pwa.canInstall() ? act(() => pwa.install()) : settings('app')}] : []), 'sep', {label: 'Settings', icon: 'settings', run: () => settings()}, {label: 'Log out', icon: 'logout', danger: true, run: logout}], {});
}
function settings(page) {return openSettings({S, api, savePrefs, refresh, logout, pwa, engine, user, options: () => S.options}, page);}

// ---------------------------------------------------------------- main views
function renderMain() {
  const main = $('#main');
  if (!main) return;
  document.body.classList.toggle('chat-open', !!S.active);
  if (S.view === 'friends' && !S.active) return renderFriends();
  if (!S.active) {
    main.innerHTML = `<div class="empty-main"><div class="empty-art">${icon('chats', 44, 1.6)}</div><h2>Your messages</h2><p class="muted">Pick a conversation or start a new one. Calls, screen sharing and watching together all happen right inside the chat.</p><div class="empty-actions"><button class="btn primary" data-a="compose">${icon('compose', 18)} New message</button><button class="btn ghost" data-a="add-friend">${icon('addUser', 18)} Add a friend</button></div></div>`;
    togglePanel(null, true);
    placeStage();
    return;
  }
  const c = active();
  main.innerHTML = `<header class="chat-head" id="chat-head"></header><div class="call-slot" id="call-slot"></div><div class="thread-wrap"><div class="thread" id="thread" tabindex="-1" aria-label="Messages" role="log"><div class="thread-inner"><button class="load-older" data-a="older" hidden>Load earlier messages</button><div class="thread-intro"></div><div id="messages"></div></div></div><button class="jump-latest" data-a="latest" hidden>${icon('arrowDown', 16)}<span>Jump to latest</span></button></div><div class="typing" id="typing" aria-live="polite"></div>${c.communicationBlocked ? `<div class="blocked-note">${icon('lock', 16)} You can’t message this person.</div>` : composerHTML()}`;
  renderHead();
  $('.thread-intro').innerHTML = `<div class="intro">${isGroup(c) ? convAvatar(c, 'xl') : avatar(other(c), 'xl', {presence: false})}<h2>${e(title(c))}</h2><p class="muted">${isGroup(c) ? `This is the start of the group with ${e(others(c).map(m => m.name).join(', '))}.` : `This is the beginning of your conversation with ${e(other(c).name)}.`}</p></div>`;
  bindComposer();
  bindThread();
  placeStage();
  if (S.panel) renderPanel();
}
function renderHead() {
  const c = active(), head = $('#chat-head');
  if (!c || !head) return;
  const typing = [...typingPeople.keys()].filter(k => k.startsWith(c.id + ':')).map(k => user(k.split(':')[1]).name);
  const sub = typing.length ? `<span class="typing-text">${e(typing.join(', '))} ${typing.length > 1 ? 'are' : 'is'} typing…</span>` : isGroup(c) ? `${others(c).length + 1} members · ${others(c).filter(online).length} online` : presenceLabel(other(c));
  const inCall = c.call && c.call.status !== 'ended', mine = engine?.info?.conversation === c.id;
  head.innerHTML = `<button class="icon-btn back" data-a="back" aria-label="Back">${icon('back', 22)}</button><button class="head-id" data-a="panel" data-panel="info">${convAvatar(c)}<span><strong>${e(title(c))}</strong><small>${sub}</small></span></button><div class="head-actions">${inCall && !mine ? `<button class="btn success small" data-a="join-call">${icon('phone', 16)} Join call</button>` : ''}${iconButton('phone', 'Voice call', 'data-a="call"')}${iconButton('video', 'Video call', 'data-a="video"')}<span class="divider"></span>${iconButton('search', 'Search in conversation', `data-a="panel" data-panel="search" class="icon-btn ${S.panel === 'search' ? 'on' : ''}"`)}${iconButton('pin', 'Pinned messages', `data-a="panel" data-panel="pins" class="icon-btn ${S.panel === 'pins' ? 'on' : ''} hide-sm"`)}${iconButton('image', 'Photos & files', `data-a="panel" data-panel="media" class="icon-btn ${S.panel === 'media' ? 'on' : ''} hide-sm"`)}${iconButton('info', 'Details', `data-a="panel" data-panel="info" class="icon-btn ${S.panel === 'info' ? 'on' : ''}"`)}</div>`;
}
function placeStage(rerender = true) {
  if (!callUI) return;
  const slot = $('#call-slot'), info = engine.info;
  if (info && S.active === info.conversation && slot) {if (callUI.stage.parentElement !== slot && !callUI.stage.classList.contains('in-pip')) slot.append(callUI.stage);}
  else if (callUI.stage.parentElement && !callUI.stage.classList.contains('in-pip') && !document.body.contains($('.pip-placeholder'))) callUI.stage.remove();
  document.body.classList.toggle('stage-here', !!(info && S.active === info.conversation));
  if (info && rerender) callUI.update();
}

// ---------------------------------------------------------------- open chat / messages
async function openChat(cid) {
  if (!conversation(cid)) return;
  if (S.active !== cid) {
    saveDraft();
    stopTyping();
    S.active = cid; S.view = 'chats'; S.reply = null; S.editing = null; S.uploads = []; S.detached = false; S.highlight = null;
    const cached = cache.get(cid);
    S.messages = cached?.messages || [];
    S.more = !!cached?.more;
    localStorage.setItem('vela.next.last.' + S.user.uid, cid);
    const url = new URL(location.href); url.searchParams.delete('message'); url.searchParams.set('c', cid); history.replaceState(null, '', url);
    renderMain();
    if (cached) renderMessages({toBottom: true});
  }
  renderSidebar();
  if (!mobile()) $('#composer')?.focus({preventScroll: true});
  const loading = loadMessages();
  markRead(cid);
  await loading;
}
function markRead(cid) {
  const c = conversation(cid);
  if (c && +c.unread) {c.unread = 0; renderSidebar();}
  api('/conversations/' + encodeURIComponent(cid) + '/read', {method: 'POST'}).catch(() => {});
}
async function chatWith(uid) {
  const existing = S.conversations.find(c => c.kind === 'direct' && c.members.some(m => m.uid === uid));
  if (existing) return openChat(existing.id);
  const r = await api('/conversations', {method: 'POST', body: {members: [uid]}});
  await refresh();
  await openChat(r.id);
}
let loadToken = 0;
async function loadMessages(older = false) {
  const cid = S.active;
  if (!cid) return;
  const token = ++loadToken;
  const q = older ? '?' + new URLSearchParams({before: String(S.messages[0]?.created || Date.now()), beforeId: S.messages[0]?.id || '￿', limit: '60'}) : '?limit=80';
  try {
    const r = await api('/conversations/' + encodeURIComponent(cid) + '/messages' + q);
    if (cid !== S.active || (token !== loadToken && !older)) return;
    await hydrate(r.messages);
    if (cid !== S.active) return;
    if (older) {
      const ids = new Set(S.messages.map(m => m.id));
      S.messages = [...r.messages.filter(m => !ids.has(m.id)), ...S.messages];
      S.more = r.more;
      renderMessages({keepAnchor: true});
    } else {
      S.messages = r.messages;
      S.more = r.more;
      const wasDetached = S.detached;
      S.detached = false;
      cache.set(cid, {messages: S.messages, more: S.more});
      renderMessages({toBottom: wasDetached || undefined});
    }
  } catch (error) {
    if (cid === S.active) toast('Couldn’t load messages: ' + error.message, {tone: 'error'});
  }
}
async function hydrate(messages) {
  const ids = [...new Set(messages.flatMap(m => customEmojiIds(m.text || '').concat(m.attachment?.expressionId ? [m.attachment.expressionId] : [])))].filter(id => !expressionURL(id));
  for (let i = 0; i < ids.length; i += 100) setExpressionLinks((await api('/expression-links', {method: 'POST', body: {ids: ids.slice(i, i + 100)}}).catch(() => ({}))).links);
  for (const m of messages) if (m.attachment?.expressionId) m.attachment.url = expressionURL(m.attachment.expressionId) || m.attachment.url;
  const files = messages.flatMap(m => m.attachment?.kind === 'files' ? m.attachment.files : [m.attachment]).filter(a => a && !a.kind && !a.url);
  for (let i = 0; i < files.length; i += 50) {
    const batch = files.slice(i, i + 50);
    const data = await api('/file-links', {method: 'POST', body: {ids: batch.map(a => a.id)}}).catch(() => ({links: {}}));
    for (const a of batch) a.url = data.links?.[a.id];
  }
}

// ---------------------------------------------------------------- render messages
function attachmentsOf(a) {return !a ? [] : a.kind === 'files' ? a.files : [a];}
function mediaHTML(m) {
  const list = attachmentsOf(m.attachment);
  if (!list.length) return '';
  const media = list.filter(a => !a.kind && (a.type?.startsWith('image/') || a.type?.startsWith('video/')));
  const special = list.filter(a => a.kind);
  const other = list.filter(a => !a.kind && !media.includes(a));
  let html = '';
  for (const a of special) {
    if (a.kind === 'gif' || a.kind === 'sticker' || a.kind === 'emoji') html += `<button class="media-single gif" data-media data-src="${e(safeURL(a.url) || '')}" data-name="${e(a.name || 'GIF')}"><img src="${e(safeURL(a.url) || '')}" alt="${e(a.name || '')}" loading="lazy" referrerpolicy="no-referrer"></button>`;
    else html += `<div class="file-card">${icon('sparkles', 22)}<span><strong>Vela bot</strong><small>${e(a.title || a.name || 'Bot message')}</small></span></div>`;
  }
  if (media.length) {
    const shown = media.slice(0, 5), extra = media.length - shown.length;
    html += `<div class="media-grid n${Math.min(shown.length, 5)}">${shown.map((a, i) => {
      const src = a.url || '';
      const video = a.type.startsWith('video/');
      const more = i === shown.length - 1 && extra > 0 ? `<span class="more-overlay">+${extra}</span>` : '';
      const ratio = media.length === 1 && a.width && a.height ? ` style="aspect-ratio:${a.width}/${a.height}"` : '';
      if (video && media.length === 1) return `<div class="media-cell video-cell"${ratio}><video src="${e(src)}" ${a.poster ? `poster="${e(a.poster)}"` : ''} controls playsinline preload="${a.poster ? 'none' : 'metadata'}"></video><button class="media-expand icon-btn" data-media data-video="1" data-src="${e(src)}" data-name="${e(a.name)}" aria-label="Open video">${icon('expand', 16)}</button></div>`;
      return `<button class="media-cell" data-media ${video ? 'data-video="1"' : ''} data-src="${e(src)}" data-name="${e(a.name)}" aria-label="Open ${e(a.name)}"${ratio}>${video ? (a.poster ? `<img src="${e(a.poster)}" alt="">` : `<video src="${e(src)}#t=0.5" preload="metadata" muted></video>`) + `<span class="play-badge">${icon('play', 18)}</span>` : src ? `<img src="${e(src)}" alt="${e(a.name)}" loading="lazy" draggable="false">` : `<span class="media-loading"></span>`}${more}</button>`;
    }).join('')}${extra > 0 ? media.slice(5).map(a => `<span hidden data-media data-src="${e(a.url || '')}" data-name="${e(a.name)}" ${a.type.startsWith('video/') ? 'data-video="1"' : ''}></span>`).join('') : ''}</div>`;
  }
  for (const a of other) {
    const src = a.url || '';
    if (a.type?.startsWith('audio/')) html += `<div class="audio-card">${icon('audio', 20)}<audio src="${e(src)}" controls preload="none"></audio></div>`;
    else html += `<a class="file-card" href="${e(src)}" download="${e(a.name)}" target="_blank" rel="noopener"><span class="file-icon">${icon(a.type === 'application/pdf' ? 'doc' : 'file', 22)}</span><span><strong>${e(a.name)}</strong><small>${bytes(a.size || 0)} · ${e((a.name.split('.').pop() || 'file').toUpperCase())}</small></span>${icon('download', 18)}</a>`;
  }
  return html;
}
function reactionsHTML(m) {
  const groups = new Map();
  for (const r of m.reactions || []) {if (!groups.has(r.emoji)) groups.set(r.emoji, []); groups.get(r.emoji).push(r.uid);}
  if (!groups.size) return '';
  return `<div class="reactions">${[...groups].map(([emoji, uids]) => `<button class="reaction ${uids.includes(S.user.uid) ? 'mine' : ''}" data-react="${e(m.id)}" data-emoji="${emoji}" title="${e(uids.map(u => user(u).name).join(', '))}">${emoji}<span>${uids.length}</span></button>`).join('')}<button class="reaction add" data-a="react-menu" data-id="${e(m.id)}" aria-label="Add reaction">${icon('react', 15)}</button></div>`;
}
function messageHTMLFor(m, prev, next, byId, c) {
  const mine = isMine(m);
  const close = (a, b) => a && b && a.sender === b.sender && Math.abs(a.created - b.created) < 300000 && dayLabel(a.created) === dayLabel(b.created) && !b.deleted && !a.deleted && !b.reply_to;
  const first = !close(prev, m) || !!m.reply_to, last = !close(m, next);
  const sender = user(m.sender);
  const reply = m.reply_to ? byId.get(m.reply_to) : null;
  const status = m.failed ? 'failed' : m.pending ? 'pending' : '';
  const showName = !mine && (isGroup(c) || S.prefs.bubbles === false) && first;
  const left = S.prefs.bubbles === false;
  const text = m.deleted ? '<em class="muted">This message was deleted</em>' : m.text ? messageHTML(m.text) : '';
  const edit = S.editing === m.id;
  return `<article class="msg ${mine ? 'mine' : 'theirs'} ${first ? 'first' : ''} ${last ? 'last' : ''} ${status} ${S.highlight === m.id ? 'flash' : ''} ${m.deleted ? 'deleted' : ''}" data-id="${e(m.id)}">
    <div class="msg-gutter">${(!mine || left) && first ? `<button class="msg-avatar" data-profile="${e(m.sender)}" aria-label="${e(sender.name)}">${avatar(sender, 'sm', {presence: false})}</button>` : `<time class="msg-hover-time">${time(m.created)}</time>`}</div>
    <div class="msg-col">
      ${showName || (left && first) ? `<div class="msg-name"><button data-profile="${e(m.sender)}">${e(sender.name)}</button><time title="${e(new Date(m.created).toLocaleString())}">${time(m.created)}</time></div>` : ''}
      ${reply || m.reply_to ? `<button class="reply-quote" data-a="jump" data-id="${e(m.reply_to)}">${icon('reply', 13)}<b>${e(reply ? user(reply.sender).name : 'Original message')}</b><span>${e(reply ? previewText(reply.text, reply.attachment) || 'Attachment' : 'Tap to view')}</span></button>` : ''}
      ${edit ? `<form class="edit-box" data-edit="${e(m.id)}"><textarea rows="1" maxlength="4000">${e(m.text)}</textarea><div class="edit-help">Esc to <button type="button" class="link" data-edit-cancel>cancel</button> · Enter to <button class="link">save</button></div></form>` : text ? `<div class="bubble"><div class="message-text">${text}</div>${m.pinned ? `<span class="pin-flag" title="Pinned">${icon('pin', 11)}</span>` : ''}</div>` : ''}
      ${m.deleted ? '' : mediaHTML(m)}
      ${reactionsHTML(m)}
      <div class="msg-meta">${m.edited && !m.deleted ? '<span>Edited</span>' : ''}${status === 'failed' ? `<span class="fail">${icon('alert', 13)} Not sent · <button class="link" data-a="retry" data-id="${e(m.id)}">Retry</button> · <button class="link" data-a="discard" data-id="${e(m.id)}">Delete</button></span>` : status === 'pending' ? `<span>${navigator.onLine ? 'Sending…' : 'Waiting for connection'}</span>` : ''}</div>
    </div>
    ${m.deleted || status ? '' : `<div class="msg-tools" role="toolbar" aria-label="Message actions">${QUICK.slice(0, 3).map(x => `<button class="quick" data-react="${e(m.id)}" data-emoji="${x}" aria-label="React ${x}">${x}</button>`).join('')}${iconButton('react', 'Add reaction', `data-a="react-menu" data-id="${e(m.id)}"`, 17)}${iconButton('reply', 'Reply', `data-a="reply" data-id="${e(m.id)}"`, 17)}${mine && m.text ? iconButton('edit', 'Edit', `data-a="edit" data-id="${e(m.id)}"`, 17) : ''}${iconButton('more', 'More', `data-a="msg-menu" data-id="${e(m.id)}"`, 17)}</div>`}
  </article>`;
}
function renderMessages({toBottom, keepAnchor} = {}) {
  const box = $('#messages'), scroller = $('#thread');
  if (!box || !scroller) return;
  const c = active();
  const atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
  const anchor = keepAnchor ? {h: scroller.scrollHeight, t: scroller.scrollTop} : null;
  const pending = S.outbox.filter(m => m.conversation === S.active && !S.messages.some(x => x.id === m.id));
  const all = [...S.messages, ...pending];
  const byId = new Map(all.map(m => [m.id, m]));
  let day = '', html = '';
  const firstUnread = c && c._unreadFrom ? all.find(m => m.created > c._unreadFrom && m.sender !== S.user.uid)?.id : null;
  all.forEach((m, i) => {
    const d = dayLabel(m.created);
    if (d !== day) {html += `<div class="day-sep"><span>${e(d)}</span></div>`; day = d;}
    if (m.id === firstUnread) html += '<div class="unread-sep"><span>New</span></div>';
    html += messageHTMLFor(m, all[i - 1], all[i + 1], byId, c);
  });
  box.innerHTML = html;
  renderEmoji(box);
  $('.load-older').hidden = !S.more;
  $('.thread-intro').hidden = S.more;
  renderReceipts();
  bindEditBox();
  if (anchor) scroller.scrollTop = scroller.scrollHeight - anchor.h + anchor.t;
  else if (S.highlight) box.querySelector(`[data-id="${CSS.escape(S.highlight)}"]`)?.scrollIntoView({block: 'center'});
  else if (toBottom !== false && (toBottom || atBottom || !S.messages.length)) scroller.scrollTop = scroller.scrollHeight;
  // Images load after layout; keep the thread pinned to the bottom while they do.
  if (!anchor && !S.highlight && (toBottom || atBottom)) box.querySelectorAll('img').forEach(img => !img.complete && img.addEventListener('load', () => {if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 400) scroller.scrollTop = scroller.scrollHeight;}, {once: true}));
  syncJump();
  if (S.panel === 'media') renderPanel();
}
function renderReceipts() {
  $$('.receipt').forEach(x => x.remove());
  const c = active();
  if (!c) return;
  const mine = [...S.messages].reverse().find(m => m.sender === S.user.uid && !m.deleted);
  if (!mine || S.outbox.some(m => m.conversation === c.id)) return;
  const node = $(`#messages [data-id="${CSS.escape(mine.id)}"] .msg-meta`);
  if (!node) return;
  const readers = others(c).filter(p => p.last_read >= mine.created);
  const r = document.createElement('span');
  r.className = 'receipt' + (readers.length ? ' read' : '');
  r.innerHTML = readers.length ? icon('read', 13) + (isGroup(c) ? `Seen by ${e(readers.map(p => p.name.split(' ')[0]).join(', '))}` : 'Seen') : icon('check', 13) + 'Delivered';
  node.append(r);
}
function bindThread() {
  const scroller = $('#thread');
  let loadingOlder = false, stick = true;
  new ResizeObserver(() => {if (stick && !S.highlight) scroller.scrollTop = scroller.scrollHeight;}).observe(scroller);
  new ResizeObserver(() => {if (stick && !S.highlight) scroller.scrollTop = scroller.scrollHeight;}).observe($('#messages'));
  scroller.addEventListener('scroll', () => {
    stick = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
    syncJump();
    if (scroller.scrollTop < 200 && S.more && !loadingOlder) {loadingOlder = true; loadMessages(true).finally(() => loadingOlder = false);}
  }, {passive: true});
  scroller.addEventListener('dblclick', ev => {const m = ev.target.closest('.msg'); if (m && !ev.target.closest('button,a,video,textarea') && !m.classList.contains('deleted')) act(() => react(m.dataset.id, '❤️'));});
  scroller.addEventListener('contextmenu', ev => {const m = ev.target.closest('.msg'); if (m && !ev.target.closest('a,video,textarea') && !m.classList.contains('deleted')) {ev.preventDefault(); messageMenu(null, m.dataset.id, ev.clientX, ev.clientY);}});
  let press;
  scroller.addEventListener('touchstart', ev => {const m = ev.target.closest('.msg'); if (!m || ev.target.closest('button,a,video')) return; press = setTimeout(() => {navigator.vibrate?.(10); const t = ev.touches[0]; messageMenu(null, m.dataset.id, t.clientX, t.clientY);}, 480);}, {passive: true});
  ['touchend', 'touchmove'].forEach(x => scroller.addEventListener(x, () => clearTimeout(press), {passive: true}));
}
function syncJump() {
  const s = $('#thread'), j = $('.jump-latest');
  if (!s || !j) return;
  const far = s.scrollHeight - s.scrollTop - s.clientHeight > 600;
  j.hidden = !(far || S.detached);
  j.querySelector('span').textContent = S.detached ? 'Jump to present' : 'Jump to latest';
}
function scrollLatest(smooth) {const s = $('#thread'); if (s) s.scrollTo({top: s.scrollHeight, behavior: smooth && S.prefs.reduced !== true ? 'smooth' : 'auto'});}
function openMedia(el) {
  const all = $$('#messages [data-media], #panel [data-media]').filter(x => x.dataset.src);
  const thread = all.filter(x => x.closest('#messages')), pool = el.closest('#panel') ? all.filter(x => x.closest('#panel')) : thread;
  const items = pool.map(x => {const msg = x.closest('.msg'), m = msg && S.messages.find(y => y.id === msg.dataset.id); return {src: x.dataset.src, name: x.dataset.name, video: !!x.dataset.video, sender: m ? user(m.sender).name : '', when: m ? dayLabel(m.created) + ' ' + time(m.created) : ''};});
  const seen = new Set(), unique = items.filter(x => !seen.has(x.src) && seen.add(x.src));
  lightbox(unique, Math.max(0, unique.findIndex(x => x.src === el.dataset.src)));
}

// ---------------------------------------------------------------- composer
function composerHTML() {
  return `<form class="composer" id="composer-form" autocomplete="off"><div id="reply-bar"></div><div class="tray" id="tray"></div><div class="composer-row">${iconButton('plus', 'Attach files', 'data-a="attach" class="icon-btn attach-btn"')}${iconButton('camera', 'Open camera', 'data-a="chat-camera" class="icon-btn camera-btn"', 20)}<div class="v-create">${iconButton('brush','Draw','data-a="draw"',19)}${iconButton('games','Play a game','data-a="games"',20)}</div><div class="input-wrap"><textarea id="composer" rows="1" maxlength="4000" placeholder="Message ${e(title(active()))}" aria-label="Message"></textarea><div class="input-tools"><button type="button" class="icon-btn" aria-label="GIFs" data-tip="GIFs" data-a="gif" data-picker-toggle><span class="gif-label">GIF</span></button>${iconButton('emoji', 'Emoji', 'data-a="emoji" data-picker-toggle', 20)}</div></div><button class="send" type="submit" aria-label="Send" data-tip="Send">${icon('send', 20)}</button></div><input type="file" id="file-input" multiple hidden></form>`;
}
function bindComposer() {
  const input = $('#composer'), form = $('#composer-form');
  if (!input) return;
  input.value = localStorage.getItem(draftKey(S.active)) || '';
  const grow = () => {input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 220) + 'px'; form.classList.toggle('has-text', !!input.value.trim() || S.uploads.length > 0);};
  grow();
  input.addEventListener('input', () => {grow(); pulseTyping(); clearTimeout(input._d); input._d = setTimeout(saveDraft, 400);});
  input.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && !(mobile() && 'ontouchstart' in window)) {ev.preventDefault(); form.requestSubmit();}
    if (ev.key === 'ArrowUp' && !input.value) {const last = [...S.messages].reverse().find(m => m.sender === S.user.uid && m.text && !m.deleted); if (last) {ev.preventDefault(); startEdit(last.id);}}
    if (ev.key === 'Escape') {if (S.reply) {S.reply = null; renderReply();}}
  });
  input.addEventListener('paste', ev => {const files = [...ev.clipboardData.files]; if (files.length) {ev.preventDefault(); uploadFiles(files);}});
  form.onsubmit = ev => {ev.preventDefault(); act(send);};
  $('#file-input').onchange = ev => {uploadFiles([...ev.target.files]); ev.target.value = '';};
  renderReply();
  renderTray();
}
function saveDraft() {const input = $('#composer'); if (!input || !S.active) return; input.value.trim() ? localStorage.setItem(draftKey(S.active), input.value) : localStorage.removeItem(draftKey(S.active));}
function insertText(text) {
  const input = $('#composer');
  if (!input) return;
  const s = input.selectionStart ?? input.value.length;
  input.value = input.value.slice(0, s) + text + input.value.slice(input.selectionEnd ?? s);
  input.selectionStart = input.selectionEnd = s + text.length;
  input.dispatchEvent(new Event('input'));
  input.focus();
}
async function openComposerCamera() {
  const cid = S.active;
  if (!cid || active()?.communicationBlocked) return;
  const {openChatCamera} = await import('./chat-camera.js');
  if (S.active !== cid || active()?.communicationBlocked) return;
  openChatCamera({preferred: S.prefs.camera, onAttach: file => {
    if (S.active !== cid || active()?.communicationBlocked) return toast('Return to the original conversation to capture a new photo or video.');
    void uploadFiles([file]);
  }});
}
function attachToChat(cid,file) {
  if (S.active !== cid || !active() || active().communicationBlocked) {
    toast('Return to the original conversation to attach this.');return false;
  }
  if (S.uploads.length + S.uploading.length >= 10) {toast('Send your current attachments first.');return false;}
  void uploadFiles([file]);return true;
}
async function openDrawing(){
  const cid=S.active;
  if(!active() || active().communicationBlocked)return;
  const {openPaper}=await import('./studio/paper.js');
  if(S.active===cid&&active()&&!active().communicationBlocked)openPaper(file=>attachToChat(cid,file));
}
function gameContext(){return {api,S,user,friendId:active()?.kind==='direct'?other(active()).uid:''};}
async function openGames(){
  const {openArcade}=await import('./studio/arcade.js');
  if(S.user)openArcade(gameContext());
}
function attachMenu(anchor) {
  menu(anchor, [{label:'Draw',icon:'brush',run:()=>act(openDrawing)}, {label:'Play a game',icon:'games',run:()=>act(openGames)}, 'sep', {label: 'Upload a file', icon: 'attach', hint: 'Up to 10 files', run: () => $('#file-input').click()}, {label: 'Camera', icon: 'camera', run: openComposerCamera}, {label: 'Photo or video', icon: 'image', run: () => {const f = $('#file-input'); f.accept = 'image/*,video/*'; f.click(); setTimeout(() => f.accept = '', 1000);}}, {label: 'GIF', icon: 'gif', run: () => openPicker($('[data-a="gif"]'), {tab: 'gif', api, onEmoji: insertText, onGif: sendGif,owner:S.user.uid})}, 'sep', {label: 'Upload manager', icon: 'download', run: () => queue.open()}]);
}
function renderReply() {
  const bar = $('#reply-bar');
  if (!bar) return;
  bar.innerHTML = S.reply ? `<div class="reply-bar">${icon('reply', 16)}<span>Replying to <b>${e(user(S.reply.sender).name)}</b> <span class="muted">${e(previewText(S.reply.text, S.reply.attachment).slice(0, 120))}</span></span>${iconButton('close', 'Cancel reply', 'data-a="cancel-reply"', 16)}</div>` : '';
}
function renderTray() {
  const tray = $('#tray');
  if (!tray) return;
  tray.innerHTML = [...S.uploading.map(u => `<div class="tray-item busy"><span class="tray-thumb">${u.preview ? `<img src="${e(u.preview)}" alt="">` : icon('file', 22)}<svg viewBox="0 0 36 36" class="ring"><circle cx="18" cy="18" r="15"/><circle cx="18" cy="18" r="15" style="stroke-dashoffset:${94 - 94 * (u.progress || 0) / 100}"/></svg></span><span class="tray-name">${e(u.name)}</span></div>`), ...S.uploads.map(u => `<div class="tray-item"><span class="tray-thumb">${u.type?.startsWith('image/') && u.url ? `<img src="${e(u.url)}" alt="">` : u.poster ? `<img src="${e(u.poster)}" alt="">` : icon(u.type?.startsWith('video/') ? 'film' : 'file', 22)}</span><span class="tray-name">${e(u.name)}<small>${bytes(u.size || 0)}</small></span><button type="button" class="tray-x" data-a="remove-upload" data-id="${e(u.id)}" aria-label="Remove">${icon('close', 14)}</button></div>`)].join('');
  tray.hidden = !tray.innerHTML;
  $('#composer-form')?.classList.toggle('has-text', !!$('#composer')?.value.trim() || S.uploads.length > 0);
}
async function videoPoster(file) {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise((ok, no) => {v.onloadeddata = ok; v.onerror = no; setTimeout(no, 8000);});
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
    await new Promise(ok => {v.onseeked = ok; setTimeout(ok, 3000);});
    const c = document.createElement('canvas'), w = 320;
    c.width = w; c.height = Math.round(w * (v.videoHeight / v.videoWidth || 0.5625));
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    for (const q of [0.6, 0.45, 0.3]) {const d = c.toDataURL('image/jpeg', q); if (d.length <= 19000) return d;}
  } catch {} finally {URL.revokeObjectURL(url);}
  return '';
}
async function uploadFiles(files) {
  const cid = S.active;
  if (!cid || !files.length) return;
  if (active()?.communicationBlocked) return toast('You can’t send files in this conversation.');
  if (S.uploads.length + S.uploading.length + files.length > 10) return toast('You can attach up to 10 files per message.');
  await Promise.all(files.map(async file => {
    const job = {key: crypto.randomUUID(), name: file.name, progress: 0, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : ''};
    S.uploading.push(job); renderTray();
    try {
      const posterTask = file.type.startsWith('video/') ? videoPoster(file) : Promise.resolve('');
      const {upload} = await queue.add(file, cid, {onProgress: p => {job.progress = p; renderTray();}});
      const poster = await posterTask;
      if (poster) upload.poster = poster;
      if (file.type.startsWith('image/')) upload.url = job.preview;
      if (S.active === cid) S.uploads.push(upload);
    } catch (error) {
      if (error.code !== 'UPLOAD_CANCELLED') toast(`${file.name}: ${error.message}`, {tone: 'error', action: {label: 'Uploads', run: () => queue.open()}});
    } finally {
      S.uploading = S.uploading.filter(x => x !== job); renderTray();
    }
  }));
}
function bindDrop() {
  const zone = $('.drop-zone');
  let depth = 0;
  addEventListener('dragenter', ev => {if (!S.active || !ev.dataTransfer?.types.includes('Files')) return; depth++; zone.hidden = false;});
  addEventListener('dragleave', () => {if (--depth <= 0) {depth = 0; zone.hidden = true;}});
  addEventListener('dragover', ev => {if (S.active && ev.dataTransfer?.types.includes('Files')) ev.preventDefault();});
  addEventListener('drop', ev => {depth = 0; zone.hidden = true; if (!S.active || !ev.dataTransfer?.files.length) return; ev.preventDefault(); uploadFiles([...ev.dataTransfer.files]);});
}

// ---------------------------------------------------------------- sending
function persistOutbox() {localStorage.setItem('vela.next.outbox.' + S.user.uid, JSON.stringify(S.outbox.map(({attachment, ...m}) => ({...m, attachment: attachment && JSON.parse(JSON.stringify(attachment, (k, v) => k === 'url' && String(v).startsWith('blob:') ? undefined : v))}))));}
async function send() {
  const input = $('#composer');
  if (!input || !S.active) return;
  if (S.uploading.length) return toast('Wait for uploads to finish.');
  const text = input.value.trim();
  if (!text && !S.uploads.length) return;
  const files = [...S.uploads];
  const posters = Object.fromEntries(files.filter(f => f.poster).map(f => [f.id, f.poster]));
  const message = {id: crypto.randomUUID(), conversation: S.active, sender: S.user.uid, text, upload: files.length === 1 ? files[0].id : undefined, uploads: files.length > 1 ? files.map(f => f.id) : undefined, posters, attachment: files.length > 1 ? {kind: 'files', files} : files[0] || null, reply_to: S.reply?.id, created: Date.now() + clockOffset, pending: true};
  S.outbox.push(message);
  persistOutbox();
  input.value = ''; input.style.height = 'auto';
  localStorage.removeItem(draftKey(S.active));
  S.reply = null; S.uploads = [];
  renderReply(); renderTray();
  stopTyping();
  if (S.detached) await loadMessages();
  renderMessages({toBottom: true});
  outbox.flush();
}
function sendGif(g) {
  if (!S.active) return;
  S.outbox.push({id: crypto.randomUUID(), conversation: S.active, sender: S.user.uid, text: '', gif: g.id, attachment: {kind: 'gif', name: g.name, url: g.url, type: 'image/gif'}, reply_to: S.reply?.id, created: Date.now() + clockOffset, pending: true});
  S.reply = null; renderReply();
  persistOutbox(); renderMessages({toBottom: true}); outbox.flush();
}
const outbox = createOutboxPump({
  state: () => S,
  send: m => api('/conversations/' + encodeURIComponent(m.conversation) + '/messages', {method: 'POST', signal: AbortSignal.timeout(15000), body: {id: m.id, text: m.text, upload: m.upload, uploads: m.uploads, posters: m.posters, gif: m.gif, replyTo: m.reply_to}}),
  accept: (local, result) => {
    const msg = result.message || {...local, pending: false};
    keepLocalMedia(msg.attachment, local.attachment);
    const list = local.conversation === S.active ? S.messages : cache.get(local.conversation)?.messages;
    if (list && !list.some(x => x.id === msg.id)) list.push(msg);
    const c = conversation(local.conversation);
    if (c) {c.preview = previewText(msg.text, msg.attachment); c.updated = msg.created;}
    if (local.conversation === S.active) hydrate([msg]).then(() => renderMessages()).catch(() => {});
  },
  changed: () => {persistOutbox(); renderMessages(); renderSidebar();}
});
function keepLocalMedia(target, source) {
  const a = attachmentsOf(target), b = attachmentsOf(source);
  for (const f of a) {const o = b.find(x => x.id === f.id); if (o?.url && !f.url) f.url = o.url; if (o?.poster && !f.poster) f.poster = o.poster;}
}

// ---------------------------------------------------------------- typing
function pulseTyping() {
  const input = $('#composer');
  if (!input?.value.trim()) return stopTyping();
  const cid = S.active;
  if (typingPulse?.cid !== cid) {stopTyping(); typingPulse = {cid, sent: 0};}
  if (Date.now() - typingPulse.sent > 2500) {typingPulse.sent = Date.now(); api('/conversations/' + encodeURIComponent(cid) + '/typing', {method: 'POST', body: {typing: true}}).catch(() => {});}
  clearTimeout(typingPulse.timer);
  typingPulse.timer = setTimeout(stopTyping, 4000);
}
function stopTyping() {
  const p = typingPulse;
  if (!p) return;
  typingPulse = null;
  clearTimeout(p.timer);
  api('/conversations/' + encodeURIComponent(p.cid) + '/typing', {method: 'POST', body: {typing: false}}).catch(() => {});
}
function setTyping(cid, uid, on) {
  const key = cid + ':' + uid;
  clearTimeout(typingPeople.get(key));
  typingPeople.delete(key);
  if (on) typingPeople.set(key, setTimeout(() => setTyping(cid, uid, false), 6000));
  paintTyping();
}
function paintTyping() {
  const el = $('#typing');
  if (el) {
    const names = [...typingPeople.keys()].filter(k => k.startsWith(S.active + ':')).map(k => user(k.split(':')[1]).name.split(' ')[0]);
    el.innerHTML = names.length ? `<span class="dots"><i></i><i></i><i></i></span><span><b>${e(names.join(', '))}</b> ${names.length > 1 ? 'are' : 'is'} typing…</span>` : '';
  }
  renderHead();
  renderSidebar();
}

// ---------------------------------------------------------------- live socket
function connectionBar() {
  const bar = $('#offline-bar');
  if (!bar) return;
  const off = !navigator.onLine, retry = !off && liveFails > 0 && live?.readyState !== 1;
  bar.hidden = !off && !retry;
  bar.innerHTML = off ? `${icon('offline', 16)} You’re offline — messages will send when you reconnect.` : `${icon('refresh', 16)} Reconnecting…`;
}
async function connectLive() {
  clearTimeout(liveRetry);
  if (!S.user || !navigator.onLine) return connectionBar();
  const gen = ++liveGen;
  if (live) {live.onclose = null; live.close();}
  try {
    const {ticket} = await api('/ticket', {method: 'POST', body: {scope: 'live'}});
    if (gen !== liveGen) return;
    const ws = live = new WebSocket(socketURL('/live', ticket));
    ws.onopen = () => {liveFails = 0; S.live = true; connectionBar(); refresh().catch(() => {}); if (S.active && !S.detached) loadMessages();};
    ws.onmessage = ev => {if (ev.data !== 'pong') {try {onLive(JSON.parse(ev.data));} catch {}}};
    ws.onclose = () => retryLive(gen, true);
    ws.onerror = () => ws.close();
  } catch {retryLive(gen);}
}
function retryLive(gen, reopen) {
  if (gen !== liveGen || !S.user) return;
  S.live = false;
  const delay = Math.min(60000, 1000 * 2 ** Math.min(liveFails++, 6));
  connectionBar();
  liveRetry = setTimeout(async () => {if (reopen) await api('/session', {method: 'POST'}).catch(() => {}); if (gen === liveGen) connectLive();}, delay * (0.8 + Math.random() * 0.4));
}
setInterval(() => {if (live?.readyState === 1) live.send('ping');}, 30000);
async function onLive(d) {
  watch?.onLive(d);
  if (['arcade-invite','arcade-invite-updated'].includes(d.type)) { const {gameNotice}=await import('./studio/arcade.js'); if(S.user)gameNotice(d, gameContext()); return; }
  if (d.type === 'typing' && d.uid !== S.user.uid) return setTyping(d.conversation, d.uid, d.typing);
  if (d.type === 'call-presence') return refresh();
  if (d.type === 'message' || d.type === 'message-updated') {
    const fromOther = d.type === 'message' && (d.sender || d.message?.sender) !== S.user.uid;
    if (fromOther) setTyping(d.conversation, d.sender || d.message?.sender, false);
    if (d.conversation === S.active && !S.detached) {
      if (d.type === 'message' && d.message) {
        const m = d.message, i = S.messages.findIndex(x => x.id === m.id), local = S.outbox.find(x => x.id === m.id);
        keepLocalMedia(m.attachment, local?.attachment || S.messages[i]?.attachment);
        if (i < 0) S.messages.push(m); else S.messages[i] = m;
        S.outbox = S.outbox.filter(x => x.id !== m.id);
        persistOutbox();
        await hydrate([m]);
        renderMessages();
      } else loadMessages();
      if (document.visibilityState === 'visible') markRead(S.active);
    }
    if (fromOther && !S.convOptions[d.conversation]?.muted && S.user.status !== 'dnd') {
      const c = conversation(d.conversation), from = user(d.sender || d.message?.sender);
      if (d.conversation !== S.active || document.hidden || !document.hasFocus()) sound('message1');
      notify({title: isGroup(c) ? `${from.name} · ${title(c)}` : from.name, body: previewText(d.message?.text, d.message?.attachment) || 'New message', tag: 'msg-' + d.conversation, cid: d.conversation});
    }
    refresh();
  }
  if (['refresh', 'read', 'call', 'call-ended', 'call-updated'].includes(d.type)) {
    refresh();
    if (d.type === 'call-ended' && engine?.info?.id === d.id) api('/calls/' + d.id).then(r => {if (!r.call && engine.info?.id === d.id) engine.leave();}).catch(() => {});
  }
}

// ---------------------------------------------------------------- message actions
const isMine = m => !!m && (m.sender === S.user?.uid || m.sender === auth.currentUser?.uid);
const findMsg = id => S.messages.find(m => m.id === id) || S.outbox.find(m => m.id === id);
async function react(id, emoji) {
  if (!QUICK.includes(emoji)) return;
  const m = findMsg(id);
  if (m) {
    m.reactions ||= [];
    const i = m.reactions.findIndex(r => r.uid === S.user.uid && r.emoji === emoji);
    i >= 0 ? m.reactions.splice(i, 1) : m.reactions.push({emoji, uid: S.user.uid});
    renderMessages({toBottom: false});
  }
  await api('/messages/' + encodeURIComponent(id), {method: 'PATCH', body: {emoji}});
}
function reactMenu(anchor, id) {
  const el = menu(anchor, [{html: `<div class="react-row">${QUICK.map(x => `<button class="react-pick" data-pick="${x}">${x}</button>`).join('')}</div>`}]);
  renderEmoji(el);
  el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {closeMenu(); act(() => react(id, b.dataset.pick));});
}
function startReply(id) {S.reply = findMsg(id); renderReply(); $('#composer')?.focus();}
function startEdit(id) {S.editing = id; renderMessages({toBottom: false}); const t = $(`[data-edit="${CSS.escape(id)}"] textarea`); if (t) {t.focus(); t.selectionStart = t.value.length; t.style.height = t.scrollHeight + 'px';}}
function bindEditBox() {
  const form = $('.edit-box');
  if (!form) return;
  const t = form.querySelector('textarea'), id = form.dataset.edit;
  const cancel = () => {S.editing = null; renderMessages({toBottom: false}); $('#composer')?.focus();};
  t.addEventListener('input', () => {t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px';});
  t.addEventListener('keydown', ev => {if (ev.key === 'Escape') cancel(); if (ev.key === 'Enter' && !ev.shiftKey) {ev.preventDefault(); form.requestSubmit();}});
  form.querySelector('[data-edit-cancel]').onclick = cancel;
  form.onsubmit = ev => {
    ev.preventDefault();
    const text = t.value.trim(), m = findMsg(id);
    if (!text) return confirmDelete(id);
    S.editing = null;
    if (m && text !== m.text) {m.text = text; m.edited = 1; act(() => api('/messages/' + encodeURIComponent(id), {method: 'PATCH', body: {text}}));}
    renderMessages({toBottom: false});
  };
}
async function confirmDelete(id) {
  if (!await confirmDialog('Delete message?', 'This removes the message for everyone. This can’t be undone.', {confirm: 'Delete', danger: true})) return;
  S.editing = null;
  await act(async () => {await api('/messages/' + encodeURIComponent(id), {method: 'DELETE'}); const m = findMsg(id); if (m) {m.deleted = 1; m.text = ''; m.attachment = null;} renderMessages({toBottom: false});});
}
function messageMenu(anchor, id, x, y) {
  const m = findMsg(id);
  if (!m || m.pending) return;
  const mine = m.sender === S.user.uid;
  const el = menu(anchor, [
    {html: `<div class="react-row">${QUICK.map(q => `<button class="react-pick" data-pick="${q}">${q}</button>`).join('')}</div>`}, 'sep',
    {label: 'Reply', icon: 'reply', run: () => startReply(id)},
    ...(mine && m.text ? [{label: 'Edit', icon: 'edit', run: () => startEdit(id)}] : []),
    ...(m.text ? [{label: 'Copy text', icon: 'copy', run: () => navigator.clipboard.writeText(m.text).then(() => toast('Copied'))}] : []),
    {label: 'Forward', icon: 'forward', run: () => forward(m)},
    {label: m.pinned ? 'Unpin' : 'Pin to conversation', icon: m.pinned ? 'unpin' : 'pin', run: () => act(async () => {await api('/messages/' + encodeURIComponent(id), {method: 'PATCH', body: {pinned: !m.pinned}}); m.pinned = m.pinned ? 0 : 1; renderMessages({toBottom: false}); if (S.panel === 'pins') renderPanel();})},
    {label: 'Save message', icon: 'bookmark', run: () => act(async () => {await api('/messages/' + encodeURIComponent(id), {method: 'PATCH', body: {bookmark: true}}); toast('Saved. Find it under your profile → Saved messages.');})},
    {label: 'Copy link', icon: 'link', run: () => {const u = new URL(location.href); u.search = '?message=' + id; navigator.clipboard.writeText(u.href).then(() => toast('Link copied'));}},
    ...(mine ? ['sep', {label: 'Delete', icon: 'trash', danger: true, run: () => confirmDelete(id)}] : [])
  ], x !== undefined ? {x, y} : {align: 'end'});
  renderEmoji(el);
  el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {closeMenu(); act(() => react(id, b.dataset.pick));});
}
function forward(m) {
  const d = modal('Forward message', `<blockquote class="fwd-preview">${e(previewText(m.text, m.attachment))}</blockquote><div class="pick-list">${S.conversations.map(c => `<button class="pick-row" data-to="${e(c.id)}">${convAvatar(c, 'sm')}<span>${e(title(c))}</span><span class="pick-send">Send</span></button>`).join('')}</div>`);
  d.querySelectorAll('[data-to]').forEach(b => b.onclick = () => act(async () => {
    b.disabled = true;
    await api('/conversations/' + encodeURIComponent(b.dataset.to) + '/messages', {method: 'POST', body: {id: crypto.randomUUID(), text: (m.text || previewText('', m.attachment)) ? '↪ ' + (m.text || previewText('', m.attachment)) : '↪ Attachment'}});
    b.querySelector('.pick-send').textContent = 'Sent';
  }));
}
async function jump(id) {
  const r = await api('/message-context/' + encodeURIComponent(id));
  if (!conversation(r.conversation)) await refresh();
  if (S.active !== r.conversation) await openChat(r.conversation);
  await hydrate(r.messages);
  S.messages = r.messages.sort((a, b) => a.created - b.created);
  S.detached = true; S.more = true; S.highlight = r.target;
  renderMessages();
  setTimeout(() => {S.highlight = null; $('.msg.flash')?.classList.remove('flash');}, 2400);
}

// ---------------------------------------------------------------- side panel
function togglePanel(name, quiet) {
  S.panel = S.panel === name ? null : name;
  const p = $('#panel');
  if (!p) return;
  p.hidden = !S.panel || !S.active;
  document.body.classList.toggle('panel-open', !p.hidden);
  if (!quiet) renderHead();
  if (!p.hidden) renderPanel();
}
async function renderPanel() {
  const p = $('#panel'), c = active(), kind = S.panel;
  if (!p || !c || !kind) return;
  const head = t => `<header class="panel-head"><h3>${e(t)}</h3>${iconButton('close', 'Close', 'data-a="close-panel"', 18)}</header>`;
  if (kind === 'info') {
    if (isGroup(c)) {
      const meta = await api('/groups/' + encodeURIComponent(c.id) + '/members').catch(() => ({owner: c.owner, admins: [], canManage: false}));
      if (S.panel !== 'info' || S.active !== c.id) return;
      p.innerHTML = head('Group info') + `<div class="panel-body"><div class="info-hero">${convAvatar(c, 'xl')}<h2>${e(title(c))}</h2><p class="muted">${others(c).length + 1} members</p><div class="hero-actions"><button class="hero-btn" data-a="call">${icon('phone', 20)}<span>Call</span></button><button class="hero-btn" data-a="video">${icon('video', 20)}<span>Video</span></button><button class="hero-btn" data-a="conv-menu">${icon(S.convOptions[c.id]?.muted ? 'bellOff' : 'bell', 20)}<span>${S.convOptions[c.id]?.muted ? 'Muted' : 'Mute'}</span></button></div></div>
        <div class="panel-section"><div class="section-title"><span>Members</span>${meta.canManage ? `<button class="link" data-a="group-add">${icon('addUser', 14)} Add</button>` : ''}</div>${c.members.map(m => `<div class="member-row"><button data-profile="${e(m.uid)}">${avatar(m, 'sm')}<span><strong>${e(m.name)}${m.uid === S.user.uid ? ' (you)' : ''}</strong><small>${m.uid === meta.owner ? 'Owner' : meta.admins?.includes(m.uid) ? 'Admin' : presenceLabel(m)}</small></span></button>${meta.canManage && m.uid !== S.user.uid && m.uid !== meta.owner ? iconButton('more', 'Manage member', `data-a="member-menu" data-id="${e(m.uid)}" data-admin="${meta.admins?.includes(m.uid) ? 1 : 0}" data-owner="${meta.owner === S.user.uid ? 1 : 0}"`, 16) : ''}</div>`).join('')}</div>
        <div class="panel-section actions">${meta.canManage ? `<button class="row-btn" data-a="group-rename">${icon('edit', 18)}Rename group</button>` : ''}<button class="row-btn danger" data-a="group-leave">${icon('logout', 18)}Leave group</button></div></div>`;
    } else {
      const u = other(c);
      const prof = await api('/profiles/' + encodeURIComponent(u.uid)).then(r => r.profile).catch(() => ({}));
      if (S.panel !== 'info' || S.active !== c.id) return;
      p.innerHTML = head('Profile') + `<div class="panel-body"><div class="profile-banner" style="background:${e(/^#[0-9a-f]{6}$/i.test(prof.banner || '') ? prof.banner : 'var(--accent)')}"></div><div class="info-hero profile">${avatar(u, 'xl')}<h2>${e(u.name)}</h2><p class="muted">@${e(u.handle)}${prof.pronouns ? ' · ' + e(prof.pronouns) : ''}</p><div class="hero-actions"><button class="hero-btn" data-a="call">${icon('phone', 20)}<span>Call</span></button><button class="hero-btn" data-a="video">${icon('video', 20)}<span>Video</span></button><button class="hero-btn" data-a="conv-menu">${icon('more', 20)}<span>More</span></button></div></div>${prof.bio ? `<div class="panel-section"><div class="section-title">About</div><p class="bio">${e(prof.bio)}</p></div>` : ''}<div class="panel-section"><div class="section-title">Status</div><p class="status-line"><i class="presence-dot ${presenceOf(u)}"></i>${presenceLabel(u)}</p></div>${prof.mutualFriends?.length ? `<div class="panel-section"><div class="section-title">${prof.mutualFriends.length} mutual friend${prof.mutualFriends.length > 1 ? 's' : ''}</div>${prof.mutualFriends.slice(0, 6).map(m => `<div class="member-row"><button data-profile="${e(m.uid)}">${avatar(m, 'sm')}<span><strong>${e(m.name)}</strong></span></button></div>`).join('')}</div>` : ''}</div>`;
    }
  }
  if (kind === 'search' || kind === 'media' || kind === 'pins') {
    const filters = kind === 'search' ? [['all', 'All'], ['photos', 'Photos'], ['videos', 'Videos'], ['links', 'Links'], ['mine', 'From me']] : null;
    if (!p.querySelector(`[data-panel-kind="${kind}"]`)) {
      p.innerHTML = head(kind === 'search' ? 'Search' : kind === 'media' ? 'Photos & files' : 'Pinned messages') + `<div class="panel-body" data-panel-kind="${kind}">${kind === 'search' ? `<div class="panel-search">${icon('search', 16)}<input type="search" placeholder="Search this conversation" aria-label="Search this conversation"></div><div class="chips">${filters.map(([v, l], i) => `<button class="chip ${i ? '' : 'on'}" data-f="${v}">${l}</button>`).join('')}</div>` : ''}<div class="results"><div class="spinner small"></div></div></div>`;
      if (kind === 'search') {
        const input = p.querySelector('input');
        let timer;
        input.oninput = () => {clearTimeout(timer); timer = setTimeout(() => searchPanel(), 250);};
        p.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {p.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b)); searchPanel();});
        input.focus();
      }
    }
    if (kind === 'search') return searchPanel();
    const results = p.querySelector('.results');
    const data = kind === 'pins' ? await api('/conversations/' + encodeURIComponent(c.id) + '/messages?pins').catch(() => ({messages: []})) : await api('/search?' + new URLSearchParams({conversation: c.id, filter: 'media'})).catch(() => ({messages: []}));
    if (S.panel !== kind) return;
    await hydrate(data.messages);
    if (kind === 'pins') results.innerHTML = data.messages.length ? data.messages.map(resultHTML).join('') : `<div class="empty small">${icon('pin', 28)}<p>No pinned messages</p><small class="muted">Pin important messages from their menu.</small></div>`;
    else {
      const items = data.messages.flatMap(m => attachmentsOf(m.attachment).filter(a => a.type?.startsWith('image/') || a.type?.startsWith('video/')).map(a => ({a, m})));
      results.innerHTML = items.length ? `<div class="media-wall">${items.map(({a}) => `<button data-media ${a.type.startsWith('video/') ? 'data-video="1"' : ''} data-src="${e(a.url || '')}" data-name="${e(a.name)}">${a.type.startsWith('video/') ? (a.poster ? `<img src="${e(a.poster)}" alt="">` : `<span class="wall-video">${icon('film', 22)}</span>`) + `<span class="play-badge">${icon('play', 14)}</span>` : `<img src="${e(a.url || '')}" alt="" loading="lazy">`}</button>`).join('')}</div>` : `<div class="empty small">${icon('image', 28)}<p>No photos or videos yet</p></div>`;
    }
    renderEmoji(results);
  }
}
function resultHTML(m) {
  const u = user(m.sender);
  return `<button class="result" data-a="jump" data-id="${e(m.id)}">${avatar(u, 'sm', {presence: false})}<span><span class="result-top"><strong>${e(u.name)}</strong><time>${e(shortTime(m.created))}</time></span><span class="result-text">${e(previewText(m.text, m.attachment)).slice(0, 240)}</span></span></button>`;
}
let searchToken = 0;
async function searchPanel() {
  const p = $('#panel'), input = p.querySelector('input'), results = p.querySelector('.results');
  const filter = p.querySelector('.chip.on')?.dataset.f || 'all', q = input.value.trim();
  const token = ++searchToken;
  if (!q && filter === 'all') {results.innerHTML = `<div class="empty small">${icon('search', 28)}<p>Search messages, links and files</p><small class="muted">Use the filters to narrow results.</small></div>`; return;}
  results.innerHTML = '<div class="spinner small"></div>';
  const data = await api('/search?' + new URLSearchParams({conversation: S.active, filter, q})).catch(err => ({error: err.message, messages: []}));
  if (token !== searchToken) return;
  results.innerHTML = data.error ? `<p class="form-error">${e(data.error)}</p>` : data.messages.length ? `<p class="result-count">${data.messages.length}${data.more ? '+' : ''} results</p>` + data.messages.map(resultHTML).join('') : `<div class="empty small"><p>No results</p></div>`;
  if (q) results.querySelectorAll('.result-text').forEach(t => t.innerHTML = t.innerHTML.replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>'));
}

// ---------------------------------------------------------------- global search (Ctrl K)
function globalSearch() {
  const d = modal('Search', `<div class="palette"><div class="palette-input">${icon('search', 18)}<input type="search" placeholder="Search people, conversations and messages" aria-label="Search"></div><div class="chips">${[['all', 'Everything'], ['photos', 'Photos'], ['videos', 'Videos'], ['links', 'Links'], ['saved', 'Saved'], ['pinned', 'Pinned']].map(([v, l], i) => `<button class="chip ${i ? '' : 'on'}" data-f="${v}">${l}</button>`).join('')}</div><div class="palette-results"></div></div>`, {className: 'palette-modal'});
  const input = d.querySelector('input'), out = d.querySelector('.palette-results');
  let timer, token = 0, sel = 0;
  const draw = async () => {
    const q = input.value.trim().toLowerCase(), filter = d.querySelector('.chip.on').dataset.f, t = ++token;
    const convs = filter === 'all' ? S.conversations.filter(c => !q || title(c).toLowerCase().includes(q)).slice(0, q ? 6 : 5) : [];
    const people = filter === 'all' && q ? S.friends.filter(f => f.status === 'accepted' && (f.name.toLowerCase().includes(q) || f.handle.includes(q))).slice(0, 5) : [];
    let html = '';
    if (convs.length) html += `<div class="pal-group">${q ? 'Conversations' : 'Recent'}</div>` + convs.map(c => `<button class="pal-row" data-go-conv="${e(c.id)}">${convAvatar(c, 'sm')}<span><strong>${e(title(c))}</strong><small>${e(c.preview || '')}</small></span><kbd>↵</kbd></button>`).join('');
    if (people.length) html += '<div class="pal-group">People</div>' + people.map(f => `<button class="pal-row" data-go-user="${e(f.uid)}">${avatar(f, 'sm')}<span><strong>${e(f.name)}</strong><small>@${e(f.handle)}</small></span><kbd>↵</kbd></button>`).join('');
    out.innerHTML = html + (q || filter !== 'all' ? '<div class="pal-group">Messages</div><div class="pal-msgs"><div class="spinner small"></div></div>' : '');
    bindRows();
    if (!q && filter === 'all') return;
    const data = await api('/search?' + new URLSearchParams({q, filter})).catch(() => ({messages: []}));
    if (t !== token) return;
    const box = out.querySelector('.pal-msgs');
    box.innerHTML = data.messages.length ? data.messages.slice(0, 25).map(m => `<button class="pal-row" data-go-msg="${e(m.id)}">${avatar(user(m.sender), 'sm', {presence: false})}<span><strong>${e(user(m.sender).name)} <small class="in">in ${e(title(conversation(m.conversation)))}</small></strong><small>${e(previewText(m.text, m.attachment).slice(0, 140))}</small></span><time>${e(shortTime(m.created))}</time></button>`).join('') : '<p class="muted pad">No messages found</p>';
    bindRows();
  };
  const rows = () => [...out.querySelectorAll('.pal-row')];
  function bindRows() {
    rows().forEach((r, i) => {r.classList.toggle('sel', i === sel); r.onclick = () => go(r); r.onmouseenter = () => {sel = i; rows().forEach((x, n) => x.classList.toggle('sel', n === i));};});
  }
  function go(r) {d.close(); if (r.dataset.goConv) act(() => openChat(r.dataset.goConv)); if (r.dataset.goUser) act(() => chatWith(r.dataset.goUser)); if (r.dataset.goMsg) act(() => jump(r.dataset.goMsg));}
  input.oninput = () => {sel = 0; clearTimeout(timer); timer = setTimeout(draw, 180);};
  input.onkeydown = ev => {
    const list = rows();
    if (ev.key === 'ArrowDown') {ev.preventDefault(); sel = Math.min(list.length - 1, sel + 1);}
    else if (ev.key === 'ArrowUp') {ev.preventDefault(); sel = Math.max(0, sel - 1);}
    else if (ev.key === 'Enter') {ev.preventDefault(); if (list[sel]) go(list[sel]); return;}
    else if (ev.key === 'Escape') {ev.preventDefault(); d.close(); return;}
    else return;
    list.forEach((x, n) => x.classList.toggle('sel', n === sel));
    list[sel]?.scrollIntoView({block: 'nearest'});
  };
  d.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {d.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b)); draw(); input.focus();});
  draw();
  input.focus();
}
async function savedMessages() {
  const d = modal('Saved messages', '<div class="results"><div class="spinner small"></div></div>');
  const data = await api('/bookmarks').catch(() => ({messages: []}));
  data.messages.forEach(m => m.attachment = typeof m.attachment === 'string' ? JSON.parse(m.attachment) : m.attachment);
  d.querySelector('.results').innerHTML = data.messages.length ? data.messages.map(m => `<div class="saved-row">${resultHTML(m)}${iconButton('trash', 'Remove', `data-unsave="${e(m.id)}"`, 16)}</div>`).join('') : `<div class="empty small">${icon('bookmark', 28)}<p>Nothing saved yet</p><small class="muted">Use “Save message” from any message menu.</small></div>`;
  d.querySelectorAll('[data-a="jump"]').forEach(b => b.addEventListener('click', () => {d.close(); act(() => jump(b.dataset.id));}));
  d.querySelectorAll('[data-unsave]').forEach(b => b.onclick = () => act(async () => {await api('/messages/' + encodeURIComponent(b.dataset.unsave), {method: 'PATCH', body: {bookmark: false}}); b.closest('.saved-row').remove();}));
}

// ---------------------------------------------------------------- conversations & groups
function newConversation() {
  const friends = S.friends.filter(f => f.status === 'accepted' && !f.blocked && !f.blockedBy);
  const d = modal('New message', `<div class="picker-search">${icon('search', 16)}<input type="search" placeholder="Search friends" aria-label="Search friends"></div><div class="chosen"></div><div class="pick-list">${friends.map(f => `<label class="pick-row" data-name="${e((f.name + ' ' + f.handle).toLowerCase())}">${avatar(f, 'sm')}<span><strong>${e(f.name)}</strong><small>@${e(f.handle)}</small></span><input type="checkbox" value="${e(f.uid)}"><i class="check"></i></label>`).join('') || `<div class="empty small">${icon('users', 28)}<p>Add friends to start chatting</p><button class="btn primary small" data-addf>Add a friend</button></div>`}</div><label class="field group-name" hidden><span>Group name (optional)</span><input maxlength="60" placeholder="e.g. Weekend plans"></label><footer class="modal-actions"><button class="btn ghost" data-cancel>Cancel</button><button class="btn primary" data-go disabled>Chat</button></footer>`);
  const go = d.querySelector('[data-go]');
  d.querySelector('[data-addf]')?.addEventListener('click', () => {d.close(); S.view = 'friends'; S.active = null; S.friendTab = 'add'; renderSidebar(); renderFriends();});
  d.querySelector('[data-cancel]').onclick = () => d.close();
  d.querySelector('input[type=search]').oninput = ev => d.querySelectorAll('[data-name]').forEach(r => r.hidden = !r.dataset.name.includes(ev.target.value.toLowerCase()));
  d.addEventListener('change', () => {
    const picked = [...d.querySelectorAll('input[type=checkbox]:checked')].map(x => x.value);
    go.disabled = !picked.length;
    go.textContent = picked.length > 1 ? `Create group (${picked.length + 1})` : 'Chat';
    d.querySelector('.group-name').hidden = picked.length < 2;
    d.querySelector('.chosen').innerHTML = picked.map(uid => `<span class="chip on">${e(user(uid).name)}</span>`).join('');
  });
  go.onclick = () => act(async () => {
    const picked = [...d.querySelectorAll('input[type=checkbox]:checked')].map(x => x.value);
    go.disabled = true;
    if (picked.length === 1) {d.close(); return chatWith(picked[0]);}
    const r = await api('/conversations', {method: 'POST', body: {members: picked, name: d.querySelector('.group-name input').value.trim(), group: true}});
    d.close();
    await refresh();
    await openChat(r.id);
  });
}
function conversationMenu(anchor, cid) {
  const c = conversation(cid), opt = S.convOptions[cid] || {};
  if (!c) return;
  const setOpt = body => act(async () => {await api('/conversation-options/' + encodeURIComponent(cid), {method: 'PUT', body}); S.convOptions[cid] = {...opt, ...body}; renderSidebar(); renderPanel();});
  menu(anchor, [
    {label: opt.pinned ? 'Unpin conversation' : 'Pin conversation', icon: opt.pinned ? 'unpin' : 'pin', run: () => setOpt({pinned: !opt.pinned})},
    {label: opt.muted ? 'Unmute notifications' : 'Mute notifications', icon: opt.muted ? 'bell' : 'bellOff', run: () => setOpt({muted: !opt.muted})},
    {label: 'Mark as read', icon: 'read', run: () => markRead(cid)},
    ...(!isGroup(c) ? ['sep', {label: 'View profile', icon: 'profile', run: () => showProfile(other(c).uid)}, {label: 'Block', icon: 'userX', danger: true, run: () => block(other(c).uid, true)}] : ['sep', {label: 'Leave group', icon: 'logout', danger: true, run: () => groupLeave(cid)}])
  ], {align: 'end'});
}
async function groupAdd() {
  const c = active(), inGroup = new Set(c.members.map(m => m.uid));
  const friends = S.friends.filter(f => f.status === 'accepted' && !inGroup.has(f.uid));
  const d = modal('Add members', `<div class="pick-list">${friends.map(f => `<button class="pick-row" data-add="${e(f.uid)}">${avatar(f, 'sm')}<span><strong>${e(f.name)}</strong><small>@${e(f.handle)}</small></span><span class="pick-send">Add</span></button>`).join('') || '<p class="muted">All your friends are already here.</p>'}</div>`);
  d.querySelectorAll('[data-add]').forEach(b => b.onclick = () => act(async () => {b.disabled = true; await api('/groups/' + encodeURIComponent(c.id) + '/members', {method: 'POST', body: {action: 'add', uid: b.dataset.add}}); b.querySelector('.pick-send').textContent = 'Added'; refresh();}));
}
function groupRename() {
  const c = active();
  const d = modal('Rename group', `<form class="form"><label class="field"><span>Group name</span><input name="n" maxlength="60" value="${e(c.name || '')}" placeholder="${e(title(c))}"></label><footer class="modal-actions"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save</button></footer></form>`, {size: 'small'});
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelector('form').onsubmit = ev => {ev.preventDefault(); act(async () => {await api('/conversations/' + encodeURIComponent(c.id), {method: 'PATCH', body: {name: ev.target.n.value.trim()}}); d.close(); await refresh(); renderPanel();});};
}
async function groupLeave(cid = S.active) {
  if (!await confirmDialog('Leave group?', 'You won’t get messages from this group unless someone adds you back.', {confirm: 'Leave', danger: true})) return;
  await act(async () => {await api('/conversations/' + encodeURIComponent(cid) + '/leave', {method: 'POST'}); if (S.active === cid) {S.active = null; togglePanel(null, true);} await refresh(); renderMain();});
}
function memberMenu(anchor, uid) {
  const admin = anchor.dataset.admin === '1', owner = anchor.dataset.owner === '1', cid = S.active;
  const post = action => act(async () => {await api('/groups/' + encodeURIComponent(cid) + '/members', {method: 'POST', body: {action, uid}}); await refresh(); renderPanel();});
  menu(anchor, [{label: 'Message', icon: 'chat', run: () => act(() => chatWith(uid))}, ...(owner ? [{label: admin ? 'Remove admin' : 'Make admin', icon: 'crown', run: () => post(admin ? 'demote' : 'promote')}] : []), {label: 'Remove from group', icon: 'userX', danger: true, run: () => post('remove')}], {align: 'end'});
}

// ---------------------------------------------------------------- friends
function renderFriends() {
  const main = $('#main');
  if (!main) return;
  document.body.classList.toggle('chat-open', true);
  togglePanel(null, true);
  const tab = S.friendTab;
  const accepted = S.friends.filter(f => f.status === 'accepted');
  const pending = S.friends.filter(f => f.status === 'pending');
  const incoming = pending.filter(f => f.requested_by !== S.user.uid);
  const lists = {online: accepted.filter(online), all: accepted, pending, blocked: S.blocks || []};
  const tabs = [['online', 'Online'], ['all', 'All'], ['pending', 'Pending', incoming.length], ['blocked', 'Blocked'], ['add', 'Add friend']];
  const row = f => {
    const inc = f.status === 'pending' && f.requested_by !== S.user.uid;
    return `<div class="friend-row">${avatar({...f, status: f.presence}, 'md')}<button class="friend-id" data-profile="${e(f.uid)}"><strong>${e(f.name)}</strong><small>${f.status === 'pending' ? (inc ? 'Wants to be friends' : 'Request sent') : f.custom_status ? e(f.custom_status) : '@' + e(f.handle) + ' · ' + presenceLabel({...f, status: f.presence})}</small></button><div class="friend-actions">${f.status === 'pending' ? (inc ? `<button class="btn primary small" data-a="accept" data-id="${e(f.id)}">${icon('check', 16)} Accept</button><button class="btn ghost small" data-a="decline" data-id="${e(f.id)}">Ignore</button>` : `<button class="btn ghost small" data-a="cancel" data-id="${e(f.id)}">Cancel</button>`) : `${iconButton('chat', 'Message', `data-a="message-user" data-id="${e(f.uid)}"`, 18)}${iconButton('phone', 'Call', `data-a="call-user" data-id="${e(f.uid)}"`, 18)}${iconButton('more', 'More', `data-a="friend-menu" data-id="${e(f.uid)}"`, 18)}`}</div></div>`;
  };
  let body;
  if (tab === 'add') body = `<div class="add-friend"><h2>Add a friend</h2><p class="muted">Enter their Vela username. They’ll get a request to accept.</p><form class="add-form" id="add-form"><span class="at">@</span><input name="handle" placeholder="username" autocomplete="off" autocapitalize="none" spellcheck="false" required maxlength="20"><button class="btn primary">Send request</button></form><p class="add-result" role="status"></p><div class="share-handle">${icon('at', 18)}<span>Your username is <b>@${e(S.user.handle)}</b></span><button class="btn ghost small" data-copy-handle>${icon('copy', 14)} Copy</button></div></div>`;
  else if (tab === 'blocked') body = lists.blocked.length ? lists.blocked.map(b => {const u = user(b.target); return `<div class="friend-row">${avatar(u, 'md', {presence: false})}<span class="friend-id"><strong>${e(u.name)}</strong><small>Blocked</small></span><div class="friend-actions"><button class="btn ghost small" data-a="unblock" data-id="${e(b.target)}">Unblock</button></div></div>`;}).join('') : `<div class="empty">${icon('shield', 36, 1.6)}<p>You haven’t blocked anyone</p></div>`;
  else {
    const list = lists[tab];
    body = list.length ? `<div class="list-label">${tab === 'online' ? 'Online' : tab === 'all' ? 'All friends' : 'Pending'} — ${list.length}</div>` + list.map(row).join('') : `<div class="empty">${icon(tab === 'pending' ? 'inbox' : 'users', 36, 1.6)}<p>${tab === 'online' ? 'No friends online right now' : tab === 'pending' ? 'No pending requests' : 'No friends yet'}</p><button class="btn primary small" data-a="friend-tab" data-tab="add">Add a friend</button></div>`;
  }
  main.innerHTML = `<header class="chat-head friends-head"><button class="icon-btn back" data-a="back" aria-label="Back">${icon('back', 22)}</button><div class="head-title">${icon('users', 20)}<strong>Friends</strong></div><nav class="tabs">${tabs.map(([id, l, n]) => `<button class="tab ${tab === id ? 'on' : ''} ${id === 'add' ? 'add' : ''}" data-a="friend-tab" data-tab="${id}">${l}${n ? `<b class="badge">${n}</b>` : ''}</button>`).join('')}</nav></header><div class="friends-body">${body}</div>`;
  const form = $('#add-form');
  if (form) {
    form.handle.focus();
    form.onsubmit = async ev => {
      ev.preventDefault();
      const out = $('.add-result'), handle = form.handle.value.trim().replace(/^@/, '').toLowerCase();
      try {await api('/friends', {method: 'POST', body: {handle}}); out.className = 'add-result ok'; out.textContent = `Request sent to @${handle}.`; form.reset(); refresh();} catch (error) {out.className = 'add-result err'; out.textContent = error.message;}
    };
    $('[data-copy-handle]').onclick = () => navigator.clipboard.writeText('@' + S.user.handle).then(() => toast('Username copied'));
  }
}
async function friendAction(id, action) {await act(async () => {await api('/friends/' + encodeURIComponent(id), {method: 'PATCH', body: {action}}); await refresh(); if (S.view === 'friends' && !S.active) renderFriends();});}
async function block(uid, blocked) {
  if (blocked && !await confirmDialog('Block ' + user(uid).name + '?', 'They won’t be able to message or call you.', {confirm: 'Block', danger: true})) return;
  await act(async () => {await api('/blocks', {method: 'POST', body: {target: uid, blocked}}); await refresh(); if (S.view === 'friends' && !S.active) renderFriends();});
}
function friendMenu(anchor, uid) {
  const f = S.friends.find(x => x.uid === uid);
  menu(anchor, [{label: 'View profile', icon: 'profile', run: () => showProfile(uid)}, {label: 'Video call', icon: 'video', run: () => act(async () => {await chatWith(uid); await callUI.start(S.active, 'video');})}, 'sep', {label: 'Remove friend', icon: 'userX', danger: true, run: async () => {if (await confirmDialog('Remove ' + f.name + '?', 'You can add them again later.', {confirm: 'Remove', danger: true})) friendAction(f.id, 'remove');}}, {label: 'Block', icon: 'shield', danger: true, run: () => block(uid, true)}], {align: 'end'});
}
async function showProfile(uid, anchor) {
  if (uid === BOT) return;
  const u = user(uid);
  const card = menu(anchor || document.body, [{html: `<div class="profile-card"><div class="pc-banner"></div><div class="pc-body">${avatar(u, 'xl')}<h3>${e(u.name)}</h3><p class="muted">@${e(u.handle)}<span class="pc-pron"></span></p><p class="pc-bio"></p><p class="pc-status"><i class="presence-dot ${presenceOf(u)}"></i>${presenceLabel(u)}</p>${uid !== S.user.uid ? `<div class="pc-actions"><button class="btn primary small" data-pc="chat">${icon('chat', 16)} Message</button><button class="btn ghost small" data-pc="call">${icon('phone', 16)}</button><button class="btn ghost small" data-pc="video">${icon('video', 16)}</button></div>` : `<div class="pc-actions"><button class="btn ghost small" data-pc="edit">${icon('edit', 16)} Edit profile</button></div>`}</div></div>`}], anchor ? {} : {x: innerWidth / 2 - 150, y: 120});
  card.classList.add('profile-menu');
  card.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => {closeMenu(); const a = b.dataset.pc; if (a === 'edit') settings('profile'); else act(async () => {await chatWith(uid); if (a !== 'chat') await callUI.start(S.active, a === 'video' ? 'video' : 'voice');});});
  api('/profiles/' + encodeURIComponent(uid)).then(({profile}) => {
    if (!card.isConnected) return;
    if (/^#[0-9a-f]{6}$/i.test(profile.banner || '')) card.querySelector('.pc-banner').style.setProperty('--profile-color',profile.banner);
    if (profile.pronouns) card.querySelector('.pc-pron').textContent = ' · ' + profile.pronouns;
    card.querySelector('.pc-bio').textContent = profile.bio || '';
    const r=card.getBoundingClientRect();if(r.bottom>innerHeight-8)card.style.top=Math.max(8,innerHeight-r.height-8)+'px';
  }).catch(() => {});
}

// ---------------------------------------------------------------- keys
function bindGlobalKeys() {
  addEventListener('keydown', ev => {
    if ($('dialog[open]')) return;
    const typing = ev.target.closest?.('input,textarea,[contenteditable]');
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {ev.preventDefault(); if (!$('.palette-modal')) globalSearch();}
    if (ev.altKey && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
      ev.preventDefault();
      const ids = $$('#conv-list [data-conv]').map(x => x.dataset.conv), i = ids.indexOf(S.active);
      const next = ids[(i + (ev.key === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length];
      if (next) openChat(next);
    }
    if (ev.key === 'Escape' && !ev.defaultPrevented && !$('dialog[open]') && !$('.lightbox') && !$('.menu') && !$('.picker')) {
      if (S.editing) return;
      if (S.panel) togglePanel(null);
      else if (S.reply) {S.reply = null; renderReply();}
    }
    if (!typing && S.active && ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !$('dialog[open]') && !$('.lightbox')) $('#composer')?.focus();
  });
  document.addEventListener('visibilitychange', () => {if (!document.hidden && S.active) markRead(S.active);});
}

// ---------------------------------------------------------------- boot
splash();
onAuthStateChanged(auth, fbUser => {
  if (!fbUser) {S.user = null; return authScreen();}
  if (S.user?.uid === fbUser.uid) return;
  splash();
  startup(fbUser, pendingSignup || undefined);
  pendingSignup = null;
});
addEventListener('beforeunload', () => {saveDraft(); if (engine?.info) engine.leave({keepalive: true}).catch(() => {});});

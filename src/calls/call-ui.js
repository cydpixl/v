import {icon} from '../ui/icons.js';
import {toast, menu, modal, iconButton, confirmDialog, toggleFullscreen, closeMenu} from '../ui/kit.js';
import {escape as e, avatar, mediaError, renderEmoji, previewText} from '../util.js';
import {cameraChoices} from '../camera-devices.mjs';
import {setHTML} from '../ui/dom.js';
import {createStageView} from './stage-view.js';
import {createFloat} from './float.js';
import {createPopout} from './popout.js';
import {createCaptures, REACTIONS} from './captures.js';
import {createSleep} from './sleep.js';
import {createShare} from './share.js';
import {makeWakeBoard} from './wake-board.js';
import {isPhone, isLandscape, isTouch, canShareScreen, clock} from './device.js';

// Owns the call screen: who is shown, where chat sits, the controls and the ring.
export function createCallUI(ctx) {
  const {engine, S, api, user, title, conversation, openChat, sound, refresh, savePrefs, watch, activities} = ctx;
  let focus = null, ticking = null, ringing = null, outgoing = null, ringTimer = null, idle = null, chatOpen = false, pickedChat = null, wasHideable = false;
  const known = new Set();

  const stage = document.createElement('section');
  stage.id = 'call-stage'; stage.className = 'call-stage'; stage.hidden = true; stage.setAttribute('aria-label', 'Call');
  stage.innerHTML = `<div class="call-canvas"></div><div class="call-probe" aria-hidden="true"></div>
    <div class="call-top"><button class="icon-btn call-back" data-act="minimize" aria-label="Back to chats">${icon('down', 22)}</button><div class="call-title"><strong></strong><small></small></div><div class="call-notices" role="status"></div><div class="call-top-actions"></div></div>
    <div class="call-dock" role="toolbar" aria-label="Call controls"></div><div class="call-divider" role="separator" aria-label="Resize call" tabindex="0"><i></i></div>`;
  const $ = q => stage.querySelector(q), canvas = $('.call-canvas'), dock = $('.call-dock'), divider = $('.call-divider');
  // Voices live outside the stage, so leaving the call screen can never silence them.
  const audios = document.createElement('div'); audios.id = 'remote-audios'; audios.hidden = true; document.body.append(audios);

  const call = () => engine.info;
  const here = () => !!call() && S.active === call().conversation;
  const seconds = () => (Date.now() - (engine.started || Date.now())) / 1000;
  const view = createStageView({
    canvas, probe: $('.call-probe'), prefs: () => S.prefs,
    onFullscreen: () => fullscreen(), onFlip: flipCamera, onMenu: tileMenu,
    onTap(tile, ev, force) {
      if (!force && isPhone() && !shownChrome()) return chrome(true);
      if (!tile) return isPhone() && chrome(!shownChrome());
      if (tile.key === view.floating()) {S.prefs.swapSelf = !S.prefs.swapSelf; savePrefs(); return update();}
      if (view.tiles.size + extras().length - (view.floating() ? 1 : 0) < 2) return isPhone() && chrome(!shownChrome());
      focus = focus === tile.key ? null : tile.key; chrome(true); update();
    }
  });
  const float = createFloat({onReturn: goToCall, onMute: toggleMute, onLeave: leave});
  const share = createShare({engine, sound});
  const captures = createCaptures({engine, stage, S, user, attach: ctx.attachCapture, tiles: () => [...view.tiles.values()], onChange: () => {paintNotices(); paintDock();}});
  const wakeBoard = makeWakeBoard(engine, () => S.prefs, toast);
  const popout = createPopout({pick: popoutTiles, prefs: () => S.prefs, user, muted: () => engine.muted, onMute: toggleMute, onLeave: leave, toast});
  const sleep = createSleep({engine, S, user, savePrefs, duration: () => clock(seconds()), onMute: toggleMute, onChat: () => showChat(true), lastMessage() {
    const m = S.messages.at(-1);
    return here() && m && m.sender !== S.user.uid && Date.now() - m.created < 15 * 60_000 ? {id: m.id, name: user(m.sender).name, text: previewText(m.text, m.attachment).slice(0, 140)} : null;
  }});

  function goToCall() {if (call()) openChat(call().conversation);}
  async function start(cid, kind) {
    const c = conversation(cid);
    if (c?.communicationBlocked) return toast('Calling is unavailable in this conversation.');
    if (!navigator.mediaDevices?.getUserMedia) return toast('Calling needs a secure browser with microphone support.');
    if (call()?.conversation === cid) return goToCall();
    if (call()) {if (!await confirmDialog('Switch calls?', 'You’ll leave your current call and start this one.', {confirm: 'Switch'})) return; await engine.leave();}
    if (c?.call && c.call.status !== 'ended') return join(c.call, kind === 'video');
    const result = await api('/conversations/' + encodeURIComponent(cid) + '/calls', {method: 'POST', body: {kind}});
    dismissRing(result.call.id);
    await enter({...result.call, conversation: result.call.conversation || cid}, result.members);
  }
  async function join(info, video = false) {
    if (engine.info?.id === info.id && !engine.closed) return goToCall();
    dismissRing(info.id);
    if (S.active !== info.conversation) await openChat(info.conversation);
    await enter({...info, kind: video ? 'video' : 'voice'}, conversation(info.conversation)?.members || []);
  }
  async function enter(info, members) {
    chatOpen = false; pickedChat = null; known.clear(); focus = null;
    await engine.join(info, members);
    if (engine.info?.id !== info.id) return;
    sound('user_join');
    if (!localStorage.getItem('vela.next.capture-note')) {
      localStorage.setItem('vela.next.capture-note', '1');
      toast('Anyone in a call can take screenshots or record it. You’ll always see when someone does.', {timeout: 9000});
    }
    refresh();
  }
  async function leave() {
    popout.close(); sleep.close();
    try {await engine.leave();} catch {}
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    sound('disconnect');
    refresh();
  }
  function toggleMute() {engine.toggleMute(); S.prefs.muted = engine.muted; savePrefs(); sound(engine.muted ? 'mute' : 'unmute');}
  function toggleDeafen() {engine.toggleDeafen(); sound(engine.deafened ? 'deafen' : 'undeafen');}
  async function toggleCamera() {
    const b = dock.querySelector('[data-act=camera]'); b?.classList.add('busy');
    try {await engine.enableCamera(!engine.camera); sound(engine.camera ? 'camera_on' : 'camera_off');} catch (error) {toast(mediaError(error), {tone: 'error'});}
    b?.classList.remove('busy');
  }
  async function flipCamera() {
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    const choices = cameraChoices(devices, engine.camera?.getVideoTracks()[0], {mobile: isTouch()});
    const next = choices[(choices.findIndex(c => c.active) + 1) % choices.length];
    if (!next || choices.length < 2) return toast('There’s only one camera to use.');
    try {await engine.selectCamera(next); savePrefs();} catch (error) {toast(mediaError(error), {tone: 'error'});}
  }

  // ---------- Incoming ring ----------
  const ring = document.createElement('div'); ring.className = 'incoming'; ring.hidden = true;
  const dismissKey = id => 'vela.next.dismiss.' + id;
  function dismissRing(id) {sessionStorage.setItem(dismissKey(id), '1'); hideIncoming();}
  function hideIncoming() {clearTimeout(ringTimer); S.incoming = null; ringing?.pause(); ringing = null; ring.hidden = true; ring.innerHTML = '';}
  const rings = c => c && c.status === 'ringing' && c.caller !== S.user.uid && !sessionStorage.getItem(dismissKey(c.id)) && Date.now() <= c.created + 45_000
    && !c.participants?.some(p => p.uid === S.user.uid) && c.participants?.some(p => p.uid === c.caller);
  function syncIncoming() {
    // Never ring for anything while already in a call.
    const next = call() || S.user.status === 'dnd' ? null : S.conversations.map(c => c.call).find(rings);
    if (S.incoming && S.incoming.id !== next?.id) hideIncoming();
    if (!next || S.incoming?.id === next.id) return;
    S.incoming = next;
    const c = conversation(next.conversation), caller = user(next.caller), video = next.kind === 'video';
    ring.innerHTML = `<div class="incoming-card" role="alertdialog" aria-label="Incoming call"><div class="ring-avatar">${avatar(caller, 'xl', {presence: false})}</div>
      <div class="incoming-text"><strong>${e(caller.name)}</strong><span>${video ? 'Video call' : 'Voice call'}${c?.kind === 'group' ? ' · ' + e(title(c)) : ''}</span></div>
      <div class="incoming-actions"><button class="round danger" data-ring="decline" aria-label="Decline">${icon('hangup', 24)}<span>Decline</span></button>
      <button class="round ok ${video ? 'soft' : ''}" data-ring="voice" aria-label="Accept with voice">${icon('phone', 24)}<span>${video ? 'Voice only' : 'Accept'}</span></button>
      ${video ? `<button class="round ok" data-ring="video" aria-label="Accept with video">${icon('video', 24)}<span>Accept</span></button>` : ''}</div></div>`;
    ring.hidden = false;
    ring.querySelectorAll('[data-ring]').forEach(b => b.onclick = () => b.dataset.ring === 'decline' ? dismissRing(next.id) : join(next, b.dataset.ring === 'video').catch(error => toast(mediaError(error), {tone: 'error'})));
    ringing = sound('call_ringing', true);
    ctx.notify?.({title: caller.name, body: `Incoming ${video ? 'video' : 'voice'} call`, tag: 'call-' + next.id});
    clearTimeout(ringTimer);
    ringTimer = setTimeout(() => S.incoming?.id === next.id && dismissRing(next.id), Math.max(1000, next.created + 45_000 - Date.now()));
  }

  // ---------- Where the chat sits ----------
  function placement() {
    if (isPhone()) return chatOpen ? isLandscape() ? 'side' : 'below' : 'off';
    const main = stage.closest('.main'), width = main ? main.offsetWidth : innerWidth;
    const want = pickedChat || S.prefs.callChat || 'auto';
    if (want === 'auto') return width >= 820 ? 'side' : 'below';
    return want === 'side' && width < 640 ? 'below' : want;
  }
  function applyPlacement() {
    const on = here() && !stage.hidden, where = on ? placement() : '';
    document.body.classList.toggle('call-here', on);
    document.body.classList.toggle('call-phone', on && isPhone());
    if ((document.body.dataset.callChat || '') !== where) {document.body.dataset.callChat = where; view.layout();}
    divider.setAttribute('aria-orientation', where === 'side' ? 'vertical' : 'horizontal');
  }
  function showChat(on) {
    if (isPhone()) chatOpen = on ?? !chatOpen;
    else pickedChat = (on ?? placement() === 'off') ? (S.prefs.callChat === 'off' ? 'side' : S.prefs.callChat || 'auto') : 'off';
    chrome(true); update();
    requestAnimationFrame(() => ctx.scrollLatest?.());
  }
  const sizeVar = where => where === 'side' ? '--call-chat-w' : isPhone() ? '--call-phone-h' : '--call-h';
  const sizeKey = name => 'vela.next.size' + name;
  const setSize = (name, value) => document.documentElement.style.setProperty(name, value + 'px');
  for (const name of ['--call-chat-w', '--call-phone-h', '--call-h']) {const v = +localStorage.getItem(sizeKey(name)); if (v) setSize(name, v);}
  let sizing = null;
  divider.addEventListener('pointerdown', ev => {
    ev.preventDefault(); divider.setPointerCapture(ev.pointerId);
    const r = stage.getBoundingClientRect(), where = placement();
    // The page can be scaled, so pointer distances are converted back to CSS pixels.
    sizing = {where, name: sizeVar(where), box: stage.closest('.main').getBoundingClientRect(), k: r.width / stage.offsetWidth || 1, top: r.top, y: ev.clientY, moved: false};
    document.body.classList.add('resizing');
  });
  divider.addEventListener('pointermove', ev => {
    if (!sizing) return;
    const {where, box, k, top} = sizing;
    sizing.moved ||= Math.abs(ev.clientY - sizing.y) > 4;
    sizing.value = where === 'side'
      ? Math.round(Math.max(270 * k, Math.min(box.width * .62, box.right - ev.clientX)) / k)
      : Math.round(Math.max(150 * k, Math.min(box.height - (isPhone() ? 90 : 210) * k, ev.clientY - top)) / k);
    setSize(sizing.name, sizing.value);
  });
  const endSize = ev => {
    if (!sizing) return;
    const s = sizing; sizing = null; document.body.classList.remove('resizing');
    if (isPhone() && s.where === 'below' && (s.value * s.k > s.box.height * .78 || !s.moved && ev.type === 'pointerup')) {
      chatOpen = false; document.documentElement.style.removeProperty(s.name); return update();
    }
    if (s.value) localStorage.setItem(sizeKey(s.name), s.value);
  };
  divider.addEventListener('pointerup', endSize); divider.addEventListener('pointercancel', endSize);
  divider.addEventListener('dblclick', () => {const name = sizeVar(placement()); localStorage.removeItem(sizeKey(name)); document.documentElement.style.removeProperty(name);});
  divider.addEventListener('keydown', ev => {
    const where = placement(), step = (where === 'side' ? {ArrowLeft: 24, ArrowRight: -24} : {ArrowUp: -24, ArrowDown: 24})[ev.key]; if (!step) return;
    ev.preventDefault();
    const now = where === 'side' ? stage.closest('.main').offsetWidth - stage.offsetWidth : stage.offsetHeight, value = Math.max(where === 'side' ? 270 : 150, now + step), name = sizeVar(where);
    setSize(name, value); localStorage.setItem(sizeKey(name), value);
  });

  // ---------- Controls that get out of the way ----------
  const shownChrome = () => !stage.classList.contains('quiet');
  const canHide = () => !!call() && here() && (isPhone() ? !chatOpen && [...view.tiles.values()].some(t => t.live && !t.self) : !!document.fullscreenElement);
  function chrome(show) {
    stage.classList.toggle('quiet', !show);
    clearTimeout(idle);
    if (show && canHide()) idle = setTimeout(() => {if (canHide() && !document.querySelector('.menu,dialog[open]')) {stage.classList.add('quiet'); if (view.floating()) view.layout();}}, isPhone() ? 5000 : 3000);
    if (view.floating()) view.layout();
  }
  stage.addEventListener('pointermove', ev => {if (ev.pointerType === 'mouse' && (!shownChrome() || document.fullscreenElement)) chrome(true);});
  function fullscreen() {
    if (stage.requestFullscreen) return Promise.resolve(toggleFullscreen(stage)).then(() => chrome(true));
    pickedChat = placement() === 'off' ? null : 'off'; update();
  }

  // ---------- Menus ----------
  async function deviceMenu(anchor, kind) {
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []), p = S.prefs;
    const failed = error => toast(mediaError(error), {tone: 'error'});
    const setting = {label: 'Voice & video settings', icon: 'settings', run: () => ctx.openSettings('voice')};
    if (kind === 'camera') {
      const choices = cameraChoices(devices, engine.camera?.getVideoTracks()[0], {mobile: isTouch()});
      return menu(anchor, [{header: 'Camera'},
        ...choices.map(c => ({label: c.label, icon: 'video', active: c.active, run: () => engine.selectCamera(c).then(savePrefs, failed)})), 'sep',
        {label: 'Mirror my video', icon: 'mirror', active: p.mirror !== false, run: () => {p.mirror = p.mirror === false; savePrefs(); update();}}, setting], {align: 'center', above: true});
    }
    const list = type => devices.filter(d => d.kind === type && d.deviceId), out = list('audiooutput');
    menu(anchor, [{header: 'Microphone'},
      ...list('audioinput').map((d, i) => ({label: d.label || 'Microphone ' + (i + 1), icon: 'mic', active: (p.input || 'default') === d.deviceId, run: () => {p.input = d.deviceId; savePrefs(); engine.switchInput().catch(failed);}})),
      ...(out.length ? ['sep', {header: 'Speaker'}, ...out.map((d, i) => ({label: d.label || 'Speaker ' + (i + 1), icon: 'volume', active: (p.output || 'default') === d.deviceId, run: () => {p.output = d.deviceId; savePrefs(); update();}}))] : []), 'sep',
      {label: 'Noise suppression', icon: 'audio', active: p.noise !== false, run: () => {p.noise = p.noise === false; savePrefs(); engine.switchInput().catch(failed);}}, setting], {align: 'center', above: true});
  }
  function moreMenu(anchor) {
    const rec = captures.status().mine, phone = isPhone();
    const el = menu(anchor, [
      {html: `<div class="react-row">${REACTIONS.map((r, n) => `<button class="react-pick" data-n="${n}" aria-label="React ${r}">${r}</button>`).join('')}</div>`}, 'sep',
      ...(phone ? [{label: 'Activities', icon: 'activity', hint: 'Games, drawing, movies', run: openActivities}] : []),
      ...(phone && canShareScreen() ? [{label: engine.screen ? 'Screen share' : 'Share screen', icon: 'share', run: () => share.open(anchor)}] : []),
      {label: 'Take a screenshot', icon: 'camera', hint: phone ? '' : 'Ctrl Shift S', run: captures.screenshot},
      {label: rec ? 'Stop recording' : 'Record the call', icon: rec ? 'stop' : 'record', danger: !!rec, run: rec ? captures.stop : captures.record},
      'sep',
      {label: 'Sleep mode', icon: 'moon', hint: 'Dim screen, stay on call', run: sleep.open},
      {label: 'Wake them up', icon: 'bell', hint: 'Play a sound', run: () => menu(anchor, wakeBoard.items(), {align: 'center', above: true})},
      'sep',
      ...(phone ? [{label: 'Pop out', icon: 'pip', run: () => popout.open()}, {label: 'Microphone & speaker', icon: 'mic', run: () => deviceMenu(anchor, 'mic')}, {label: 'Camera', icon: 'flipCamera', run: () => deviceMenu(anchor, 'camera')}] : []),
      {label: engine.deafened ? 'Hear everyone again' : 'Deafen', icon: engine.deafened ? 'headphones' : 'deafen', hint: phone ? 'Mute everyone' : 'Ctrl Shift D', run: toggleDeafen},
      {label: 'Connection', icon: 'wifi', run: connectionInfo},
      {label: 'Call settings', icon: 'settings', run: () => ctx.openSettings('calls')}
    ], {align: 'center', above: true});
    if (!el) return;
    renderEmoji(el);
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {captures.react(+b.dataset.n); closeMenu();});
  }
  const bigView = () => (S.prefs.callView || 'auto') === 'auto' ? isPhone() : S.prefs.callView === 'big';
  function viewMenu(anchor) {
    const p = S.prefs, where = placement();
    const set = patch => () => {Object.assign(p, patch); focus = null; savePrefs(); update();};
    const chat = v => () => {p.callChat = v; pickedChat = null; savePrefs(); update();};
    menu(anchor, [
      {header: 'Cameras'},
      {label: 'Same size', icon: 'grid', active: !bigView(), run: set({callView: 'equal', swapSelf: false})},
      {label: 'Them big, me small', icon: 'pip', active: bigView(), run: set({callView: 'big', swapSelf: false})},
      {label: 'Hide my own camera from me', icon: 'invisible', active: !!p.hideSelf, run: set({hideSelf: !p.hideSelf})},
      ...(isPhone() ? [] : ['sep', {header: 'Chat'}, {label: 'Beside the call', icon: 'columns', active: where === 'side', run: chat('side')}, {label: 'Under the call', icon: 'rows', active: where === 'below', run: chat('below')}, {label: 'Hidden', icon: 'box', active: where === 'off', run: chat('off')}])
    ], {align: 'end'});
  }
  function tileMenu(tile, anchor, x, y) {
    const t = tile.data, p = S.prefs, uid = t.uid, theirs = !t.self, camera = t.kind === 'camera';
    const slider = (label, ic, key, min, max, value) => ({html: `<div class="menu-slider"><span>${icon(ic, 18)} ${label}</span><input type="range" min="${min}" max="${max}" value="${value}" data-map="${key}" aria-label="${label}"><output>${value}%</output></div>`});
    const el = menu(anchor || tile.el, [
      {header: t.self ? 'You' : user(uid).name},
      ...(view.tiles.size + extras().length > 1 && tile.key !== view.floating() ? [{label: focus === tile.key ? 'Back to everyone' : 'Make bigger', icon: focus === tile.key ? 'grid' : 'expand', run: () => {focus = focus === tile.key ? null : tile.key; update();}}] : []),
      ...(!theirs && camera ? [{label: 'Flip camera', icon: 'flipCamera', disabled: !engine.camera, run: flipCamera}, {label: 'Mirror my video', icon: 'mirror', active: p.mirror !== false, run: () => {p.mirror = p.mirror === false; savePrefs(); update();}}] : []),
      ...(theirs ? [{label: 'Pop out', icon: 'pip', disabled: !tile.live, run: () => popout.open(tile.key)}] : []),
      ...(theirs && camera ? [{label: 'Fill the frame', icon: 'expandAll', active: p.videoFit === 'fill', run: () => {p.videoFit = p.videoFit === 'fill' ? 'smart' : 'fill'; savePrefs(); update();}}] : []),
      ...(theirs ? ['sep', slider('Volume', 'volume', 'userVolumes', 0, 100, Math.min(100, p.userVolumes?.[uid] ?? 100))] : []),
      ...(theirs && camera ? [slider('Brighten in the dark', 'sun', 'brighten', 100, 350, p.brighten?.[uid] || 100)] : []),
      ...(theirs ? ['sep', {label: 'View profile', icon: 'profile', run: () => ctx.profile(uid)}] : [])
    ], x !== undefined ? {x, y} : {align: 'end'});
    el?.querySelectorAll('[data-map]').forEach(input => input.oninput = () => {
      p[input.dataset.map] = {...p[input.dataset.map], [uid]: +input.value};
      input.nextElementSibling.textContent = input.value + '%'; savePrefs(); update();
    });
  }
  function connectionInfo() {
    const d = modal('Connection', '<div class="stats"></div>', {size: 'small'});
    const limit = q => q && q !== 'none' ? ` · held back by ${q === 'cpu' ? 'this device' : 'the network'}` : '';
    const draw = () => {
      if (!d.isConnected) return clearInterval(t);
      setHTML(d.querySelector('.stats'), engine.stats.map(s => `<div class="stat-row"><strong>${e(user(s.uid).name)}</strong><span>${Math.round(s.rtt)} ms · ${s.relay ? 'Relayed' : 'Direct'} · ${(s.loss * 100).toFixed(1)}% lost</span></div>`
        + (s.video || []).filter(v => v.height).map(v => `<div class="stat-row sub"><span>${v.kind === 'screen' ? 'Your screen' : 'Your camera'}</span><span>${v.width}×${v.height} · ${Math.round(v.fps || 0)} fps · ${(v.bitrate / 1e6).toFixed(1)} Mbps${limit(v.quality)}</span></div>`).join('')).join('') || '<p class="muted">Waiting for someone to connect…</p>');
    };
    const t = setInterval(draw, 1500); draw();
  }
  function openActivities() {activities.open();}
  const actions = {
    mute: toggleMute, camera: toggleCamera, leave, flip: flipCamera, fullscreen, activities: openActivities, 'stop-share': () => share.stop(), 'stop-rec': () => captures.stop(),
    'mic-menu': b => deviceMenu(b, 'mic'), 'cam-menu': b => deviceMenu(b, 'camera'), share: b => share.open(b), 'share-settings': b => share.settings(b),
    view: viewMenu, more: moreMenu, pip: () => popout.open(), minimize: () => ctx.minimize(), chat: () => showChat()
  };
  stage.addEventListener('click', ev => {const b = ev.target.closest('[data-act]'); if (b) actions[b.dataset.act]?.(b);});

  // ---------- Who is on screen ----------
  function people() {
    const me = S.user.uid, info = call();
    const list = [{key: me + '-camera', uid: me, kind: 'camera', self: true, stream: engine.camera, cam: !!engine.camera, mic: !engine.muted, deaf: engine.deafened}];
    if (engine.screen) list.push({key: me + '-screen', uid: me, kind: 'screen', self: true, stream: engine.screen, mic: true});
    for (const p of engine.remote.values()) {
      list.push({key: p.uid + '-camera', uid: p.uid, kind: 'camera', stream: p.streams.camera, cam: !!p.state.camera, mic: p.state.mic !== false, deaf: !!p.state.deaf});
      if (p.state.screen) list.push({key: p.uid + '-screen', uid: p.uid, kind: 'screen', stream: p.streams.screen, mic: true});
    }
    const calling = info.caller === me && info.status === 'ringing' && !engine.remote.size;
    if (calling) for (const m of (conversation(info.conversation)?.members || []).filter(m => m.uid !== me).slice(0, 8)) list.push({key: 'ring-' + m.uid, uid: m.uid, kind: 'camera', ringing: true});
    return {list, calling};
  }
  function extras() {
    const film = watch.tile(), game = activities.tile();
    return [
      film && {key: 'watch', el: film, aspect: () => {const v = film.querySelector('video'); return v?.videoWidth ? v.videoWidth / v.videoHeight : 16 / 9;}},
      game && {key: 'activity', el: game, aspect: activities.aspect}
    ].filter(Boolean);
  }
  function popoutTiles(only) {
    const all = [...view.tiles.values()].filter(t => !t.data.ringing), theirs = all.filter(t => !t.self), screens = theirs.filter(t => t.kind === 'screen');
    const chosen = only ? all.filter(t => t.key === only) : screens.length ? screens : theirs;
    const list = chosen.length ? [...chosen] : theirs.length ? theirs : all;
    if (S.prefs.pipShow === 'everyone' && !only) list.push(...all.filter(t => t.self && t.kind === 'camera' && !list.includes(t)));
    return list.map(t => ({key: t.key, uid: t.data.uid, kind: t.kind, stream: t.live ? t.data.stream : null, aspect: t.aspect, video: t.video, mirror: t.self && t.kind === 'camera' && S.prefs.mirror !== false}));
  }

  let queued = false;
  function update() {if (!queued) {queued = true; queueMicrotask(() => {queued = false; render();});}}
  function end() {
    if (stage.hidden && !ticking) return;
    stage.hidden = true; float.hide(); view.clear(); audios.replaceChildren(); sleep.close(); popout.close();
    clearInterval(ticking); ticking = null; clearTimeout(idle); outgoing?.pause(); outgoing = null; focus = null; chatOpen = false; known.clear();
    stage.classList.remove('quiet'); document.body.classList.remove('in-call');
    media(null); applyPlacement(); ctx.onChange?.();
  }
  function render() {
    const info = call();
    if (!info) return end();
    document.body.classList.add('in-call');
    if (!ticking) {ticking = setInterval(tick, 1000); media(info);}
    const {list, calling} = people(), p = S.prefs, self = S.user.uid + '-camera';
    if (calling && !outgoing) outgoing = sound('call_calling', true);
    if (!calling && outgoing) {outgoing.pause(); outgoing = null;}
    stage.hidden = !here();
    const seen = list.filter(t => !(t.key === self && p.hideSelf && list.length > 1));
    const all = [...seen, ...extras()], faces = seen.filter(t => t.kind === 'camera');
    // Something new to look at (a screen, a film, a game) takes the big spot once.
    for (const t of all) if ((t.kind === 'screen' && !t.self || t.el) && !known.has(t.key)) {known.add(t.key); focus = t.key;}
    for (const key of [...known]) if (!all.some(t => t.key === key)) known.delete(key);
    if (focus && !all.some(t => t.key === focus)) focus = null;
    let floatKey = null;
    if (bigView() && all.length === 2 && faces.length === 2 && !focus) floatKey = p.swapSelf && !calling ? faces.find(t => !t.self).key : self;
    applyPlacement();
    view.set(all, {focusKey: focus, floatKey, person: user, speaking: d => d.kind === 'camera' && !d.ringing && d.mic && engine.speaking.get(d.uid)});
    stage.classList.toggle('no-video', !all.some(t => t.el || t.kind === 'screen' || t.cam));
    const flip = view.tiles.get(self)?.el.querySelector('[data-t=flip]'); if (flip) flip.hidden = !isTouch() || !engine.camera;
    playAudio(); paintTop(); paintDock(); paintNotices(); paintFloat(); popout.sync(); watch.sync?.();
    const hideable = canHide();
    if (hideable !== wasHideable) {wasHideable = hideable; chrome(true);}
    ctx.onChange?.();
    tick();
  }
  function playAudio() {
    const want = new Map();
    for (const p of engine.remote.values()) for (const kind of ['mic', 'screenAudio']) if (p.streams[kind]) want.set(p.uid + '-' + kind, {uid: p.uid, stream: p.streams[kind]});
    for (const a of [...audios.children]) if (!want.has(a.dataset.a)) {a.srcObject = null; a.remove();}
    for (const [id, {uid, stream}] of want) {
      let a = audios.querySelector(`[data-a="${CSS.escape(id)}"]`);
      if (!a) {a = document.createElement('audio'); a.dataset.a = id; a.autoplay = true; a.setAttribute('playsinline', ''); audios.append(a);}
      if (a.srcObject !== stream) a.srcObject = stream;
      a.muted = engine.deafened;
      a.volume = Math.max(0, Math.min(1, (S.prefs.volume ?? 100) / 100 * (S.prefs.userVolumes?.[uid] ?? 100) / 100));
      if (a.setSinkId && (S.prefs.output || '') !== a.sinkId) a.setSinkId(S.prefs.output || '').catch(() => {});
      if (a.paused) a.play().catch(() => {});
    }
  }
  function statusText() {
    const info = call();
    if (engine.status === 'Connected') return clock(seconds());
    return info.status === 'ringing' && info.caller === S.user.uid && !engine.remote.size ? 'Ringing…' : engine.status || 'Connecting';
  }
  function tick() {
    if (!call()) return;
    const status = statusText(), small = $('.call-title small');
    if (small.textContent !== status) small.textContent = status;
    float.setLabel(`${title(conversation(call().conversation))} · ${status}`);
    ctx.onClock?.(status);
    if (engine.screen) share.check();
    if (captures.status().mine || engine.screen && !stage.hidden) paintNotices();
  }
  function paintTop() {
    const strong = $('.call-title strong'), name = title(conversation(call().conversation)), full = document.fullscreenElement === stage;
    if (strong.textContent !== name) strong.textContent = name;
    setHTML($('.call-top-actions'), isPhone()
      ? (engine.camera ? iconButton('flipCamera', 'Flip camera', 'data-act="flip"', 20) : '') + iconButton('grid', 'View', 'data-act="view"', 20)
      : iconButton('layout', 'View', 'data-act="view"', 18) + iconButton('pip', 'Pop out', 'data-act="pip"', 18) + iconButton(full ? 'exitFullscreen' : 'fullscreen', full ? 'Exit full screen' : 'Full screen', 'data-act="fullscreen"', 18));
  }
  function paintNotices() {
    if (!call()) return;
    const {mine, others} = captures.status();
    setHTML($('.call-notices'), (mine ? `<span class="notice-pill rec"><i></i>Recording ${mine}<button data-act="stop-rec">Stop</button></span>` : '')
      + (others.length ? `<span class="notice-pill rec"><i></i>${e(others.join(', '))} ${others.length > 1 ? 'are' : 'is'} recording</span>` : '')
      + (engine.screen ? `<span class="notice-pill">${icon('share', 14)}<b>${e(share.describe())}</b><button data-act="share-settings">Quality</button><button data-act="stop-share">Stop</button></span>` : ''));
  }
  const control = (act, ic, label, {off = false, on = false, more = '', dot = false} = {}) => `<div class="ctl ${off ? 'off' : ''} ${on ? 'on' : ''}"><button type="button" class="ctl-main" data-act="${act}" aria-label="${e(label)}" data-tip="${e(label)}" aria-pressed="${on || off}">${icon(ic, 22)}</button>${dot ? '<b class="ctl-dot"></b>' : ''}${more ? `<button type="button" class="ctl-more" data-act="${more}" aria-label="Choose device">${icon('down', 14)}</button>` : ''}</div>`;
  function paintDock() {
    if (!call()) return;
    const phone = isPhone(), cam = !!engine.camera;
    setHTML(dock, control('mute', engine.muted ? 'micOff' : 'mic', (engine.muted ? 'Unmute' : 'Mute') + (phone ? '' : ' (Ctrl Shift M)'), {off: engine.muted, more: phone ? '' : 'mic-menu'})
      + control('camera', cam ? 'video' : 'videoOff', cam ? 'Turn camera off' : 'Turn camera on', {off: !cam, more: phone ? '' : 'cam-menu'})
      + (phone ? control('chat', 'chat', chatOpen ? 'Hide chat' : 'Show chat', {on: chatOpen, dot: !chatOpen && !!conversation(call().conversation)?.unread})
        : (canShareScreen() ? control('share', 'share', engine.screen ? 'Screen share' : 'Share your screen', {on: !!engine.screen}) : '') + control('activities', 'activity', 'Activities', {on: !!activities.tile() || !!watch.tile()}))
      + control('more', 'more', 'More') + `<button type="button" class="ctl-leave" data-act="leave" aria-label="Leave call" data-tip="Leave call">${icon('hangup', 22)}</button>`);
  }
  function paintFloat() {
    if (here() || popout.isOpen()) return float.hide();
    const tiles = [...view.tiles.values()], theirs = tiles.filter(t => !t.self), pick = theirs.find(t => t.kind === 'screen' && t.live) || theirs.find(t => t.live) || theirs[0] || tiles[0];
    if (pick) float.show({kind: pick.kind, stream: pick.live ? pick.data.stream : null}, user(pick.data.uid), engine.muted, S.prefs.brighten?.[pick.data.uid] || 100);
  }
  // Lock screen, headset and system controls.
  function media(info) {
    const m = navigator.mediaSession; if (!m) return;
    const handle = (name, fn) => {try {m.setActionHandler(name, info ? fn : null);} catch {}};
    handle('hangup', leave); handle('togglemicrophone', toggleMute); handle('togglecamera', toggleCamera);
    handle('enterpictureinpicture', S.prefs.autoPip ? () => popout.open() : null);
    try {
      m.metadata = info ? new MediaMetadata({title: 'Call with ' + title(conversation(info.conversation)), artist: 'Vela', artwork: [{src: new URL('icons/icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png'}]}) : null;
      m.setMicrophoneActive?.(!!info && !engine.muted); m.setCameraActive?.(!!info && !!engine.camera);
    } catch {}
  }

  engine.addEventListener('change', update);
  engine.addEventListener('speaking', () => {for (const t of view.tiles.values()) t.el.classList.toggle('speaking', !!(t.kind === 'camera' && t.data.mic && !t.data.ringing && engine.speaking.get(t.data.uid)));});
  engine.addEventListener('error', ev => toast(ev.detail, {tone: 'error'}));
  document.addEventListener('fullscreenchange', () => {if (call()) {chrome(true); update();}});
  document.addEventListener('visibilitychange', () => {if (document.hidden || !call()) return; update(); for (const v of stage.querySelectorAll('video')) if (v.srcObject && v.paused) v.play().catch(() => {});});
  addEventListener('resize', () => call() && update());
  addEventListener('keydown', ev => {
    if (!call() || !ev.ctrlKey || !ev.shiftKey) return;
    const run = {m: toggleMute, d: toggleDeafen, s: captures.screenshot}[ev.key.toLowerCase()];
    if (run) {ev.preventDefault(); run();}
  });
  return {stage, float: float.el, ring, update, start, join, leave, toggleMute, toggleDeafen, toggleCamera, syncIncoming, hideIncoming, goToCall, applyPlacement, showChat,
    media: () => call() && media(call()), focus: key => {focus = key; update();}};
}

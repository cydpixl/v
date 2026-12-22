import {icon} from './ui/icons.js';
import {$, toast, menu, modal, iconButton, toggleFullscreen} from './ui/kit.js';
import {escape as e, avatar, mediaError} from './util.js';
import {createMoments} from './studio/moments.js';
import {cameraChoices} from './camera-devices.mjs';

const fmt = s => {s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');};

// Owns the call stage, tiles, controls, incoming ring, screen-share settings and fullscreen.
export function createCallUI(ctx) {
  const {engine, S, api, user, title, other, conversation, openChat, sound, refresh, savePrefs, watch} = ctx;
  let layout = localStorage.getItem('vela.next.call.layout') || 'auto'; // auto | grid | spotlight
  let pinned = null, lastSpeaker = null, clock = null, ringing = null, outgoingSound = null, incomingTimer = null, expanded = false;

  const stage = document.createElement('section');
  stage.id = 'call-stage';
  stage.className = 'call-stage';
  stage.hidden = true;
  stage.setAttribute('aria-label', 'Call');
  stage.innerHTML = `<div class="call-top"><div class="call-title"><span class="live-dot"></span><strong></strong><small class="call-meta"></small></div><div class="call-top-actions">${iconButton('grid', 'Change layout', 'data-act="layout"', 18)}${iconButton('pip', 'Pop out (picture in picture)', 'data-act="pip"', 18)}${iconButton('expand', 'Expand call', 'data-act="expand"', 18)}${iconButton('fullscreen', 'Fullscreen', 'data-act="fullscreen"', 18)}</div></div><div class="call-body"><div class="call-spot"></div><div class="call-tiles"></div></div><div class="share-banner" hidden></div><div class="call-controls" role="toolbar" aria-label="Call controls"></div><div class="call-resize" title="Drag to resize" aria-hidden="true"></div><div id="remote-audios" hidden></div>`;
  const tilesBox = stage.querySelector('.call-tiles'), spot = stage.querySelector('.call-spot'), controls = stage.querySelector('.call-controls'), audios = stage.querySelector('#remote-audios');

  const moments = createMoments(ctx,stage);
  const float = document.createElement('div');
  float.className = 'call-float';
  float.hidden = true;
  float.innerHTML = `<div class="float-video"></div><div class="float-bar"><button class="float-return" data-act="return">${icon('phone', 15)}<span></span></button>${iconButton('mic', 'Mute', 'data-act="mute"', 16)}${iconButton('hangup', 'Leave call', 'data-act="leave" class="icon-btn danger"', 16)}</div>`;

  // Resizable stage height (inline mode)
  let resizing = null;
  stage.querySelector('.call-resize').addEventListener('pointerdown', ev => {resizing = {y: ev.clientY, h: stage.offsetHeight}; ev.target.setPointerCapture(ev.pointerId);});
  stage.querySelector('.call-resize').addEventListener('pointermove', ev => {if (!resizing) return; const h = Math.max(220, Math.min(innerHeight - 220, resizing.h + ev.clientY - resizing.y)); stage.style.setProperty('--stage-h', h + 'px'); localStorage.setItem('vela.next.call.height', h);});
  stage.querySelector('.call-resize').addEventListener('pointerup', () => resizing = null);
  const savedH = +localStorage.getItem('vela.next.call.height'); if (savedH) stage.style.setProperty('--stage-h', savedH + 'px');

  // Draggable floating mini player
  let dragging = null;
  float.addEventListener('pointerdown', ev => {if (ev.target.closest('button')) return; dragging = {x: ev.clientX - float.offsetLeft, y: ev.clientY - float.offsetTop}; float.setPointerCapture(ev.pointerId);});
  float.addEventListener('pointermove', ev => {if (!dragging) return; float.style.left = Math.max(8, Math.min(innerWidth - float.offsetWidth - 8, ev.clientX - dragging.x)) + 'px'; float.style.top = Math.max(8, Math.min(innerHeight - float.offsetHeight - 8, ev.clientY - dragging.y)) + 'px'; float.style.right = float.style.bottom = 'auto';});
  float.addEventListener('pointerup', () => dragging = null);
  float.addEventListener('click', ev => {
    const act = ev.target.closest('[data-act]')?.dataset.act;
    if (act === 'return' || (!act && !ev.target.closest('button'))) goToCall();
    if (act === 'mute') toggleMute();
    if (act === 'leave') leave();
  });

  const call = () => engine.info;
  const inCallView = () => call() && S.active === call().conversation;
  function goToCall() {if (call()) openChat(call().conversation);}

  async function start(cid, kind) {
    const c = conversation(cid);
    if (c?.communicationBlocked) return toast('Calling is unavailable in this conversation.');
    if (!navigator.mediaDevices?.getUserMedia) return toast('Calling needs a secure browser with microphone support.');
    if (call() && call().conversation !== cid) {if (!confirm('Leave your current call and start a new one?')) return; await engine.leave();}
    const existing = c?.call;
    if (existing && existing.status !== 'ended') return join(existing, kind === 'video');
    const result = await api('/conversations/' + encodeURIComponent(cid) + '/calls', {method: 'POST', body: {kind}});
    sessionStorage.setItem('vela.next.dismiss.' + result.call.id, '1');
    hideIncoming();
    await engine.join(result.call, result.members);
    sound('user_join');
    refresh();
  }
  async function join(info, video = false) {
    sessionStorage.setItem('vela.next.dismiss.' + info.id, '1');
    hideIncoming();
    if (S.active !== info.conversation) await openChat(info.conversation);
    const c = conversation(info.conversation);
    await engine.join(video ? {...info, kind: 'video'} : {...info, kind: info.kind === 'video' && video !== false ? 'video' : 'voice'}, c?.members || []);
    sound('user_join');
    refresh();
  }
  async function leave() {
    try {await engine.leave();} catch {}
    sound('disconnect');
    expanded = false;
    document.body.classList.remove('call-expanded');
    refresh();
  }
  function toggleMute() {engine.toggleMute(); S.prefs.muted = engine.muted; savePrefs(); sound(engine.muted ? 'mute' : 'unmute');}
  function toggleDeafen() {engine.toggleDeafen(); sound(engine.deafened ? 'deafen' : 'undeafen');}
  async function toggleCamera() {
    try {await engine.enableCamera(!engine.camera); sound(engine.camera ? 'camera_on' : 'camera_off');} catch (error) {toast(mediaError(error), {tone: 'error'});}
  }

  // ---------- Incoming ring ----------
  const ring = document.createElement('div');
  ring.className = 'incoming';
  ring.hidden = true;
  function showIncoming(info) {
    if (!info || engine.info?.id === info.id || sessionStorage.getItem('vela.next.dismiss.' + info.id)) return;
    if (Date.now() > info.created + 45000 || info.participants?.some(p => p.uid === S.user.uid) || !info.participants?.some(p => p.uid === info.caller)) return;
    if (S.incoming?.id === info.id) return;
    S.incoming = info;
    const c = conversation(info.conversation), caller = user(info.caller);
    ring.innerHTML = `<div class="incoming-card" role="alertdialog" aria-label="Incoming call"><div class="ring-avatar">${avatar(caller, 'xl', {presence: false})}</div><div class="incoming-text"><strong>${e(caller.name)}</strong><span>${info.kind === 'video' ? 'Video call' : 'Voice call'}${c?.kind === 'group' ? ' · ' + e(title(c)) : ''}</span></div><div class="incoming-actions"><button class="round danger" data-ring="decline" aria-label="Decline" data-tip="Decline">${icon('hangup', 22)}</button><button class="round ok" data-ring="voice" aria-label="Accept with audio" data-tip="Accept">${icon('phone', 22)}</button>${info.kind === 'video' ? `<button class="round ok" data-ring="video" aria-label="Accept with video" data-tip="Accept with video">${icon('video', 22)}</button>` : ''}</div></div>`;
    ring.hidden = false;
    ring.querySelectorAll('[data-ring]').forEach(b => b.onclick = () => {
      const a = b.dataset.ring;
      if (a === 'decline') {sessionStorage.setItem('vela.next.dismiss.' + info.id, '1'); hideIncoming();}
      else join(info, a === 'video').catch(err => toast(mediaError(err), {tone: 'error'}));
    });
    ringing?.pause();
    ringing = sound('call_ringing', true);
    ctx.notify?.({title: caller.name, body: 'Incoming ' + (info.kind === 'video' ? 'video' : 'voice') + ' call', tag: 'call-' + info.id});
    clearTimeout(incomingTimer);
    incomingTimer = setTimeout(() => {if (S.incoming?.id === info.id) {sessionStorage.setItem('vela.next.dismiss.' + info.id, '1'); hideIncoming();}}, Math.max(1000, info.created + 45000 - Date.now()));
  }
  function hideIncoming() {clearTimeout(incomingTimer); S.incoming = null; ringing?.pause(); ringing = null; ring.hidden = true; ring.innerHTML = '';}
  function syncIncoming() {
    const pending = S.conversations.map(c => c.call).filter(c => c && c.status === 'ringing' && c.caller !== S.user.uid);
    if (S.incoming && !pending.some(c => c.id === S.incoming.id)) hideIncoming();
    if (S.user.status !== 'dnd') for (const c of pending) showIncoming(c);
  }

  // ---------- Screen share ----------
  const SURFACES = [['monitor', 'monitor', 'Entire screen'], ['window', 'window', 'Window'], ['browser', 'tab', 'Browser tab']];
  const RES = [['auto', 'Source'], ['2160', '4K'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']];
  const FPS = [[15, '15'], [30, '30'], [60, '60']];
  function seg(name, items, value) {
    return `<div class="segmented" role="radiogroup" data-seg="${name}">${items.map(([v, l, ic]) => `<button type="button" role="radio" aria-checked="${String(v) === String(value)}" data-v="${v}">${ic ? icon(ic, 16) : ''}<span>${l}</span></button>`).join('')}</div>`;
  }
  function shareDialog() {
    if (!call()) return toast('Join a call first.');
    const prev = {surface: 'monitor', quality: '1080', fps: 30, mode: 'motion', audio: true, ...JSON.parse(localStorage.getItem('vela.next.share') || '{}')};
    const live = !!engine.screen;
    const d = modal(live ? 'Screen share settings' : 'Share your screen', `
      <div class="share-form">
        ${live ? '' : `<label class="field-label">What to share</label><div class="share-surfaces" data-seg="surface">${SURFACES.map(([v, ic, l]) => `<button type="button" role="radio" data-v="${v}" aria-checked="${v === prev.surface}"><span class="surf-icon">${icon(ic, 28)}</span><span>${l}</span></button>`).join('')}</div><p class="hint">Your browser asks you to pick the exact screen, window or tab next.</p>`}
        <label class="field-label">Resolution</label>${seg('quality', RES, prev.quality)}
        <label class="field-label">Frame rate</label>${seg('fps', FPS.map(([v, l]) => [v, l + ' fps']), prev.fps)}
        <label class="field-label">Optimize for</label>${seg('mode', [['motion', 'Smooth motion', 'play'], ['text', 'Sharp text', 'doc']], prev.mode)}
        ${live ? '' : `<label class="switch-row"><span><strong>Share audio</strong><small>Includes tab or system sound when your browser supports it</small></span><input type="checkbox" name="audio" ${prev.audio ? 'checked' : ''}><i></i></label>`}
        <p class="hint">Higher settings need a faster connection. Vela lowers quality automatically when the network struggles.</p>
        <p class="form-error" role="alert"></p>
        <footer class="modal-actions">${live ? '<button class="btn danger ghost" data-stop>Stop sharing</button><button class="btn ghost" data-switch>Change source</button>' : '<button class="btn ghost" data-close-btn>Cancel</button>'}<button class="btn primary" data-go>${live ? 'Apply' : `${icon('share', 18)} Go live`}</button></footer>
      </div>`, {className: 'share-dialog'});
    const value = {...prev};
    d.querySelectorAll('[data-seg]').forEach(g => g.addEventListener('click', ev => {const b = ev.target.closest('[data-v]'); if (!b) return; g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-checked', x === b)); const key = g.dataset.seg; value[key] = key === 'fps' ? +b.dataset.v : b.dataset.v;}));
    d.querySelector('[data-close-btn]')?.addEventListener('click', () => d.close());
    d.querySelector('[data-stop]')?.addEventListener('click', () => {stopShare(); d.close();});
    d.querySelector('[data-switch]')?.addEventListener('click', async () => {d.close(); try {await engine.startShare({...engine.shareOptions});} catch (err) {if (err?.name !== 'NotAllowedError') toast(mediaError(err), {tone: 'error'});}});
    d.querySelector('[data-go]').onclick = async () => {
      const btn = d.querySelector('[data-go]');
      value.audio = d.querySelector('[name=audio]')?.checked ?? value.audio;
      localStorage.setItem('vela.next.share', JSON.stringify(value));
      btn.disabled = true;
      try {
        if (live) await engine.tuneShare({quality: value.quality, mode: value.mode, fps: value.fps});
        else {await engine.startShare(value); sound('stream_started');}
        d.close();
      } catch (error) {
        btn.disabled = false;
        if (error?.name === 'NotAllowedError') return;
        d.querySelector('.form-error').textContent = mediaError(error);
      }
    };
  }
  async function stopShare() {await engine.stopShare(); sound('stream_ended');}

  // ---------- Devices ----------
  async function deviceMenu(anchor, kind) {
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (kind === 'camera') {
      const choices = cameraChoices(devices, engine.camera?.getVideoTracks()[0], {mobile: matchMedia('(pointer:coarse)').matches});
      return menu(anchor, [{header: 'Camera'}, ...choices.map(c => ({label: c.label, icon: 'video', active: c.active, run: async () => {try {await engine.selectCamera(c); savePrefs();} catch (err) {toast(mediaError(err), {tone: 'error'});}}})), 'sep', {label: S.prefs.mirror !== false ? 'Don’t mirror my video' : 'Mirror my video', icon: 'flipCamera', run: () => {S.prefs.mirror = S.prefs.mirror === false; savePrefs(); update();}}, {label: 'Video settings', icon: 'settings', run: () => ctx.openSettings('voice')}]);
    }
    const inputs = devices.filter(d => d.kind === 'audioinput'), outputs = devices.filter(d => d.kind === 'audiooutput');
    menu(anchor, [{header: 'Microphone'}, ...inputs.map((d, i) => ({label: d.label || 'Microphone ' + (i + 1), icon: 'mic', active: (S.prefs.input || 'default') === d.deviceId, run: async () => {S.prefs.input = d.deviceId; savePrefs(); await engine.switchInput().catch(err => toast(mediaError(err)));}})), ...(outputs.length ? ['sep', {header: 'Speaker'}, ...outputs.map((d, i) => ({label: d.label || 'Speaker ' + (i + 1), icon: 'volume', active: (S.prefs.output || 'default') === d.deviceId, run: () => {S.prefs.output = d.deviceId; savePrefs(); update();}}))] : []), 'sep', {label: S.prefs.noise !== false ? 'Noise suppression: On' : 'Noise suppression: Off', icon: 'audio', run: async () => {S.prefs.noise = S.prefs.noise === false; savePrefs(); await engine.switchInput().catch(() => {});}}, {label: 'Voice settings', icon: 'settings', run: () => ctx.openSettings('voice')}]);
  }

  // ---------- Layout / fullscreen / PiP ----------
  async function popout() {
    const target = stage.querySelector('.call-tile.spotlight video, .call-tile.video-on video');
    if (window.documentPictureInPicture) {
      try {
        const pip = await documentPictureInPicture.requestWindow({width: 480, height: 320});
        [...document.styleSheets].forEach(s => {try {const st = document.createElement('style'); st.textContent = [...s.cssRules].map(r => r.cssText).join(''); pip.document.head.append(st);} catch {const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = s.href; pip.document.head.append(l);}});
        pip.document.body.className = 'pip-body ' + document.documentElement.className;
        const placeholder = document.createElement('div');
        placeholder.className = 'pip-placeholder';
        placeholder.innerHTML = `${icon('pip', 28)}<span>Call is in a picture-in-picture window</span><button class="btn ghost">Bring back</button>`;
        stage.before(placeholder);
        pip.document.body.append(stage);
        stage.classList.add('in-pip');
        placeholder.querySelector('button').onclick = () => pip.close();
        pip.addEventListener('pagehide', () => {stage.classList.remove('in-pip'); placeholder.replaceWith(stage); update();});
        return;
      } catch {}
    }
    if (target && document.pictureInPictureEnabled) await target.requestPictureInPicture().catch(() => toast('Picture-in-picture is unavailable here.'));
    else toast('Turn on a camera or screen share to pop out the call.');
  }
  function setLayout(next) {layout = next; localStorage.setItem('vela.next.call.layout', layout); update();}
  function layoutMenu(anchor) {
    menu(anchor, [{header: 'Layout'}, {label: 'Auto', icon: 'sparkles', hint: 'Grid, spotlight screen shares', active: layout === 'auto', run: () => setLayout('auto')}, {label: 'Grid', icon: 'grid', hint: 'Everyone the same size', active: layout === 'grid', run: () => setLayout('grid')}, {label: 'Spotlight', icon: 'speaker', hint: 'One big tile, others in a strip', active: layout === 'spotlight', run: () => setLayout('spotlight')}, 'sep', {label: S.prefs.hideNoVideo ? 'Show people without video' : 'Hide people without video', icon: 'users', run: () => {S.prefs.hideNoVideo = !S.prefs.hideNoVideo; savePrefs(); update();}}]);
  }
  function toggleExpand(force) {expanded = force ?? !expanded; document.body.classList.toggle('call-expanded', expanded); update();}

  stage.addEventListener('click', ev => {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    ({
      mute: toggleMute, deafen: toggleDeafen, camera: toggleCamera, leave,
      'mic-menu': () => deviceMenu(b, 'mic'), 'cam-menu': () => deviceMenu(b, 'camera'),
      share: () => engine.screen ? shareMenu(b) : shareDialog(), 'share-settings': shareDialog, 'stop-share': stopShare,
      layout: () => layoutMenu(b), pip: popout, expand: () => toggleExpand(), fullscreen: () => toggleFullscreen(stage),
      moments: () => moments.open(), watch: () => watch?.open(), more: () => moreMenu(b)
    })[act]?.();
  });
  function shareMenu(anchor) {
    const o = engine.shareOptions || {};
    menu(anchor, [{header: 'You’re sharing your screen'}, {label: 'Change source', icon: 'refresh', run: async () => {try {await engine.startShare({...o});} catch (err) {if (err?.name !== 'NotAllowedError') toast(mediaError(err));}}}, {label: 'Quality & frame rate', icon: 'gauge', hint: `${o.quality === 'auto' ? 'Source' : o.quality + 'p'} · ${o.fps || 30} fps`, run: shareDialog}, {label: 'Stop sharing', icon: 'stopShare', danger: true, run: stopShare}]);
  }
  function moreMenu(anchor) {
    menu(anchor, [{label:'Camera & captures', icon:'camera', run:moments.open}, {label:'Choose camera', icon:'flipCamera', run:()=>deviceMenu(anchor,'camera')}, {label: engine.deafened ? 'Undeafen' : 'Deafen', icon: engine.deafened ? 'deafen' : 'headphones', hint: 'Ctrl+Shift+D', run: toggleDeafen}, {label: 'Watch together', icon: 'film', run: () => watch?.open()}, {label: 'Change layout', icon: 'grid', run: () => layoutMenu(anchor)}, {label: 'Pop out call', icon: 'pip', run: popout}, 'sep', {label: 'Voice & video settings', icon: 'settings', run: () => ctx.openSettings('voice')}, {label: 'Connection info', icon: 'wifi', run: connectionInfo}]);
  }
  function connectionInfo() {
    const d = modal('Connection info', '<div class="stats"></div>', {size: 'small'});
    const draw = () => {
      if (!d.isConnected) return clearInterval(t);
      const rows = (engine.stats || []).map(s => `<div class="stat-row"><strong>${e(user(s.uid).name)}</strong><span>${s.rtt != null ? Math.round(s.rtt) + ' ms' : '—'} · ${s.relay ? 'Relay' : 'Direct'}${s.loss != null ? ' · ' + (s.loss * 100).toFixed(1) + '% loss' : ''}</span></div>`).join('');
      d.querySelector('.stats').innerHTML = rows || '<p class="muted">Waiting for connection stats…</p>';
    };
    const t = setInterval(draw, 2000); draw();
  }

  // ---------- Render ----------
  function tilesFor() {
    const peers = [...engine.remote.values()];
    const tiles = [{key: S.user.uid + '-camera', uid: S.user.uid, kind: 'camera', self: true, stream: engine.camera, cam: !!engine.camera, mic: !engine.muted, deaf: engine.deafened}];
    if (engine.screen) tiles.push({key: S.user.uid + '-screen', uid: S.user.uid, kind: 'screen', self: true, stream: engine.screen, cam: true, mic: true});
    for (const p of peers) {
      tiles.push({key: p.uid + '-camera', uid: p.uid, kind: 'camera', stream: p.streams.camera, cam: !!p.state.camera, mic: !!p.state.mic, deaf: !!p.state.deaf});
      if (p.state.screen) tiles.push({key: p.uid + '-screen', uid: p.uid, kind: 'screen', stream: p.streams.screen, cam: true, mic: true});
    }
    const info = call(), c = conversation(info?.conversation);
    const outgoing = info && info.caller === S.user.uid && info.status === 'ringing' && !peers.length;
    if (outgoing && c) for (const m of c.members.filter(m => m.uid !== S.user.uid).slice(0, 8)) tiles.push({key: 'ring-' + m.uid, uid: m.uid, kind: 'camera', ringing: true});
    return {tiles, outgoing};
  }
  function update() {
    const info = call();
    if (!info) {
      stage.hidden = true; float.hidden = true;
      clearInterval(clock); clock = null;
      outgoingSound?.pause(); outgoingSound = null;
      tilesBox.innerHTML = spot.innerHTML = audios.innerHTML = '';
      pinned = null;
      document.body.classList.remove('in-call', 'call-expanded');
      expanded = false;
      ctx.onChange?.();
      return;
    }
    document.body.classList.add('in-call');
    const c = conversation(info.conversation);
    stage.classList.toggle('fit-cameras',!!S.prefs.fitCamera);
    const {tiles, outgoing} = tilesFor();
    if (outgoing && !outgoingSound) outgoingSound = sound('call_calling', true);
    if (!outgoing && outgoingSound) {outgoingSound.pause(); outgoingSound = null;}
    const showStage = inCallView() || stage.classList.contains('in-pip');
    stage.hidden = !showStage;
    float.hidden = showStage || !!document.fullscreenElement;
    stage.querySelector('.call-title strong').textContent = title(c);
    if (!clock) clock = setInterval(paintClock, 1000);
    paintClock();
    const screenTile = tiles.find(t => t.kind === 'screen');
    const videoTiles = tiles.filter(t => !t.ringing && (t.kind === 'screen' || t.cam));
    const visible = tiles.filter(t => t.ringing || t.kind === 'screen' || t.cam || !S.prefs.hideNoVideo);
    if (pinned && !visible.some(t => t.key === pinned)) pinned = null;
    const speakerKey = [...engine.speaking].find(([uid, v]) => v && uid !== S.user.uid)?.[0];
    if (speakerKey) lastSpeaker = speakerKey + '-camera';
    let spotKey = pinned;
    if (!spotKey && layout === 'auto' && screenTile) spotKey = screenTile.key;
    if (!spotKey && layout === 'spotlight') spotKey = screenTile?.key || (lastSpeaker && visible.some(t => t.key === lastSpeaker) ? lastSpeaker : null) || videoTiles.find(t => !t.self)?.key || visible.find(t => !t.self)?.key || visible[0]?.key;
    if (visible.length < 2) spotKey = null;
    if (layout === 'grid' && !pinned) spotKey = null;
    stage.classList.toggle('has-spot', !!spotKey);
    stage.classList.toggle('voice-only', !videoTiles.length);
    stage.classList.toggle('expanded', expanded);
    stage.classList.toggle('ringing', !!outgoing);
    stage.querySelector('[data-act="expand"]').innerHTML = icon(expanded ? 'collapse' : 'expand', 18);
    stage.querySelector('[data-act="expand"]').dataset.tip = expanded ? 'Show chat' : 'Expand call';
    stage.querySelector('[data-act="fullscreen"]').innerHTML = icon(document.fullscreenElement === stage ? 'exitFullscreen' : 'fullscreen', 18);
    const gridTiles = visible.filter(t => t.key !== spotKey);
    tilesBox.style.setProperty('--n', Math.max(1, spotKey ? gridTiles.length : visible.length));
    tilesBox.dataset.count = Math.min(spotKey ? gridTiles.length : visible.length, 9);
    for (const old of [...tilesBox.children, ...spot.children]) if (!visible.some(t => t.key === old.dataset.tile)) old.remove();
    for (const t of visible) {
      let tile = stage.querySelector(`[data-tile="${CSS.escape(t.key)}"]`);
      if (!tile) {
        tile = document.createElement('div');
        tile.className = 'call-tile';
        tile.dataset.tile = t.key;
        tile.tabIndex = 0;
        tile.innerHTML = `<video autoplay playsinline muted></video><div class="tile-face"></div><div class="tile-label"><span class="tile-name"></span><span class="tile-icons"></span></div><div class="tile-actions">${iconButton('pin', 'Spotlight', 'data-t="pin"', 16)}${iconButton('fullscreen', 'Fullscreen', 'data-t="fs"', 16)}${iconButton('more', 'More', 'data-t="more"', 16)}</div>`;
        tile.addEventListener('dblclick', ev => {if (!ev.target.closest('button')) toggleFullscreen(tile);});
        tile.addEventListener('click', ev => {
          const a = ev.target.closest('[data-t]')?.dataset.t;
          if (a === 'pin') {pinned = pinned === t.key ? null : t.key; update();}
          if (a === 'fs') toggleFullscreen(tile);
          if (a === 'more') tileMenu(tile, ev.target.closest('[data-t]'));
        });
        tile.addEventListener('contextmenu', ev => {ev.preventDefault(); tileMenu(tile, null, ev.clientX, ev.clientY);});
      }
      tile._t = t;
      const host = t.key === spotKey ? spot : tilesBox;
      if (tile.parentElement !== host) host.append(tile);
      const person = user(t.uid);
      const videoOn = !!t.stream && (t.kind === 'screen' || t.cam);
      tile.classList.toggle('video-on', videoOn);
      tile.classList.toggle('screen', t.kind === 'screen');
      tile.classList.toggle('spotlight', t.key === spotKey);
      tile.classList.toggle('pinned', t.key === pinned);
      tile.classList.toggle('ringing', !!t.ringing);
      tile.classList.toggle('speaking', !!(engine.speaking.get(t.uid) && t.mic && t.kind === 'camera'));
      tile.classList.toggle('self', !!t.self);
      const faceKey = person.name + '|' + person.avatar;
      const face = tile.querySelector('.tile-face');
      if (face.dataset.k !== faceKey) {face.dataset.k = faceKey; face.innerHTML = avatar(person, 'xl', {presence: false});}
      const video = tile.querySelector('video');
      if (video.srcObject !== (t.stream || null)) video.srcObject = t.stream || null;
      video.classList.toggle('mirror', !!t.self && t.kind === 'camera' && S.prefs.mirror !== false);
      if (t.stream && video.paused) video.play().catch(() => {});
      tile.querySelector('.tile-name').textContent = t.ringing ? person.name + ' · Ringing…' : person.name + (t.kind === 'screen' ? '’s screen' : t.self ? ' (you)' : '');
      tile.querySelector('.tile-icons').innerHTML = t.kind === 'camera' && !t.ringing ? (t.deaf ? icon('deafen', 14) : !t.mic ? icon('micOff', 14) : '') : t.kind === 'screen' ? icon('share', 14) : '';
      tile.querySelector('[data-t="pin"]').innerHTML = icon(t.key === pinned ? 'unpin' : 'pin', 16);
    }
    // Remote audio (mic + screen audio), honoring deafen, per-user volume and output device.
    for (const p of engine.remote.values()) for (const kind of ['mic', 'screenAudio']) {
      const id = p.uid + '-' + kind;
      let a = audios.querySelector(`[data-a="${CSS.escape(id)}"]`);
      if (!a) {a = document.createElement('audio'); a.dataset.a = id; a.autoplay = true; audios.append(a);}
      if (a.srcObject !== (p.streams[kind] || null)) a.srcObject = p.streams[kind] || null;
      a.muted = engine.deafened;
      a.volume = Math.min(1, ((S.prefs.volume ?? 100) / 100) * ((S.prefs.userVolumes?.[p.uid] ?? 100) / 100));
      if (a.setSinkId && S.prefs.output && a.sinkId !== S.prefs.output) a.setSinkId(S.prefs.output).catch(() => {});
      if (a.srcObject && a.paused) a.play().catch(() => {});
    }
    for (const a of [...audios.children]) if (![...engine.remote.keys()].some(uid => a.dataset.a.startsWith(uid + '-'))) a.remove();
    fitTiles();
    paintControls(outgoing);
    paintFloat(tiles, c);
    watch?.sync();
    ctx.onChange?.();
  }
  function paintClock() {
    const info = call();
    if (!info) return;
    const peers = engine.remote.size;
    const status = engine.status === 'Connected' ? (info.status === 'ringing' && info.caller === S.user.uid && !peers ? 'Ringing…' : fmt((Date.now() - (engine.started || Date.now())) / 1000)) : engine.status || 'Connecting';
    stage.querySelector('.call-meta').textContent = `${status} · ${peers + 1} ${peers ? 'people' : 'person'}`;
    const ft = float.querySelector('.float-return span'); if (ft) ft.textContent = title(conversation(info.conversation)) + ' · ' + status;
    ctx.onClock?.(status);
  }
  function ctl(act, ic, label, {on = false, off = false, chevron = '', cls = ''} = {}) {
    return `<div class="ctl ${on ? 'on' : ''} ${off ? 'off' : ''} ${cls}"><button type="button" class="ctl-main" data-act="${act}" aria-label="${e(label)}" data-tip="${e(label)}" aria-pressed="${on || off}">${icon(ic, 22)}</button>${chevron ? `<button type="button" class="ctl-more" data-act="${chevron}" aria-label="${e(label)} options">${icon('down', 14)}</button>` : ''}</div>`;
  }
  let lastControls = '';
  function paintControls() {
    const sharing = !!engine.screen;
    const html = ctl('mute', engine.muted ? 'micOff' : 'mic', engine.muted ? 'Unmute (Ctrl+Shift+M)' : 'Mute (Ctrl+Shift+M)', {off: engine.muted, chevron: 'mic-menu'}) +
      ctl('camera', engine.camera ? 'video' : 'videoOff', engine.camera ? 'Turn off camera' : 'Turn on camera', {off: !engine.camera, chevron: 'cam-menu'}) +
      ctl('moments','camera','Camera & captures') +
      ctl('share', sharing ? 'share' : 'share', sharing ? 'Sharing — options' : 'Share screen', {on: sharing}) +
      ctl('watch', 'film', 'Watch together', {on: !!watch?.active(),cls:'watch-ctl'}) +
      ctl('deafen', engine.deafened ? 'deafen' : 'headphones', engine.deafened ? 'Undeafen' : 'Deafen', {off: engine.deafened, cls: 'hide-sm'}) +
      ctl('more', 'more', 'More options') +
      `<button type="button" class="ctl-leave" data-act="leave" aria-label="Leave call" data-tip="Leave call">${icon('hangup', 22)}</button>`;
    if (html !== lastControls) {controls.innerHTML = html; lastControls = html;}
    const banner = stage.querySelector('.share-banner');
    banner.hidden = !sharing;
    if (sharing) {
      const o = engine.shareOptions || {}, track = engine.screen.getVideoTracks()[0], st = track?.getSettings?.() || {};
      const text = `${icon('share', 16)}<span>You’re sharing${st.displaySurface === 'browser' ? ' a tab' : st.displaySurface === 'window' ? ' a window' : ' your screen'} · ${st.height ? st.height + 'p' : o.quality} · ${Math.round(st.frameRate || o.fps || 30)} fps</span><button class="btn small ghost" data-act="share-settings">Settings</button><button class="btn small danger" data-act="stop-share">Stop</button>`;
      if (banner.dataset.k !== text) {banner.dataset.k = text; banner.innerHTML = text;}
    }
  }
  function paintFloat(tiles, c) {
    if (float.hidden) return;
    const box = float.querySelector('.float-video');
    const pick = tiles.find(t => t.kind === 'screen' && t.stream) || tiles.find(t => !t.self && t.cam && t.stream) || tiles.find(t => !t.self) || tiles[0];
    const key = pick?.key + ':' + !!(pick?.stream && (pick.cam || pick.kind === 'screen'));
    if (box.dataset.k !== key) {
      box.dataset.k = key;
      if (pick?.stream && (pick.cam || pick.kind === 'screen')) {box.innerHTML = '<video autoplay playsinline muted></video>'; const v = box.querySelector('video'); v.srcObject = pick.stream; v.play().catch(() => {});}
      else box.innerHTML = `<div class="float-face">${avatar(user(pick?.uid || other(c)?.uid), 'lg', {presence: false})}</div>`;
    }
    float.querySelector('[data-act="mute"]').innerHTML = icon(engine.muted ? 'micOff' : 'mic', 16);
    float.querySelector('[data-act="mute"]').classList.toggle('off', engine.muted);
  }
  function tileMenu(tile, anchor, x, y) {
    const t = tile._t;
    if (!t) return;
    menu(anchor || tile, [
      {label: pinned === t.key ? 'Remove spotlight' : 'Spotlight', icon: pinned === t.key ? 'unpin' : 'pin', run: () => {pinned = pinned === t.key ? null : t.key; update();}},
      {label: 'Fullscreen', icon: 'fullscreen', run: () => toggleFullscreen(tile)},
      {label: 'Picture in picture', icon: 'pip', disabled: !t.stream || !document.pictureInPictureEnabled, run: () => tile.querySelector('video').requestPictureInPicture().catch(() => {})},
      ...(t.self ? [] : ['sep', {html: `<div class="menu-slider"><span>${icon('volume', 18)} Volume</span><input type="range" min="0" max="200" value="${S.prefs.userVolumes?.[t.uid] ?? 100}" data-vol="${e(t.uid)}"><output>${S.prefs.userVolumes?.[t.uid] ?? 100}%</output></div>`}, {label: 'View profile', icon: 'profile', run: () => ctx.profile(t.uid)}])
    ], x !== undefined ? {x, y} : {align: 'end'});
    const slider = document.querySelector('.menu [data-vol]');
    if (slider) slider.oninput = () => {S.prefs.userVolumes = {...(S.prefs.userVolumes || {}), [t.uid]: +slider.value}; slider.nextElementSibling.textContent = slider.value + '%'; savePrefs(); update();};
  }

  // Size grid tiles so they fill the stage evenly and stay centered (16:9, best column count).
  function fitTiles() {
    if (stage.classList.contains('has-spot')) return tilesBox.style.removeProperty('--tw');
    const n = tilesBox.children.length, W = tilesBox.clientWidth, H = tilesBox.clientHeight, gap = 10;
    if (!n || !W || !H) return;
    // Pick the column count that gives the biggest 16:9 tiles, then stretch rows to use the full height.
    let best = 0, bestCols = 1;
    for (let cols = 1; cols <= n; cols++) {const rows = Math.ceil(n / cols), size = Math.min((W - gap * (cols - 1)) / cols, (H - gap * (rows - 1)) / rows * 16 / 9); if (size > best) {best = size; bestCols = cols;}}
    const rows = Math.ceil(n / bestCols), w = (W - gap * (bestCols - 1)) / bestCols, h = Math.min((H - gap * (rows - 1)) / rows, w * 1.1);
    tilesBox.style.setProperty('--tw', Math.floor(w) + 'px');
    tilesBox.style.setProperty('--th', Math.floor(h) + 'px');
  }
  new ResizeObserver(fitTiles).observe(tilesBox);
  engine.addEventListener('change', update);
  engine.addEventListener('speaking', update);
  engine.addEventListener('error', ev => toast(ev.detail, {tone: 'error'}));
  document.addEventListener('fullscreenchange', update);
  addEventListener('keydown', ev => {
    if (!call()) return;
    if (ev.ctrlKey && ev.shiftKey && ev.key.toLowerCase() === 'm') {ev.preventDefault(); toggleMute();}
    if (ev.ctrlKey && ev.shiftKey && ev.key.toLowerCase() === 'd') {ev.preventDefault(); toggleDeafen();}
    if (ev.key === 'Escape' && expanded && !document.fullscreenElement && !document.querySelector('dialog[open],.lightbox')) toggleExpand(false);
  });

  return {stage, float, ring, update, start, join, leave, toggleMute, toggleDeafen, toggleCamera, shareDialog, syncIncoming, hideIncoming, goToCall, deviceMenu, toggleExpand, stageTileHost: () => spot.children.length ? spot : tilesBox, pin: key => {pinned = key; update();}};
}

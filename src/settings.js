import {icon} from './ui/icons.js';
import {editAvatar} from './studio/profile.js';
import {modal, toast, confirmDialog} from './ui/kit.js';
import {escape as e, avatar, mediaError} from './util.js';

const THEMES = [['system','system','System'],['light','sun','Light'],['dark','moon','Graphite'],['night','sparkles','Midnight'],['ocean','drops','Lagoon'],['ember','glow','Ember'],['violet','wand','Iris'],['black','contrast','OLED'],['spruce','palette','Spruce']];
const SECTIONS = [['profile', 'profile', 'My profile'], ['appearance', 'palette', 'Appearance'], ['voice', 'mic', 'Voice & video'], ['notifications', 'bell', 'Notifications'], ['privacy', 'shield', 'Privacy'], ['app', 'phoneDevice', 'Install app'], ['keys', 'keyboard', 'Shortcuts']];
export const ACCENTS = [['#6972fb', 'Indigo'], ['#0a84ff', 'Blue'], ['#14b8a6', 'Teal'], ['#22c55e', 'Green'], ['#f59e0b', 'Amber'], ['#f43f5e', 'Rose'], ['#a855f7', 'Violet'], ['#64748b', 'Slate']];

function toggle(name, label, hint, on) {
  return `<label class="switch-row"><span><strong>${e(label)}</strong>${hint ? `<small>${e(hint)}</small>` : ''}</span><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><i></i></label>`;
}

export function openSettings(ctx, page = 'profile') {
  const {S, api, savePrefs, refresh, logout, pwa, engine} = ctx;
  let stopPreview = () => {};
  const d = modal('Settings', `<div class="settings"><nav class="settings-nav">${SECTIONS.map(([id, ic, l]) => `<button data-page="${id}">${icon(ic, 18)}<span>${l}</span></button>`).join('')}<hr><button data-logout class="danger">${icon('logout', 18)}<span>Log out</span></button></nav><div class="settings-page"></div></div>`, {size: 'xl', className: 'settings-modal', onclose: () => stopPreview()});
  const pageEl = d.querySelector('.settings-page');
  d.querySelector('[data-logout]').onclick = async () => {if (await confirmDialog('Log out?', 'You can sign back in anytime.', {confirm: 'Log out', danger: true})) {d.close(); logout();}};
  d.querySelectorAll('[data-page]').forEach(b => b.onclick = () => show(b.dataset.page));

  async function show(id) {
    stopPreview(); stopPreview = () => {};
    d.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === id));
    d.classList.add('page-open');
    const back = `<button class="settings-back icon-btn" aria-label="Back">${icon('back', 20)}</button>`;
    const h = (t, sub) => `<header class="settings-head">${back}<div><h3>${e(t)}</h3>${sub ? `<p class="muted">${e(sub)}</p>` : ''}</div></header>`;
    if (id === 'profile') {
      pageEl.innerHTML = h('My profile', 'How you appear to friends') + `<div class="profile-edit"><div class="profile-preview"><div class="banner"></div><label class="avatar-upload" title="Change photo" role="button" tabindex="0" aria-label="Change profile photo">${avatar(S.user, 'xl', {presence: false})}<span class="avatar-edit">${icon('edit', 16)}</span><input type="file" accept="image/*" hidden></label><div class="pp-names"><strong data-pv-name></strong><span data-pv-handle></span><small data-pv-pronouns></small><p data-pv-bio></p></div><button type="button" class="btn ghost small" data-change-photo>${icon('camera',16)} Change photo</button></div>
        <form class="form" data-profile><label class="field"><span>Display name</span><input name="name" maxlength="48" required value="${e(S.user.name)}"></label><label class="field"><span>Username</span><div class="input-prefix"><b>@</b><input name="handle" maxlength="20" pattern="[a-z0-9_]{3,20}" required value="${e(S.user.handle)}" autocapitalize="none" spellcheck="false"></div></label><label class="field"><span>Pronouns</span><input name="pronouns" maxlength="40" placeholder="Optional"></label><label class="field"><span>About me</span><textarea name="bio" maxlength="190" rows="3" placeholder="Say something about yourself"></textarea></label><label class="field"><span>Banner color</span><input name="banner" type="color" value="#5b6cff"></label><div class="pf-banners">${ACCENTS.map(([c,n])=>`<button type="button" class="paper-chip" data-banner="${c}" aria-label="${n} banner" style="--ink:${c}"></button>`).join('')}</div><div class="form-actions"><button type="button" class="btn ghost" data-remove-avatar>Remove photo</button><button class="btn primary">Save changes</button></div><p class="form-error" role="alert"></p></form></div>`;
      const form = pageEl.querySelector('[data-profile]');
      let avatarValue = S.user.avatar || '';
      const paint = () => {pageEl.querySelector('[data-pv-name]').textContent = form.name.value || 'Your name'; pageEl.querySelector('[data-pv-handle]').textContent = '@' + form.handle.value; pageEl.querySelector('.banner').style.setProperty('--profile-color',form.banner.value);pageEl.querySelector('[data-pv-pronouns]').textContent=form.pronouns.value;pageEl.querySelector('[data-pv-bio]').textContent=form.bio.value; pageEl.querySelector('.avatar-upload .avatar').outerHTML = avatar({...S.user, name: form.name.value, avatar: avatarValue}, 'xl', {presence: false});};
      const changed=new Set(),changeFile=pageEl.querySelector('.avatar-upload input');
      const stale=()=>!d.open||!form.isConnected;
      const err=form.querySelector('.form-error');
      const ready=api('/profiles/'+encodeURIComponent(S.user.uid)).then(({profile})=>{
        if(stale())return false;
        if(!changed.has('pronouns'))form.pronouns.value=profile.pronouns||'';
        if(!changed.has('bio'))form.bio.value=profile.bio||'';
        if(!changed.has('banner')&&/^#[0-9a-f]{6}$/i.test(profile.banner||''))form.banner.value=profile.banner;
        paint();return true;
      }).catch(()=>false);
      form.oninput=ev=>{changed.add(ev.target.name);paint();};paint();
      pageEl.querySelectorAll('[data-banner]').forEach(b=>b.onclick=()=>{form.banner.value=b.dataset.banner;changed.add('banner');paint();});
      pageEl.querySelector('[data-change-photo]').onclick=()=>changeFile.click();
      pageEl.querySelector('.avatar-upload').onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();changeFile.click();}};
      changeFile.onchange=async()=>{
        const file=changeFile.files[0];if(!file)return;changeFile.value='';err.textContent='';
        try{await editAvatar(file,value=>{if(!stale()){avatarValue=value;paint();}},()=>!stale());}
        catch(problem){if(!stale())err.textContent=problem.message;}
      };
      pageEl.querySelector('[data-remove-avatar]').onclick = () => {avatarValue = ''; paint();};
      form.onsubmit = async ev => {
        ev.preventDefault();
        const btn = form.querySelector('.primary'), err = form.querySelector('.form-error');
        btn.disabled = true; err.textContent = '';
        try {
          const complete=await ready;if(stale())return;
          if(!complete&&[...changed].some(k=>['pronouns','banner','bio'].includes(k)))throw Error('Profile data did not load. Reopen Settings to retry.');
          const r = await api('/me', {method: 'PUT', body: {name: form.name.value.trim(), handle: form.handle.value.trim().toLowerCase(), avatar: avatarValue, status: S.user.status}});
          S.user = r.user;
          if(complete)await api('/profiles/' + encodeURIComponent(S.user.uid), {method: 'PUT', body: {bio: form.bio.value, pronouns: form.pronouns.value, banner: form.banner.value}});
          toast('Profile saved', {tone: 'success'});
          refresh().catch(()=>{});
        } catch (error) {err.textContent = error.message;}
        btn.disabled = false;
      };
    }
    if (id === 'appearance') {
      const p = S.prefs;
      pageEl.innerHTML = h('Appearance', 'Make Vela yours') + `<div class="form"><div class="field"><span>Theme</span><div class="theme-cards">${THEMES.map(([v, ic, l]) => `<button class="theme-card t-${v}" data-theme="${v}" aria-pressed="${p.theme === v}"><span class="tc-preview"><i></i><i></i><i></i></span><span>${icon(ic, 16)} ${l}</span></button>`).join('')}</div></div>
        <div class="field"><span>Accent color</span><div class="swatches">${ACCENTS.map(([c, n]) => `<button class="swatch" style="--c:${c}" data-accent="${c}" aria-label="${n}" aria-pressed="${p.accent === c}"></button>`).join('')}<label class="swatch paper-chip custom" title="Custom accent"><input type="color" aria-label="Custom accent" value="${e(p.accent)}"></label></div></div>
        <label class="field"><span>Message text size · <output>${p.textSize}px</output></span><input type="range" name="textSize" min="13" max="20" value="${p.textSize}"></label>
        ${toggle('compact', 'Compact messages', 'Fit more messages on screen', p.compact)}${toggle('reduced', 'Reduce motion', 'Minimize animations', p.reduced)}${toggle('bubbles', 'Show my messages on the right', 'Classic chat-bubble alignment', p.bubbles !== false)}</div>`;
      pageEl.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => {p.theme = b.dataset.theme; savePrefs(); show('appearance');});
      pageEl.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => {p.accent = b.dataset.accent; savePrefs(); show('appearance');});
      pageEl.querySelector('[aria-label="Custom accent"]').oninput=ev=>{p.accent=ev.target.value;pageEl.querySelectorAll('[data-accent]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.accent===p.accent));savePrefs();};
      pageEl.querySelector('[name=textSize]').oninput = ev => {p.textSize = +ev.target.value; ev.target.previousElementSibling.querySelector('output').textContent = p.textSize + 'px'; savePrefs();};
      for (const k of ['compact', 'reduced', 'bubbles']) pageEl.querySelector(`[name=${k}]`).onchange = ev => {p[k] = ev.target.checked; savePrefs();};
    }
    if (id === 'voice') {
      const p = S.prefs;
      const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => []) || [];
      const opts = (kind, cur) => `<option value="">Default</option>` + devices.filter(x => x.kind === kind && x.deviceId !== 'default').map((x, i) => `<option value="${e(x.deviceId)}" ${x.deviceId === cur ? 'selected' : ''}>${e(x.label || kind + ' ' + (i + 1))}</option>`).join('');
      pageEl.innerHTML = h('Voice & video', 'Devices and call quality') + `<div class="form"><label class="field"><span>Microphone</span><select name="input">${opts('audioinput', p.input)}</select></label><div class="meter-wrap"><button class="btn ghost small" data-test>${icon('mic', 16)} Test microphone</button><div class="meter"><i></i></div></div>
        <label class="field"><span>Speaker</span><select name="output">${opts('audiooutput', p.output)}</select></label>
        <label class="field"><span>Output volume · <output>${p.volume}%</output></span><input type="range" name="volume" min="0" max="200" value="${p.volume}"></label>
        <label class="field"><span>Camera</span><select name="camera">${opts('videoinput', p.camera)}</select></label><div class="cam-preview"><video autoplay playsinline muted></video><button class="btn ghost small" data-cam>${icon('video', 16)} Preview camera</button></div>
        ${toggle('mirror', 'Mirror my video', 'Only affects how you see yourself', p.mirror !== false)}
        <h4 class="form-sub">Audio processing</h4>${toggle('noise', 'Noise suppression', 'Filter background noise', p.noise !== false)}${toggle('echo', 'Echo cancellation', 'Prevent echo from speakers', p.echo !== false)}${toggle('gain', 'Automatic gain', 'Keep your volume consistent', p.gain !== false)}${toggle('joinMuted', 'Join calls muted', '', !!p.joinMuted)}</div>`;
      const apply = async () => {savePrefs(); if (engine.info) await engine.switchInput().catch(() => {});};
      pageEl.querySelector('[name=input]').onchange = ev => {p.input = ev.target.value; apply();};
      pageEl.querySelector('[name=output]').onchange = ev => {p.output = ev.target.value; savePrefs();};
      pageEl.querySelector('[name=camera]').onchange = ev => {p.camera = ev.target.value; savePrefs();};
      pageEl.querySelector('[name=volume]').oninput = ev => {p.volume = +ev.target.value; ev.target.previousElementSibling.querySelector('output').textContent = p.volume + '%'; savePrefs();};
      for (const k of ['noise', 'echo', 'gain']) pageEl.querySelector(`[name=${k}]`).onchange = ev => {p[k] = ev.target.checked; apply();};
      for (const k of ['mirror', 'joinMuted']) pageEl.querySelector(`[name=${k}]`).onchange = ev => {p[k] = ev.target.checked; savePrefs();};
      let streams = [];
      stopPreview = () => {streams.forEach(s => s.getTracks().forEach(t => t.stop())); streams = []; cancelAnimationFrame(raf);};
      let raf;
      pageEl.querySelector('[data-test]').onclick = async ev => {
        try {
          const s = await navigator.mediaDevices.getUserMedia({audio: {deviceId: p.input ? {exact: p.input} : undefined, noiseSuppression: p.noise !== false, echoCancellation: p.echo !== false}});
          streams.push(s);
          const ac = new AudioContext(), an = ac.createAnalyser(); ac.createMediaStreamSource(s).connect(an); an.fftSize = 512;
          const buf = new Uint8Array(an.fftSize), bar = pageEl.querySelector('.meter i');
          const loop = () => {an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128)); bar.style.width = Math.min(100, peak / 64 * 100) + '%'; raf = requestAnimationFrame(loop);};
          loop(); ev.target.disabled = true;
        } catch (error) {toast(mediaError(error), {tone: 'error'});}
      };
      pageEl.querySelector('[data-cam]').onclick = async ev => {
        try {const s = await navigator.mediaDevices.getUserMedia({video: p.camera ? {deviceId: {exact: p.camera}} : true}); streams.push(s); const v = pageEl.querySelector('.cam-preview video'); v.srcObject = s; v.classList.toggle('mirror', p.mirror !== false); ev.target.hidden = true;} catch (error) {toast(mediaError(error), {tone: 'error'});}
      };
    }
    if (id === 'notifications') {
      const p = S.prefs, perm = 'Notification' in window ? Notification.permission : 'unsupported';
      pageEl.innerHTML = h('Notifications', 'Choose what gets your attention') + `<div class="form">${perm !== 'granted' ? `<div class="notice">${icon('bell', 18)}<span>${perm === 'unsupported' ? 'This browser doesn’t support notifications.' : perm === 'denied' ? 'Notifications are blocked in your browser settings.' : 'Allow notifications to hear about new messages and calls.'}</span>${perm === 'default' ? '<button class="btn primary small" data-allow>Allow</button>' : ''}</div>` : ''}
        ${toggle('notify', 'Desktop notifications', 'For new messages when Vela isn’t focused', p.notify !== false)}${toggle('sounds', 'Sounds', 'Message, call and join sounds', p.sounds !== false)}${toggle('previews', 'Show message previews', 'Include text in notifications', p.previews !== false)}</div>`;
      pageEl.querySelector('[data-allow]')?.addEventListener('click', async () => {await Notification.requestPermission(); show('notifications');});
      for (const k of ['notify', 'sounds', 'previews']) pageEl.querySelector(`[name=${k}]`).onchange = ev => {p[k] = ev.target.checked; savePrefs();};
    }
    if (id === 'privacy') {
      pageEl.innerHTML = h('Privacy', 'Control what others see') + `<div class="form">${toggle('receipts', 'Send read receipts', 'Let people know when you’ve read their messages', ctx.options().receipts !== false)}<div class="field"><span>Blocked accounts</span><div class="blocked-list">${(S.blocks || []).map(b => `<div class="row">${avatar(ctx.user(b.target), 'sm', {presence: false})}<span>${e(ctx.user(b.target).name)}</span><button class="btn small ghost" data-unblock="${e(b.target)}">Unblock</button></div>`).join('') || '<p class="muted">You haven’t blocked anyone.</p>'}</div></div></div>`;
      pageEl.querySelector('[name=receipts]').onchange = async ev => {try {await api('/preferences', {method: 'PUT', body: {receipts: ev.target.checked}}); ctx.options().receipts = ev.target.checked;} catch (err) {toast(err.message);}};
      pageEl.querySelectorAll('[data-unblock]').forEach(b => b.onclick = async () => {await api('/blocks', {method: 'POST', body: {target: b.dataset.unblock, blocked: false}}); await refresh(); show('privacy');});
    }
    if (id === 'app') {
      const installed = matchMedia('(display-mode: standalone)').matches;
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      pageEl.innerHTML = h('Install app', 'Use Vela like a native app') + `<div class="install-card"><img src="./icons/icon-192.png" alt=""><div><strong>Vela for ${ios ? 'iPhone & iPad' : /android/i.test(navigator.userAgent) ? 'Android' : 'desktop'}</strong><p class="muted">Its own window, a dock/home-screen icon, notifications and faster startup.</p></div>${installed ? `<span class="pill">${icon('check', 14)} Installed</span>` : pwa.canInstall() ? '<button class="btn primary" data-install>Install</button>' : ''}</div>${!installed && !pwa.canInstall() ? `<ol class="steps">${ios ? '<li>Tap the <b>Share</b> button in Safari.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open Vela from your home screen.</li>' : '<li>Open your browser menu.</li><li>Choose <b>Install Vela</b> or <b>Add to Home screen</b>.</li>'}</ol>` : ''}`;
      pageEl.querySelector('[data-install]')?.addEventListener('click', async () => {await pwa.install(); show('app');});
    }
    if (id === 'keys') {
      const rows = [['Ctrl K', 'Search everything'], ['Ctrl Shift M', 'Mute / unmute in a call'], ['Ctrl Shift D', 'Deafen / undeafen'], ['Alt ↑ / Alt ↓', 'Previous / next conversation'], ['↑ in empty composer', 'Edit your last message'], ['Esc', 'Cancel reply or edit · close panels'], ['Shift Enter', 'New line'], ['F (in image viewer)', 'Fullscreen'], ['Double-click a video tile', 'Fullscreen that person']];
      pageEl.innerHTML = h('Keyboard shortcuts') + `<div class="keys">${rows.map(([k, l]) => `<div class="key-row"><span>${e(l)}</span><span>${k.split(' ').map(x => `<kbd>${e(x)}</kbd>`).join('')}</span></div>`).join('')}</div>`;
    }
    pageEl.querySelector('.settings-back')?.addEventListener('click', () => d.classList.remove('page-open'));
  }
  show(page);
  if (matchMedia('(max-width: 720px)').matches && page === 'profile') d.classList.remove('page-open');
  return d;
}

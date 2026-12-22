import {icon} from './ui/icons.js';
import {editAvatar} from './studio/profile.js';
import {modal, toast, confirmDialog} from './ui/kit.js';
import {escape as e, avatar, mediaError, renderEmoji} from './util.js';
import {requestMedia, requestMic} from './camera-devices.mjs';
import {makeTones} from './games/tones.js';
import {PRESENCE} from './status.js';

const THEMES = [['system', 'System'], ['light', 'Light'], ['dark', 'Graphite'], ['night', 'Midnight'], ['ocean', 'Lagoon'], ['ember', 'Ember'], ['violet', 'Iris'], ['black', 'OLED'], ['spruce', 'Spruce']];
export const ACCENTS = [['#6972fb', 'Indigo'], ['#0a84ff', 'Blue'], ['#14b8a6', 'Teal'], ['#22c55e', 'Green'], ['#f59e0b', 'Amber'], ['#f43f5e', 'Rose'], ['#a855f7', 'Violet'], ['#64748b', 'Slate']];
const GROUPS = [
  ['You', [['profile', 'profile', 'My profile'], ['status', 'emoji', 'Status'], ['privacy', 'shield', 'Privacy']]],
  ['App', [['appearance', 'palette', 'Appearance'], ['chat', 'chat', 'Chat'], ['notifications', 'bell', 'Notifications'], ['app', 'phoneDevice', 'Install & updates'], ['keys', 'keyboard', 'Shortcuts']]],
  ['Calls', [['calls', 'video', 'Calls'], ['voice', 'mic', 'Voice & camera'], ['capture', 'camera', 'Screenshots & pop out']]]
];
const NAMES = Object.fromEntries(GROUPS.flatMap(g => g[1]).map(([id, , l]) => [id, l]));

// Simple settings are described here once; the page and the search both use it.
// {k: pref, page, section, t: title, s: hint, kind: switch|choice|range}
const PREFS = [
  {k: 'uiScale', page: 'appearance', section: 'Size', t: 'Interface size', s: 'How big everything is. 100% is large.', kind: 'range', min: 75, max: 120, step: 1, unit: '%', def: 92, desktop: true, lazy: true},
  {k: 'textSize', page: 'appearance', section: 'Size', t: 'Message text size', kind: 'range', min: 12, max: 22, step: 1, unit: 'px', def: 15},
  {k: 'compact', page: 'appearance', section: 'Size', t: 'Compact messages', s: 'Fit more messages on screen'},
  {k: 'reduced', page: 'appearance', section: 'Motion', t: 'Reduce motion', s: 'Keep animations to a minimum'},
  {k: 'bubbles', page: 'chat', section: 'Messages', t: 'Layout', kind: 'choice', def: true, options: [[true, 'Bubbles', 'chat'], [false, 'Left aligned', 'rows']]},
  {k: 'quickReactions', page: 'chat', section: 'Messages', t: 'Quick reactions', s: 'Show 👍 ❤️ 😂 when you hover over a message', def: true},
  {k: 'enterSends', page: 'chat', section: 'Typing', t: 'Enter sends the message', s: 'When off, Ctrl Enter sends and Enter starts a new line', def: true},
  {k: 'notify', page: 'notifications', section: 'Alerts', t: 'Notifications', s: 'For messages and calls while Vela isn’t in front of you', def: true},
  {k: 'previews', page: 'notifications', section: 'Alerts', t: 'Show message text', s: 'Include what was said in the notification', def: true},
  {k: 'sounds', page: 'notifications', section: 'Sounds', t: 'Sounds', s: 'Messages, ringing and call sounds', def: true},
  {k: 'gameSounds', page: 'notifications', section: 'Sounds', t: 'Game sounds', def: true},
  {k: 'callView', page: 'calls', section: 'Layout', t: 'Cameras', s: 'You can also click anyone to make them bigger', kind: 'choice', def: 'auto', options: [['auto', 'Automatic', 'sparkles'], ['equal', 'Same size', 'grid'], ['big', 'Them big, me small', 'pip']]},
  {k: 'callChat', page: 'calls', section: 'Layout', t: 'Chat during a call', s: 'Drag the line between them to resize', kind: 'choice', def: 'auto', desktop: true, options: [['auto', 'Automatic', 'sparkles'], ['side', 'Beside', 'columns'], ['below', 'Under', 'rows'], ['off', 'Hidden', 'box']]},
  {k: 'videoFit', page: 'calls', section: 'Layout', t: 'Fitting their camera', s: 'On phones, where cameras rarely match the screen', kind: 'choice', def: 'smart', options: [['smart', 'Smart'], ['fit', 'Show everything'], ['fill', 'Fill the screen']]},
  {k: 'hideSelf', page: 'calls', section: 'Your camera', t: 'Hide my own camera from me', s: 'Everyone else still sees you'},
  {k: 'mirror', page: 'calls', section: 'Your camera', t: 'Mirror my camera', s: 'Only changes how you see yourself', def: true},
  {k: 'joinMuted', page: 'calls', section: 'Joining', t: 'Join calls muted'},
  {k: 'sleepDim', page: 'calls', section: 'Sleep mode', t: 'Screen brightness while sleeping', kind: 'range', min: 5, max: 100, step: 5, unit: '%', def: 35},
  {k: 'noise', page: 'voice', section: 'Sound cleanup', t: 'Noise suppression', s: 'Filters fans, typing and background noise', def: true, input: true},
  {k: 'echo', page: 'voice', section: 'Sound cleanup', t: 'Echo cancellation', s: 'Turn off only with headphones', def: true, input: true},
  {k: 'gain', page: 'voice', section: 'Sound cleanup', t: 'Automatic volume', s: 'Keeps your voice at an even level', def: true, input: true},
  {k: 'captureScope', page: 'capture', section: 'Screenshots & recordings', t: 'What to include', s: 'Everyone in the call sees when you take one', kind: 'choice', def: 'all', options: [['all', 'Everyone', 'users'], ['them', 'Only them', 'user'], ['me', 'Only me', 'profile']]},
  {k: 'pipShow', page: 'capture', section: 'Pop-out window', t: 'Show in the window', kind: 'choice', def: 'them', options: [['them', 'Just them', 'user'], ['everyone', 'Both of us', 'users']]},
  {k: 'pipControls', page: 'capture', section: 'Pop-out window', t: 'Mute and leave buttons', s: 'Off shows only the camera'},
  {k: 'autoPip', page: 'capture', section: 'Pop-out window', t: 'Pop out when I switch tabs', s: 'Works in Chrome and Edge, when the browser allows it'}
];

export function openSettings(ctx, page) {
  const {S, api, savePrefs, refresh, logout, pwa, engine, status} = ctx, p = S.prefs, small = matchMedia('(max-width: 760px)').matches, desktop = matchMedia('(hover: hover) and (min-width: 761px)').matches;
  let cleanup = () => {}, turn = 0;
  const d = modal('Settings', `<div class="settings"><nav class="settings-nav"><div class="picker-search">${icon('search', 15)}<input type="search" placeholder="Search settings" aria-label="Search settings"></div><button class="settings-me" data-page="profile">${avatar({...S.user, last_seen: Date.now()}, 'md')}<span><strong>${e(S.user.name)}</strong><small>@${e(S.user.handle)}</small></span></button><div class="settings-list">${GROUPS.map(([g, items]) => `<h4>${g}</h4>${items.map(([id, ic, l]) => `<button data-page="${id}">${icon(ic, 18)}<span>${l}</span>${icon('next', 16)}</button>`).join('')}`).join('')}<h4></h4><button data-logout class="danger">${icon('logout', 18)}<span>Log out</span></button></div><div class="settings-found" hidden></div></nav><section class="settings-page" tabindex="-1"></section></div>`, {size: 'xl', className: 'settings-modal', onclose: () => {turn++; cleanup();}});
  const nav = d.querySelector('.settings-nav'), el = d.querySelector('.settings-page'), $ = q => el.querySelector(q), $$ = q => [...el.querySelectorAll(q)];
  nav.querySelector('[data-logout]').onclick = async () => {if (await confirmDialog('Log out?', 'You can sign back in anytime.', {confirm: 'Log out', danger: true})) {d.close(); logout();}};
  nav.addEventListener('click', ev => {const b = ev.target.closest('[data-page]'); if (b) show(b.dataset.page, b.dataset.hit);});
  const search = nav.querySelector('input');
  search.oninput = () => {
    const q = search.value.trim().toLowerCase(), found = nav.querySelector('.settings-found');
    nav.querySelector('.settings-list').hidden = nav.querySelector('.settings-me').hidden = !!q; found.hidden = !q; if (!q) return;
    const extra = [['appearance', 'Theme'], ['appearance', 'Accent colour'], ['profile', 'Display name'], ['profile', 'Profile photo'], ['profile', 'Banner'], ['status', 'Custom status'], ['status', 'Do not disturb'], ['voice', 'Microphone'], ['voice', 'Speaker'], ['voice', 'Camera'], ['voice', 'Output volume'], ['privacy', 'Read receipts'], ['privacy', 'Blocked accounts'], ['keys', 'Keyboard shortcuts'], ['app', 'Install Vela']].map(([page, t]) => ({page, t, s: ''}));
    const hits = [...PREFS.filter(x => !x.desktop || desktop), ...extra].filter(x => (x.t + ' ' + (x.s || '') + ' ' + NAMES[x.page]).toLowerCase().includes(q));
    found.innerHTML = hits.map(x => `<button data-page="${x.page}" ${x.k ? `data-hit="${x.k}"` : ''}><span><strong>${e(x.t)}</strong><small>${NAMES[x.page]}</small></span></button>`).join('') || '<p class="muted">Nothing found</p>';
  };

  // ---------- building blocks ----------
  const val = x => p[x.k] ?? x.def ?? false;
  const row = (x, control) => `<div class="set-row ${x.kind === 'choice' ? 'stack' : ''}" data-row="${x.k || ''}"><div><strong>${e(x.t)}</strong>${x.s ? `<small>${e(x.s)}</small>` : ''}</div>${control}</div>`;
  const toggle = (name, on, label) => `<label class="switch"><input type="checkbox" name="${name}" ${on ? 'checked' : ''} aria-label="${e(label)}"><i></i></label>`;
  function control(x) {
    const v = val(x);
    if (x.kind === 'choice') return row(x, `<div class="set-choice" role="radiogroup" aria-label="${e(x.t)}">${x.options.map(([o, l, ic], i) => `<button type="button" role="radio" data-pref="${x.k}" data-i="${i}" aria-checked="${o === v}">${ic ? icon(ic, 18) : ''}<span>${l}</span></button>`).join('')}</div>`);
    if (x.kind === 'range') return row(x, `<div class="set-range"><input type="range" name="${x.k}" min="${x.min}" max="${x.max}" step="${x.step}" value="${v}" aria-label="${e(x.t)}"><output>${v}${x.unit}</output></div>`);
    return row(x, toggle(x.k, v !== false, x.t));
  }
  const card = (title, inner) => `<div class="set-card">${title ? `<h4>${e(title)}</h4>` : ''}<div>${inner}</div></div>`;
  function cards(id) {const list = PREFS.filter(x => x.page === id && (!x.desktop || desktop)); return [...new Set(list.map(x => x.section))].map(s => card(s, list.filter(x => x.section === s).map(control).join(''))).join('');}
  function bindPrefs() {
    const saved = x => {savePrefs(); if (x.input && engine.info) engine.switchInput().catch(() => {});};
    for (const x of PREFS) {
      const input = $(`[name="${x.k}"]`);
      if (input && x.kind === 'range') {input.oninput = () => {input.nextElementSibling.textContent = input.value + x.unit; if (!x.lazy) {p[x.k] = +input.value; saved(x);}}; if (x.lazy) input.onchange = () => {p[x.k] = +input.value; saved(x);};}
      else if (input) input.onchange = () => {p[x.k] = input.checked; saved(x);};
    }
    $$('[data-pref]').forEach(b => b.onclick = () => {const x = PREFS.find(x => x.k === b.dataset.pref); p[x.k] = x.options[+b.dataset.i][0]; b.parentElement.querySelectorAll('button').forEach(o => o.setAttribute('aria-checked', o === b)); if (x.k === 'callView') p.swapSelf = false; saved(x);});
  }

  const pages = {
    profile: profilePage,
    status() {
      const now = status.text();
      return [card('Presence', PRESENCE.map(([v, l, , hint]) => `<button class="set-row pick" data-presence="${v}" aria-checked="${(S.user.status || 'online') === v}" role="radio"><i class="presence-dot ${v === 'invisible' ? 'offline' : v}"></i><div><strong>${l}</strong>${hint ? `<small>${hint}</small>` : ''}</div>${icon('check', 18)}</button>`).join(''))
        + card('Custom status', `<div class="set-row"><div><strong>${now ? e(now) : 'Nothing set'}</strong><small>Shown next to your name for friends</small></div><button class="btn ghost small" data-status>${now ? 'Change' : 'Set a status'}</button></div>`), () => {
        $$('[data-presence]').forEach(b => b.onclick = async () => {try {await status.set(b.dataset.presence); show('status');} catch (error) {toast(error.message, {tone: 'error'});}});
        $('[data-status]').onclick = () => {const m = status.edit(); m.addEventListener('close', () => d.isConnected && show('status'));};
      }];
    },
    appearance() {
      return [card('Theme', `<div class="theme-cards">${THEMES.map(([v, l]) => `<button class="theme-card t-${v}" data-theme="${v}" aria-pressed="${p.theme === v}"><span class="tc-preview"><i></i><i></i><i></i></span><span>${l}</span></button>`).join('')}</div>`)
        + card('Accent colour', `<div class="swatches">${ACCENTS.map(([c, n]) => `<button class="swatch" style="--c:${c}" data-accent="${c}" aria-label="${n}" data-tip="${n}" aria-pressed="${p.accent === c}"></button>`).join('')}<label class="swatch custom" data-tip="Any colour"><input type="color" aria-label="Any colour" value="${e(p.accent)}"></label></div>`) + cards('appearance'), () => {
        $$('[data-theme]').forEach(b => b.onclick = () => {p.theme = b.dataset.theme; savePrefs(); $$('[data-theme]').forEach(x => x.setAttribute('aria-pressed', x === b));});
        const accent = c => {p.accent = c; savePrefs(); $$('[data-accent]').forEach(x => x.setAttribute('aria-pressed', x.dataset.accent === c));};
        $$('[data-accent]').forEach(b => b.onclick = () => accent(b.dataset.accent)); $('.swatch.custom input').oninput = ev => accent(ev.target.value);
      }];
    },
    chat: () => [cards('chat')],
    notifications() {
      const perm = 'Notification' in window ? Notification.permission : 'unsupported';
      const text = {default: 'Allow notifications to hear about new messages and calls.', denied: 'Notifications are blocked for Vela in your browser settings.', unsupported: /iphone|ipad/i.test(navigator.userAgent) ? 'Add Vela to your Home Screen to turn on notifications.' : 'This browser doesn’t support notifications.'}[perm];
      return [(text ? `<div class="notice">${icon('bell', 18)}<span>${text}</span>${perm === 'default' ? '<button class="btn primary small" data-allow>Allow</button>' : ''}</div>` : '') + cards('notifications') + '<p class="hint">Vela needs to be open, even in the background, for notifications and calls to arrive.</p>', () => {
        $('[data-allow]')?.addEventListener('click', async () => {await Notification.requestPermission(); show('notifications');});
        $('[name=gameSounds]').addEventListener('change', ev => ev.target.checked && makeTones(() => p)('good'));
      }];
    },
    calls: () => [cards('calls')], capture: () => [cards('capture')], voice: voicePage,
    privacy() {
      return [card('Messages', row({t: 'Read receipts', s: 'Let people know when you’ve read their messages'}, toggle('receipts', ctx.options().receipts !== false, 'Read receipts')))
        + card('Blocked accounts', (S.blocks || []).map(b => `<div class="set-row">${avatar(ctx.user(b.target), 'sm', {presence: false})}<div><strong>${e(ctx.user(b.target).name)}</strong></div><button class="btn small ghost" data-unblock="${e(b.target)}">Unblock</button></div>`).join('') || '<p class="set-empty">You haven’t blocked anyone.</p>')
        + card('In calls', '<p class="set-empty">Anyone in a call can take screenshots or record it. Vela always shows everyone when that happens.</p>'), () => {
        $('[name=receipts]').onchange = async ev => {const on = ev.target.checked; try {await api('/preferences', {method: 'PUT', body: {receipts: on}}); ctx.options().receipts = on;} catch (error) {ev.target.checked = !on; toast(error.message, {tone: 'error'});}};
        $$('[data-unblock]').forEach(b => b.onclick = async () => {b.disabled = true; try {await api('/blocks', {method: 'POST', body: {target: b.dataset.unblock, blocked: false}}); await refresh(); show('privacy');} catch (error) {b.disabled = false; toast(error.message, {tone: 'error'});}});
      }];
    },
    app() {
      const installed = pwa.standalone(), ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
      const steps = ios ? ['Tap <b>Share</b> in Safari.', 'Choose <b>Add to Home Screen</b>.', 'Open Vela from your Home Screen.'] : ['Open your browser’s menu.', 'Choose <b>Install Vela</b> or <b>Add to Home screen</b>.'];
      return [`<div class="install-card"><img src="${new URL('icons/icon-192.png', document.baseURI)}" alt=""><div><strong>${installed ? 'Vela is installed' : 'Get the app'}</strong><p class="muted">${installed ? 'It opens in its own window and starts faster.' : 'Its own window and icon, full-screen calls and a faster start.'}</p></div>${!installed && pwa.canInstall() ? '<button class="btn primary" data-install>Install</button>' : ''}</div>${!installed && !pwa.canInstall() ? `<ol class="steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>` : ''}`
        + card('Updates', `<div class="set-row"><div><strong>${pwa.updateReady() ? 'A new version is ready' : 'Vela keeps itself up to date'}</strong><small>Updates never interrupt a call</small></div>${pwa.updateReady() ? `<button class="btn primary small" data-update ${engine.info ? 'disabled' : ''}>Update now</button>` : ''}</div>`), () => {
        $('[data-install]')?.addEventListener('click', async () => {await pwa.install(); show('app');}); $('[data-update]')?.addEventListener('click', () => pwa.update());
      }];
    },
    keys() {
      const list = (title, rows) => card(title, rows.map(([k, l]) => `<div class="set-row"><div><strong>${e(l)}</strong></div><span class="keys">${k.split(' ').map(x => `<kbd>${e(x)}</kbd>`).join('')}</span></div>`).join(''));
      return [list('Anywhere', [['Ctrl K', 'Search'], ['Alt ↑', 'Previous conversation'], ['Alt ↓', 'Next conversation'], ['Esc', 'Close or cancel']]) + list('Messages', [['Shift Enter', 'New line'], ['↑', 'Edit your last message']]) + list('Calls', [['Ctrl Shift M', 'Mute or unmute'], ['Ctrl Shift D', 'Deafen'], ['Ctrl Shift S', 'Take a screenshot']])];
    }
  };
  async function show(id, hit) {
    if (!pages[id]) id = 'profile';
    const mine = ++turn; cleanup(); cleanup = () => {};
    nav.querySelectorAll('.settings-list [data-page],.settings-me').forEach(b => b.classList.toggle('on', b.dataset.page === id));
    const [html, bind] = await pages[id](); if (mine !== turn || !d.isConnected) return;
    el.innerHTML = `<header class="settings-head"><button class="settings-back icon-btn" aria-label="Back to settings">${icon('back', 22)}</button><h3>${NAMES[id]}</h3></header><div class="settings-body">${html}</div>`;
    d.classList.add('page-open'); el.scrollTop = 0; bindPrefs(); bind?.(); renderEmoji(el);
    $('.settings-back').onclick = () => {turn++; cleanup(); cleanup = () => {}; d.classList.remove('page-open');};
    const target = hit && $(`[data-row="${hit}"]`); if (target) {target.classList.add('hit'); target.scrollIntoView({block: 'center'});}
  }

  // ---------- pages with their own behaviour ----------
  function profilePage() {
    const field = (label, inner) => `<label class="field"><span>${label}</span>${inner}</label>`;
    return [`<div class="profile-edit"><div class="profile-preview"><div class="banner"></div><button type="button" class="avatar-upload" aria-label="Change profile photo">${avatar(S.user, 'xl', {presence: false})}<span class="avatar-edit">${icon('camera', 15)}</span></button><input type="file" accept="image/*" hidden><div class="pp-names"><strong data-pv-name></strong><span data-pv-handle></span><small data-pv-pronouns></small><p data-pv-bio></p></div></div>
      <form class="form" data-profile>${field('Display name', `<input name="name" maxlength="48" value="${e(S.user.name)}">`)}${field('Username', `<div class="input-prefix"><b>@</b><input name="handle" maxlength="20" value="${e(S.user.handle)}" autocapitalize="none" spellcheck="false"></div>`)}${field('Pronouns', '<input name="pronouns" maxlength="40" placeholder="Optional">')}${field('About me', '<textarea name="bio" maxlength="190" rows="3" placeholder="Say something about yourself"></textarea>')}
      <div class="field"><span>Banner colour</span><div class="swatches">${ACCENTS.map(([c, n]) => `<button type="button" class="swatch" data-banner="${c}" aria-label="${n} banner" style="--c:${c}"></button>`).join('')}<label class="swatch custom"><input name="banner" type="color" value="#5b6cff" aria-label="Any colour"></label></div></div>
      <p class="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn ghost" data-remove-avatar>Remove photo</button><button class="btn primary">Save changes</button></div></form></div>`, () => {
      const form = $('[data-profile]'), err = $('.form-error'), file = $('.profile-preview input'), changed = new Set(), alive = () => d.open && form.isConnected;
      let photo = S.user.avatar || '';
      const paint = () => {
        $('[data-pv-name]').textContent = form.name.value || 'Your name'; $('[data-pv-handle]').textContent = '@' + form.handle.value; $('[data-pv-pronouns]').textContent = form.pronouns.value; $('[data-pv-bio]').textContent = form.bio.value;
        $('.banner').style.setProperty('--profile-color', form.banner.value); $('.avatar-upload .avatar').outerHTML = avatar({...S.user, name: form.name.value, avatar: photo}, 'xl', {presence: false});
        $$('[data-banner]').forEach(b => b.setAttribute('aria-pressed', b.dataset.banner === form.banner.value)); $('[data-remove-avatar]').disabled = !photo;
      };
      const ready = api('/profiles/' + encodeURIComponent(S.user.uid)).then(({profile}) => {
        if (!alive()) return false;
        for (const k of ['pronouns', 'bio']) if (!changed.has(k)) form[k].value = profile[k] || '';
        if (!changed.has('banner') && /^#[0-9a-f]{6}$/i.test(profile.banner || '')) form.banner.value = profile.banner;
        paint(); return true;
      }).catch(() => false);
      form.oninput = ev => {changed.add(ev.target.name); paint();}; paint();
      $$('[data-banner]').forEach(b => b.onclick = () => {form.banner.value = b.dataset.banner; changed.add('banner'); paint();});
      $('.avatar-upload').onclick = () => file.click();
      file.onchange = async () => {const f = file.files[0]; file.value = ''; if (!f) return; err.textContent = ''; try {await editAvatar(f, v => {if (alive()) {photo = v; paint();}}, alive);} catch (problem) {if (alive()) err.textContent = problem.message;}};
      $('[data-remove-avatar]').onclick = () => {photo = ''; paint();};
      form.onsubmit = async ev => {
        ev.preventDefault(); const go = form.querySelector('.primary'), name = form.name.value.trim(), handle = form.handle.value.trim().toLowerCase(); err.textContent = '';
        if (!name || !/^[a-z0-9_]{3,20}$/.test(handle)) return err.textContent = 'Use a display name and a username of 3–20 letters, numbers or underscores.';
        go.disabled = true;
        try {
          const loaded = await ready; if (!alive()) return;
          if (!loaded && ['pronouns', 'banner', 'bio'].some(k => changed.has(k))) throw Error('Your profile didn’t load. Close Settings and try again.');
          const r = await api('/me', {method: 'PUT', body: {name, handle, avatar: photo, status: S.user.status}});
          S.user = {...r.user, custom_status: S.user.custom_status};
          if (loaded) await api('/profiles/' + encodeURIComponent(S.user.uid), {method: 'PUT', body: {bio: form.bio.value, pronouns: form.pronouns.value, banner: form.banner.value}});
          toast('Profile saved', {tone: 'success'}); refresh().catch(() => {});
        } catch (error) {err.textContent = error.message;}
        go.disabled = false;
      };
    }];
  }
  async function voicePage() {
    const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => []) || [];
    const pick = (label, name, kind) => {const list = devices.filter(x => x.kind === kind && x.deviceId && x.deviceId !== 'default'); return `<label class="field"><span>${label}</span><select name="${name}"><option value="">Default</option>${list.map((x, i) => `<option value="${e(x.deviceId)}" ${x.deviceId === p[name] ? 'selected' : ''}>${e(x.label || label + ' ' + (i + 1))}</option>`).join('')}</select></label>`;};
    const outputs = 'setSinkId' in HTMLMediaElement.prototype;
    return [card('Microphone', `<div class="set-pad">${pick('Input device', 'input', 'audioinput')}<div class="meter-wrap"><button class="btn ghost small" data-test>${icon('mic', 16)}<span>Test</span></button><div class="meter"><i></i></div></div></div>`)
      + card('Speaker', `<div class="set-pad">${outputs ? pick('Output device', 'output', 'audiooutput') : ''}<div class="field"><span>Call volume</span><div class="set-range"><input type="range" name="volume" min="0" max="100" value="${Math.min(100, p.volume)}" aria-label="Call volume"><output>${Math.min(100, p.volume)}%</output></div></div></div>`)
      + card('Camera', `<div class="set-pad"><div class="cam-preview"><video autoplay playsinline muted></video><button class="btn ghost small" data-cam>${icon('video', 16)}<span>Preview</span></button></div>${pick('Camera', 'camera', 'videoinput')}</div>`) + cards('voice'), () => {
      const streams = new Set(), open = new Set(); let raf = 0, gone = false;
      const drop = s => {s.getTracks().forEach(t => t.stop()); streams.delete(s);};
      cleanup = () => {gone = true; cancelAnimationFrame(raf); for (const s of [...streams]) drop(s); for (const c of open) c.close().catch(() => {});};
      const fail = error => {if (!gone) toast(mediaError(error), {tone: 'error'});};
      const test = $('[data-test]'), cam = $('[data-cam]'), video = $('.cam-preview video');
      const micOff = () => {cancelAnimationFrame(raf); for (const s of [...streams]) if (s.getAudioTracks().length) drop(s); test.lastElementChild.textContent = 'Test'; $('.meter i').style.width = 0;};
      test.onclick = async () => {
        if (test.lastElementChild.textContent === 'Stop') return micOff();
        test.disabled = true;
        try {
          const s = await requestMic(navigator.mediaDevices, p); if (gone) return drop(s); streams.add(s);
          const ac = new AudioContext(), an = ac.createAnalyser(), buf = new Uint8Array(an.fftSize = 512), bar = $('.meter i'); open.add(ac); ac.createMediaStreamSource(s).connect(an);
          const loop = () => {an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128)); bar.style.width = Math.min(100, peak / 64 * 100) + '%'; raf = requestAnimationFrame(loop);}; loop();
          test.lastElementChild.textContent = 'Stop';
        } catch (error) {fail(error);} finally {test.disabled = false;}
      };
      const camOn = async () => {
        cam.disabled = true;
        try {const s = await requestMedia(navigator.mediaDevices, {video: p.camera ? {deviceId: {exact: p.camera}} : true}); if (gone) return drop(s); for (const x of [...streams]) if (x.getVideoTracks().length) drop(x); streams.add(s); video.srcObject = s; video.classList.toggle('mirror', p.mirror !== false); cam.hidden = true;}
        catch (error) {fail(error);} finally {cam.disabled = false;}
      };
      cam.onclick = camOn;
      $('[name=input]').onchange = ev => {p.input = ev.target.value; savePrefs(); micOff(); if (engine.info) engine.switchInput().catch(fail);};
      if (outputs) $('[name=output]').onchange = ev => {p.output = ev.target.value; savePrefs();};
      $('[name=camera]').onchange = ev => {p.camera = ev.target.value; savePrefs(); if (cam.hidden) camOn();};
      $('[name=volume]').oninput = ev => {p.volume = +ev.target.value; ev.target.nextElementSibling.textContent = p.volume + '%'; savePrefs();};
    }];
  }
  if (page || !small) show(page || 'profile');
  return d;
}

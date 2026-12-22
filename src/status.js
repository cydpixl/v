import {modal, menu, toast} from './ui/kit.js';
import {escape as e, renderEmoji} from './util.js';

// Presence (online, away…) and the short custom status friends see by your name.
export const PRESENCE = [['online', 'Online', 'dot'], ['idle', 'Away', 'idle'], ['dnd', 'Do not disturb', 'dnd', 'No sounds or calls'], ['invisible', 'Invisible', 'invisible', 'Appear offline']];
const PRESETS = ['💬 Free to talk', '🎧 Listening to music', '🎮 Playing a game', '📚 Studying', '💼 At work', '🍜 Getting food', '🚗 Driving', '😴 Sleeping', '🌙 Be back later'];
const CLEAR = [['0', 'Don’t clear'], ['30', '30 minutes'], ['60', '1 hour'], ['240', '4 hours'], ['1440', '1 day']];

export function createStatus({S, api, changed}) {
  let timer = null;
  const key = () => 'vela.next.statusUntil.' + S.user.uid;
  const text = () => S.user.custom_status || '';
  async function save(status, minutes = 0) {
    await api('/profile-extras/' + encodeURIComponent(S.user.uid), {method: 'PUT', body: {status}});
    S.user.custom_status = status;
    minutes && status ? localStorage.setItem(key(), Date.now() + minutes * 60_000) : localStorage.removeItem(key());
    watch(); changed();
  }
  // A status set to clear later is cleared by this device once the time passes.
  function watch() {
    clearTimeout(timer);
    const until = +localStorage.getItem(key()); if (!until) return;
    timer = setTimeout(() => save('').catch(() => {}), Math.max(0, Math.min(2 ** 31 - 1, until - Date.now())));
  }
  async function load() {
    try {S.user.custom_status = (await api('/profile-extras/' + encodeURIComponent(S.user.uid))).profile?.status || '';} catch {}
    watch(); changed();
  }
  async function presence(status) {
    const custom = text();
    S.user = {...(await api('/me', {method: 'PUT', body: {status}})).user, custom_status: custom};
    changed();
  }
  const fail = error => toast(error.message, {tone: 'error'});
  const items = anchor => [
    {label: text() || 'Set a status', icon: text() ? 'edit' : 'emoji', hint: text() ? 'Change' : '', run: () => edit()},
    ...(text() ? [{label: 'Clear status', icon: 'close', run: () => save('').catch(fail)}] : []), 'sep',
    ...PRESENCE.map(([v, label, icon, hint]) => ({label, icon, hint, active: (S.user.status || 'online') === v, run: () => presence(v).catch(fail)}))
  ];
  function edit() {
    const d = modal('Set a status', `<form class="form status-form"><input name="s" maxlength="100" placeholder="What’s happening?" aria-label="Your status" value="${e(text())}"><div class="status-presets">${PRESETS.map(p => `<button type="button" class="chip">${p}</button>`).join('')}</div><label class="field"><span>Clear after</span><select name="t">${CLEAR.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label><p class="form-error" role="alert"></p><footer class="modal-actions">${text() ? '<button type="button" class="btn ghost" data-clear>Clear</button>' : ''}<button class="btn primary">Save</button></footer></form>`, {size: 'small'});
    const form = d.querySelector('form'); renderEmoji(form.querySelector('.status-presets'));
    const send = async (value, minutes) => {try {await save(value, minutes); d.close();} catch (error) {form.querySelector('.form-error').textContent = error.message;}};
    form.querySelectorAll('.chip').forEach((b, i) => b.onclick = () => {form.s.value = PRESETS[i]; form.s.focus();});
    form.querySelector('[data-clear]')?.addEventListener('click', () => send('', 0));
    form.onsubmit = ev => {ev.preventDefault(); send(form.s.value.trim(), +form.t.value);};
    form.s.focus();
    return d;
  }
  return {load, items, edit, text, set: presence, open: anchor => menu(anchor, items(anchor), {above: true})};
}

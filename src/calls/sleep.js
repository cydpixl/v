import {icon} from '../ui/icons.js';
import {escape as e, avatar} from '../util.js';

// Sleep mode: their camera, very dim, with a clock. The screen stays on, stray
// touches do nothing, and one tap brings back the few controls you might want.
export function createSleep({engine, S, user, savePrefs, duration, lastMessage, onMute, onChat}) {
  let el = null, timer, hide;
  const p = () => S.prefs;
  function open() {
    if (el || !engine.info) return;
    el = document.createElement('div');
    el.className = 'sleep'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Sleep mode');
    el.innerHTML = `<div class="sleep-view"><video autoplay muted playsinline></video><div class="sleep-face"></div></div><div class="sleep-shade"></div>
      <div class="sleep-info"><time></time><span></span></div><p class="sleep-message" hidden></p>
      <div class="sleep-tools"><label>${icon('sun', 18)}<input type="range" min="5" max="100" aria-label="Screen brightness" data-k="sleepDim"></label><label title="Brighten their camera in the dark">${icon('sparkles', 18)}<input type="range" min="100" max="350" aria-label="Brighten their camera" data-k="boost"></label>
        <div><button data-s="mute"></button><button data-s="chat">${icon('chat', 20)}<span>Chat</span></button><button data-s="exit">${icon('sun', 20)}<span>Wake</span></button></div></div>`;
    document.body.append(el);
    document.body.classList.add('sleeping');
    const dim = el.querySelector('[data-k=sleepDim]'), boost = el.querySelector('[data-k=boost]');
    dim.value = p().sleepDim || 35;
    boost.value = p().brighten?.[partner()?.uid] || 100;
    dim.oninput = () => {p().sleepDim = +dim.value; savePrefs(); paint(); wake();};
    boost.oninput = () => {const uid = partner()?.uid; if (uid) {p().brighten = {...p().brighten, [uid]: +boost.value}; savePrefs(); paint();} wake();};
    el.addEventListener('click', ev => {
      const s = ev.target.closest('[data-s]')?.dataset.s;
      if (el.classList.contains('awake') && s) {if (s === 'mute') {onMute(); paint();} if (s === 'exit') close(); if (s === 'chat') {close(); onChat();}}
      wake();
    });
    engine.wake();
    timer = setInterval(paint, 1000); paint(); wake();
  }
  const partner = () => [...engine.remote.values()].find(x => x.state.camera && x.streams.camera) || [...engine.remote.values()][0];
  function wake() {el?.classList.add('awake'); clearTimeout(hide); hide = setTimeout(() => el?.classList.remove('awake'), 5000);}
  function paint() {
    if (!el) return;
    if (!engine.info) return close();
    const who = partner(), stream = who?.state.camera ? who.streams.camera : null, video = el.querySelector('video');
    if (video.srcObject !== (stream || null)) {video.srcObject = stream || null; if (stream) video.play().catch(() => {});}
    video.hidden = !stream;
    video.style.filter = `brightness(${(p().brighten?.[who?.uid] || 100) / 100})`;
    const person = user(who?.uid || S.user.uid), face = el.querySelector('.sleep-face');
    if (face.dataset.k !== person.uid) {face.dataset.k = person.uid; face.innerHTML = avatar(person, 'xl', {presence: false});}
    face.hidden = !!stream;
    el.querySelector('.sleep-shade').style.opacity = 1 - (p().sleepDim || 35) / 100;
    el.querySelector('time').textContent = new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'}).format(Date.now());
    el.querySelector('.sleep-info span').textContent = `${engine.remote.size ? 'With ' + person.name : 'Waiting for them'} · ${duration()}`;
    const mute = el.querySelector('[data-s=mute]'), key = String(engine.muted);
    if (mute.dataset.k !== key) {mute.dataset.k = key; mute.innerHTML = icon(engine.muted ? 'micOff' : 'mic', 20) + `<span>${engine.muted ? 'Unmute' : 'Mute'}</span>`;}
    const m = lastMessage(), box = el.querySelector('.sleep-message');
    box.hidden = !m; if (m && box.dataset.k !== m.id) {box.dataset.k = m.id; box.innerHTML = `<b>${e(m.name)}</b> ${e(m.text)}`;}
  }
  function close() {if (!el) return; clearInterval(timer); clearTimeout(hide); el.querySelector('video').srcObject = null; el.remove(); el = null; document.body.classList.remove('sleeping');}
  return {open, close, paint, isOpen: () => !!el};
}

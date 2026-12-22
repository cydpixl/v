import {icon} from '../ui/icons.js';
import {modal, menu, toast} from '../ui/kit.js';
import {mediaError} from '../util.js';

const RES = [['auto', 'Source'], ['2160', '4K'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p']];
const FPS = [[15, '15'], [30, '30'], [60, '60']];
const SURFACES = [['monitor', 'monitor', 'Entire screen'], ['window', 'window', 'Window'], ['browser', 'tab', 'Browser tab']];
const seg = (name, items, value) => `<div class="segmented" role="radiogroup" data-seg="${name}">${items.map(([v, l, ic]) => `<button type="button" role="radio" aria-checked="${String(v) === String(value)}" data-v="${v}">${ic ? icon(ic, 16) : ''}<span>${l}</span></button>`).join('')}</div>`;
function saved() {let old = {}; try {old = JSON.parse(localStorage.getItem('vela.next.share2')) || {};} catch {} return {surface: 'monitor', quality: 'auto', fps: 60, mode: 'motion', audio: true, ...old};}

export function createShare({engine, sound}) {
  let warned = null;
  const problem = error => {if (error?.name !== 'NotAllowedError') toast(mediaError(error), {tone: 'error'});};
  // Start with the last used settings in one click; the browser still asks what to share.
  async function start(options = saved()) {
    try {await engine.startShare(options); sound('stream_started'); warned = null;} catch (error) {problem(error);}
  }
  async function stop() {await engine.stopShare(); sound('stream_ended');}
  function settings() {
    const live = !!engine.screen, value = {...saved(), ...(live ? engine.shareOptions : {})};
    const d = modal(live ? 'Screen share quality' : 'Share your screen', `<div class="share-form">
      ${live ? '' : `<div class="share-surfaces" data-seg="surface">${SURFACES.map(([v, ic, l]) => `<button type="button" role="radio" data-v="${v}" aria-checked="${v === value.surface}"><span class="surf-icon">${icon(ic, 26)}</span><span>${l}</span></button>`).join('')}</div>`}
      <label class="field-label">Resolution</label>${seg('quality', RES, value.quality)}
      <label class="field-label">Frames per second</label>${seg('fps', FPS, value.fps)}
      <label class="field-label">Best for</label>${seg('mode', [['motion', 'Games & video', 'play'], ['text', 'Text & apps', 'doc']], value.mode)}
      ${live ? '' : `<label class="switch-row"><span><strong>Share sound</strong><small>Tab or system audio, when your browser allows it</small></span><input type="checkbox" name="audio" ${value.audio ? 'checked' : ''}><i></i></label>`}
      <p class="hint">Vela keeps the resolution you pick. If the connection is slow, movement gets less smooth instead of blurry.</p>
      <footer class="modal-actions"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-go>${live ? 'Apply' : 'Choose what to share'}</button></footer></div>`, {className: 'share-dialog'});
    d.querySelectorAll('[data-seg]').forEach(g => g.addEventListener('click', ev => {const b = ev.target.closest('[data-v]'); if (!b) return; g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-checked', x === b)); value[g.dataset.seg] = g.dataset.seg === 'fps' ? +b.dataset.v : b.dataset.v;}));
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-go]').onclick = async () => {
      value.audio = d.querySelector('[name=audio]')?.checked ?? value.audio;
      localStorage.setItem('vela.next.share2', JSON.stringify(value));
      d.close();
      if (live) await engine.tuneShare({quality: value.quality, mode: value.mode, fps: value.fps}); else await start(value);
    };
  }
  function open(anchor) {
    if (!engine.info) return toast('Join a call first.');
    if (!engine.screen) return settings();
    menu(anchor, [{header: 'Sharing your screen'}, {label: 'Share something else', icon: 'refresh', run: () => start({...engine.shareOptions})}, {label: 'Quality', icon: 'gauge', hint: describe(), run: settings}, {label: 'Stop sharing', icon: 'stopShare', danger: true, run: stop}]);
  }
  // Report what is really leaving this device, not what was asked for.
  function describe() {
    const track = engine.screen?.getVideoTracks()[0], source = track?.getSettings?.() || {};
    const sent = engine.stats.flatMap(s => s.video || []).filter(v => v.kind === 'screen' && v.height).sort((a, b) => b.height - a.height)[0];
    if (sent) return `${sent.width}×${sent.height} · ${Math.round(sent.fps || 0)} fps${sent.bitrate > 50_000 ? ` · ${(sent.bitrate / 1e6).toFixed(1)} Mbps` : ''}`;
    return source.height ? `${source.width}×${source.height}` : 'Starting…';
  }
  function check() {
    const s = engine.screen?.getVideoTracks()[0]?.getSettings?.();
    if (!s?.height || s.height >= 400 || warned === engine.screen) return;
    warned = engine.screen;
    toast(`That window is only ${s.width}×${s.height}, so it will look small. Make it bigger, or share your entire screen.`, {timeout: 12000, action: {label: 'Change', run: () => start({...engine.shareOptions, surface: 'monitor'})}});
  }
  return {open, settings, stop, start, describe, check};
}

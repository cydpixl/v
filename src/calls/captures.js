import {modal, toast} from '../ui/kit.js';
import {icon} from '../ui/icons.js';
import {escape as e, mediaError} from '../util.js';
import {packTiles} from './layout.mjs';
import {sendAll, sendTo} from './channels.js';
import {clock} from './device.js';

// Being in the call covers screenshots and recordings, so nothing here ever
// asks. Everyone still sees when a capture happens and who made it.
export const REACTIONS = ['💜', '👏', '🔥', '😂', '🎉', '👍', '😮', '😢', '🥰', '💀'];
const MAX_MINUTES = 30, validId = id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id);

export function createCaptures({engine, stage, S, user, attach, tiles, onChange}) {
  let recording = null;
  const others = new Map(), lastBurst = new Map();
  const scope = () => S.prefs.captureScope || 'all';

  function sources() {
    const want = scope();
    return tiles().filter(t => t.live && t.video.readyState >= 2 && t.video.videoWidth && (want === 'all' || (want === 'me') === t.self));
  }
  function paint(g, W, H) {
    const list = sources();
    g.fillStyle = '#0b0d16'; g.fillRect(0, 0, W, H);
    const rects = packTiles(list.map(t => t.aspect), W - 16, H - 16, 8);
    list.forEach((t, i) => {
      const r = rects[i], v = t.video;
      g.save(); g.translate(r.x + 8 + r.w / 2, r.y + 8 + r.h / 2);
      g.beginPath(); g.roundRect ? g.roundRect(-r.w / 2, -r.h / 2, r.w, r.h, 14) : g.rect(-r.w / 2, -r.h / 2, r.w, r.h); g.clip();
      if (v.style.filter && 'filter' in g) g.filter = v.style.filter;
      if (t.mirror) g.scale(-1, 1);
      g.drawImage(v, -r.w / 2, -r.h / 2, r.w, r.h); g.restore();
    });
    return list.length;
  }
  function frame(max) {
    const list = sources(), c = document.createElement('canvas');
    if (list.length === 1) {const a = list[0].aspect; c.width = Math.round(max * Math.min(1, a)); c.height = Math.round(max * Math.min(1, 1 / a));}
    else {
      // Choose the canvas shape that wastes the least space around these cameras.
      const best = [[16, 9], [4, 3], [1, 1], [3, 4], [9, 16]].map(([w, h]) => ({w, h, fit: packTiles(list.map(t => t.aspect), w * 100, h * 100, 8).reduce((n, r) => n + r.w * r.h, 0) / (w * h)})).sort((a, b) => b.fit - a.fit)[0];
      const k = max / Math.max(best.w, best.h); c.width = Math.round(best.w * k); c.height = Math.round(best.h * k);
    }
    c.width += c.width % 2; c.height += c.height % 2;
    return c;
  }
  const none = () => toast(scope() === 'me' ? 'Turn your camera on first.' : 'Nobody’s camera is on yet.');
  function screenshot() {
    if (!engine.info || !sources().length) return none();
    const cid = engine.info.conversation, c = frame(1920);
    paint(c.getContext('2d'), c.width, c.height);
    flash();
    sendAll(engine, 'moments', {t: 'note', kind: 'photo'});
    c.toBlob(blob => blob ? result(new File([blob], `Vela ${stamp()}.png`, {type: 'image/png'}), cid) : toast('Could not create this image.'), 'image/png');
  }
  const stamp = () => new Date().toLocaleString('sv').replace(/:/g, '.');
  function flash() {const f = document.createElement('i'); f.className = 'call-flash'; stage.append(f); setTimeout(() => f.remove(), 500);}

  async function record() {
    if (recording) return stop();
    if (!engine.info || !sources().length) return none();
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return toast('This browser can take screenshots but not record.');
    const op = recording = {id: crypto.randomUUID(), cid: engine.info.conversation, call: engine.info.id, started: Date.now(), bits: [], audio: new Map()};
    try {
      const c = frame(1280), g = c.getContext('2d', {alpha: false});
      paint(g, c.width, c.height);
      op.output = c.captureStream(24);
      op.context = new AudioContext(); op.mix = op.context.createMediaStreamDestination();
      op.output.addTrack(op.mix.stream.getAudioTracks()[0]);
      op.context.resume().catch(() => {});
      listen(op);
      const mimeType = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
      const r = op.recorder = new MediaRecorder(op.output, {...(mimeType ? {mimeType} : {}), videoBitsPerSecond: 2_200_000});
      r.ondataavailable = ev => {if (ev.data?.size) op.bits.push(ev.data);};
      r.onerror = () => stop();
      r.onstop = () => {
        clearInterval(op.timer); op.output.getTracks().forEach(t => t.stop()); op.context.close().catch(() => {});
        if (!op.bits.length) return toast('That recording was too short to save.');
        const type = (r.mimeType || 'video/webm').split(';')[0];
        result(new File(op.bits, `Vela call ${stamp()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, {type}), op.cid);
      };
      r.start(1000);
      op.timer = setInterval(() => {
        if (!engine.info || engine.info.id !== op.call || Date.now() - op.started > MAX_MINUTES * 60_000) return stop();
        paint(g, c.width, c.height);
      }, 1000 / 24);
      sendAll(engine, 'moments', {t: 'note', kind: 'rec-on', id: op.id});
      onChange();
    } catch (error) {recording = null; clearInterval(op.timer); op.context?.close().catch(() => {}); toast(mediaError(error), {tone: 'error'}); onChange();}
  }
  // People may join, leave or reconnect while recording; keep the sound mix current.
  function listen(op) {
    const want = new Map([['me', engine.mic], ...[...engine.remote].map(([uid, p]) => [uid, p.streams.mic])].filter(([uid, s]) => s?.getAudioTracks().some(t => t.readyState === 'live') && (scope() === 'all' || (scope() === 'me') === (uid === 'me'))));
    for (const [uid, x] of op.audio) if (want.get(uid) !== x.stream) {x.node.disconnect(); op.audio.delete(uid);}
    for (const [uid, stream] of want) if (!op.audio.has(uid)) try {const node = op.context.createMediaStreamSource(stream); node.connect(op.mix); op.audio.set(uid, {stream, node});} catch {}
  }
  function stop() {
    const op = recording; if (!op) return;
    recording = null;
    sendAll(engine, 'moments', {t: 'note', kind: 'rec-off', id: op.id});
    if (op.recorder?.state !== 'inactive') op.recorder?.stop();
    onChange();
  }
  function result(file, cid) {
    const clip = file.type.startsWith('video/'), url = URL.createObjectURL(file);
    const d = modal(clip ? 'Your recording' : 'Your screenshot', `<div class="moment-preview">${clip ? '<video controls playsinline></video>' : '<img alt="Screenshot preview">'}</div><div class="moment-buttons"><a class="btn ghost" download="${e(file.name)}" href="${e(url)}">${icon('download', 17)} Save</a><button class="btn primary" data-attach>${icon('plus', 17)} Add to chat</button></div>`, {className: 'moment-result', wide: true, onclose: () => setTimeout(() => URL.revokeObjectURL(url), 60_000)});
    d.querySelector(clip ? 'video' : 'img').src = url;
    d.querySelector('[data-attach]').onclick = () => {if (attach(cid, file) !== false) d.close();};
  }

  function react(n) {sendAll(engine, 'moments', {t: 'react', n}); burst(S.user.uid, n);}
  function burst(uid, n) {
    if (!Number.isInteger(n) || !REACTIONS[n] || Date.now() - (lastBurst.get(uid) || 0) < 250) return;
    lastBurst.set(uid, Date.now());
    const host = tiles().find(t => t.uid === uid && t.kind === 'camera')?.el || stage;
    for (let i = 0; i < (S.prefs.reduced ? 1 : 5); i++) {
      const el = document.createElement('span'); el.className = 'moment-burst'; el.textContent = REACTIONS[n];
      el.style.cssText = `left:${50 + (i - 2) * 13 + Math.random() * 6}%;animation-delay:${i * 70}ms;font-size:${30 + Math.random() * 22}px`;
      host.append(el); setTimeout(() => el.remove(), 2300);
    }
  }

  engine.addEventListener('moments-message', ({detail: {uid, data, link}}) => {
    const {t, id, kind} = data, name = user(uid).name;
    if (t === 'react') return burst(uid, data.n);
    if (t === 'note') {
      if (kind === 'photo') {flash(); toast(name + ' took a screenshot');}
      if (kind === 'rec-on' && validId(id) && others.get(uid) !== id) {others.set(uid, id); toast(name + ' started recording'); onChange();}
      if (kind === 'rec-off' && others.get(uid) === id) {others.delete(uid); toast(name + ' stopped recording'); onChange();}
      return;
    }
    // Older versions of Vela ask first. Joining the call already answered that.
    if (t === 'ask' && validId(id)) sendTo(link, 'moments', {t: 'yes', id});
    if (t === 'start' && validId(id)) {others.set(uid, id); toast(name + ' is capturing the call'); onChange();}
    if (t === 'end' && others.get(uid) === id) {others.delete(uid); onChange();}
  });
  engine.addEventListener('moments-link', ({detail}) => {if (recording && detail.open) sendTo(engine.links.get(detail.uid), 'moments', {t: 'note', kind: 'rec-on', id: recording.id});});
  engine.addEventListener('change', () => {
    if (!engine.info) {others.clear(); if (recording) stop(); return;}
    for (const uid of [...others.keys()]) if (!engine.remote.has(uid)) others.delete(uid);
    if (recording) listen(recording);
  });
  return {screenshot, record, stop, react, status: () => ({mine: recording ? clock((Date.now() - recording.started) / 1000) : '', others: [...others.keys()].map(uid => user(uid).name)})};
}

import {modal, $} from './ui/kit.js';
import {icon} from './ui/icons.js';
import {cameraChoices, openCameraStream} from './camera-devices.mjs';

export function openChatCamera({preferred = '', onAttach}) {
  if ($('.chat-camera[open]')) return;
  const media = navigator.mediaDevices;
  const isMobile = matchMedia('(pointer: coarse)').matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  let stream, generation = 0, choice = {deviceId: preferred, facingMode: isMobile ? 'environment' : ''};
  let photo = null, url = '';
  const stop = () => {stream?.getTracks().forEach(t => t.stop()); stream = null;};
  const clear = () => {if (url) URL.revokeObjectURL(url); url = ''; photo = null;};
  const d = modal('Camera', `
    <div class="chat-camera-toolbar"><label class="chat-camera-choice">${icon('camera', 18)}<span>Camera</span><select aria-label="Choose camera"><option value="">Default camera</option></select></label></div>
    <div class="chat-camera-preview"><video autoplay muted playsinline hidden aria-label="Live camera preview"></video><img hidden alt="Captured photo"><p role="status">Opening camera…</p></div>
    <footer class="modal-actions chat-camera-actions">
      <button type="button" class="btn ghost" data-retry hidden>Retry</button>
      <button type="button" class="btn ghost" data-retake hidden>Retake</button>
      <button type="button" class="btn primary" data-capture disabled>${icon('camera', 18)} Take photo</button>
      <button type="button" class="btn primary" data-use hidden>${icon('check', 18)} Use photo</button>
    </footer>
    <p class="muted chat-camera-note">Your photo goes into the draft. It won’t send until you press Send.</p>`, {className:'chat-camera', onclose: () => {generation++; stop(); clear(); document.removeEventListener('visibilitychange', visibility); media?.removeEventListener?.('devicechange', devicesChanged);}});
  const video = $('video',d), image = $('img',d), status = $('[role=status]',d), picker = $('select',d);
  const capture = $('[data-capture]',d), use = $('[data-use]',d), retake = $('[data-retake]',d), retry = $('[data-retry]',d);
  let options = [];
  function visibility() {if (document.hidden && !photo && d.open) d.close();}
  document.addEventListener('visibilitychange', visibility);
  async function list(g) {
    const devices = await media.enumerateDevices?.().catch(() => []) ?? [];
    if (g !== generation || !d.open) return;
    options = cameraChoices(devices, stream?.getVideoTracks()[0], {mobile:isMobile});
    const selected = options.findIndex(item => item.active || (choice.deviceId && item.deviceId === choice.deviceId) || (!choice.deviceId && choice.facingMode && item.facingMode === choice.facingMode));
    picker.replaceChildren(new Option('Default camera', ''), ...options.map((item,i) => new Option(item.label,String(i))));
    picker.value = selected < 0 ? '' : String(selected);
    picker.disabled = !!photo;
  }
  function devicesChanged() {if (d.open && !photo && stream) void list(generation);}
  media?.addEventListener?.('devicechange', devicesChanged);
  function setStatus(message) {status.textContent = message; status.hidden = !message;}
  function fail(err) {
    setStatus(({NotAllowedError:'Allow camera access in your browser and try again.', NotFoundError:'No camera was found. Plug one in or choose a different camera.', NotReadableError:'This camera is busy or unavailable. Close other camera apps and try again.', OverconstrainedError:'This camera is unavailable. Choose another camera.'})[err?.name] || 'Couldn’t open the camera. Try again or choose a different camera.');
    retry.hidden = false; picker.disabled = false;
  }
  async function start(next, strict = false) {
    const g = ++generation;
    clear(); stop(); video.srcObject = null; video.hidden = true; image.hidden = true; image.removeAttribute('src');
    capture.hidden = use.disabled = false; capture.disabled = true; use.hidden = retake.hidden = retry.hidden = true;
    picker.disabled = true; setStatus('Opening camera…');
    if (!media?.getUserMedia) {setStatus('This browser doesn’t provide camera access.'); retry.hidden = true; return;}
    try {
      const s = await openCameraStream(media,{...next,strict});
      if (g !== generation || !d.open) {s.getTracks().forEach(t => t.stop()); return;}
      stream = s;
      const track = s.getVideoTracks()[0];
      choice = {...next, ...track.getSettings?.()};
      video.srcObject = s; video.hidden = false;
      void list(g);
      track.addEventListener?.('ended', () => {if (s === stream && d.open) {capture.disabled = true; video.hidden = true; fail({name:'NotReadableError'});}});
      await video.play();
      if (g !== generation || !d.open) return;
      setStatus(''); capture.disabled = !video.videoWidth;
    } catch (err) {
      if (g !== generation || !d.open) return;
      stop(); video.srcObject = null; video.hidden = true; fail(err); void list(g).catch(() => {});
    }
  }
  picker.onchange = () => {const next = picker.value === '' ? {} : options[Number(picker.value)]; if (next) void start(next, picker.value !== '');};
  retry.onclick = () => void start(choice);
  retake.onclick = () => void start(choice);
  capture.onclick = () => {
    if (!video.videoWidth || !video.videoHeight || !stream || capture.disabled) return;
    capture.disabled = true;
    const g = generation, frame = document.createElement('canvas');
    const scale = Math.min(1, 1920 / Math.max(video.videoWidth,video.videoHeight));
    frame.width = Math.round(video.videoWidth * scale); frame.height = Math.round(video.videoHeight * scale);
    frame.getContext('2d').drawImage(video,0,0,frame.width,frame.height);
    frame.toBlob(blob => {
      if (g !== generation || !d.open) return;
      if (!blob) {setStatus('Couldn’t capture the photo. Try again.'); capture.disabled = false; return;}
      photo = new File([blob], 'Vela photo ' + new Date().toISOString().replace(/[:.]/g,'-') + '.jpg', {type:'image/jpeg'});
      url = URL.createObjectURL(photo); image.src = url; image.hidden = false; video.hidden = true;
      stop(); video.srcObject = null; picker.disabled = true;
      capture.hidden = true; use.hidden = retake.hidden = false; use.focus();
    },'image/jpeg',.9);
  };
  use.onclick = () => {if (!photo) return; const file = photo; d.close(); onAttach(file);};
  void start(choice);
  return d;
}

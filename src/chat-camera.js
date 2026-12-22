import {modal, $} from './ui/kit.js';
import {icon} from './ui/icons.js';
import {cameraChoices, openCameraStream, requestMedia} from './camera-devices.mjs';

const MAX_RECORDING_MS = 60_000;

export function openChatCamera({preferred = '', onAttach}) {
  if ($('.chat-camera[open]')) return;
  const media = navigator.mediaDevices;
  const isMobile = matchMedia('(pointer: coarse)').matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  let stream, generation = 0, choice = {deviceId: preferred, facingMode: isMobile ? 'environment' : ''};
  let attachment = null, url = '', recording = false, taking = false, timer;
  let microphone;
  const Recorder = globalThis.MediaRecorder;
  const format = ['video/mp4', 'video/webm'].find(type => Recorder?.isTypeSupported(type));
  const releaseMic = () => {microphone?.getTracks().forEach(track => track.stop()); microphone = null;};
  const stop = () => {stream?.getTracks().forEach(t => t.stop()); stream = null;};
  const clear = () => {if (url) URL.revokeObjectURL(url); url = ''; attachment = null;};
  const d = modal('Camera', `
    <div class="chat-camera-toolbar"><label class="chat-camera-choice">${icon('camera', 18)}<span>Camera</span><select aria-label="Choose camera"><option value="">Default camera</option></select></label></div>
    <div class="chat-camera-preview"><video autoplay muted playsinline hidden aria-label="Live camera preview"></video><img hidden alt="Captured photo"><video data-review controls playsinline hidden aria-label="Recorded video"></video><p role="status">Opening camera…</p></div>
    <footer class="modal-actions chat-camera-actions">
      <button type="button" class="btn ghost" data-retry hidden>Retry</button>
      <button type="button" class="btn ghost" data-retake hidden>Retake</button>
      <button type="button" class="btn primary" data-capture disabled>${icon('camera', 18)} Take photo</button>
      <button type="button" class="btn ghost" data-record disabled ${format ? '' : 'hidden'}>${icon('video', 18)} Record video</button>
      <button type="button" class="btn primary" data-stop hidden>Stop recording</button>
      <button type="button" class="btn primary" data-use hidden>${icon('check', 18)} Use photo</button>
    </footer>
    <p class="muted chat-camera-note">Your capture stays in the draft until you press Send.</p>`, {className:'chat-camera', onclose: () => {generation++; clearTimeout(timer); releaseMic(); stop(); clear(); document.removeEventListener('visibilitychange', visibility); media?.removeEventListener?.('devicechange', devicesChanged);}});
  const video = $('video',d), image = $('img',d), status = $('[role=status]',d), picker = $('select',d);
  const capture = $('[data-capture]',d), use = $('[data-use]',d), retake = $('[data-retake]',d), retry = $('[data-retry]',d);
  const record = $('[data-record]',d), finish = $('[data-stop]',d), review = $('[data-review]',d);
  let options = [];
  function visibility() {if (document.hidden && !attachment && d.open) d.close();}
  document.addEventListener('visibilitychange', visibility);
  async function list(g) {
    const devices = await media.enumerateDevices?.().catch(() => []) ?? [];
    if (g !== generation || !d.open) return;
    options = cameraChoices(devices, stream?.getVideoTracks()[0], {mobile:isMobile});
    const selected = options.findIndex(item => item.active || (choice.deviceId && item.deviceId === choice.deviceId) || (!choice.deviceId && choice.facingMode && item.facingMode === choice.facingMode));
    picker.replaceChildren(new Option('Default camera', ''), ...options.map((item,i) => new Option(item.label,String(i))));
    picker.value = selected < 0 ? '' : String(selected);
    picker.disabled = !!attachment || recording;
  }
  function devicesChanged() {if (d.open && !attachment && stream) void list(generation);}
  media?.addEventListener?.('devicechange', devicesChanged);
  function setStatus(message) {status.textContent = message; status.hidden = !message;}
  function fail(err) {
    setStatus(({NotAllowedError:'Allow camera access in your browser and try again.', NotFoundError:'No camera was found. Plug one in or choose a different camera.', NotReadableError:'This camera is busy or unavailable. Close other camera apps and try again.', OverconstrainedError:'This camera is unavailable. Choose another camera.', TimeoutError:'The camera didn’t start. Close other apps using it, then try again.'})[err?.name] || 'Couldn’t open the camera. Try again or choose a different camera.');
    retry.hidden = false; picker.disabled = false;
  }
  async function start(next, strict = false) {
    const g = ++generation;
    review.pause(); review.removeAttribute('src'); review.load(); review.hidden = true;
    recording = false; clearTimeout(timer); releaseMic();
    clear(); stop(); taking = false; video.srcObject = null; video.hidden = true; image.hidden = true; image.removeAttribute('src');
    capture.hidden = use.disabled = false; capture.disabled = record.disabled = true;
    record.hidden = !format; finish.hidden = true; use.hidden = retake.hidden = retry.hidden = true;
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
      track.addEventListener('ended', () => {
        if (s !== stream || !d.open) return;
        if (recording && !finish.hidden) {finish.click(); return;}
        capture.disabled = record.disabled = true;
        video.hidden = true;
        fail({name:'NotReadableError'});
      });
      await video.play();
      if (g !== generation || !d.open) return;
      // Some cameras report a stream well before the first picture arrives.
      if (!video.videoWidth) await new Promise(done => {video.addEventListener('resize', done, {once: true}); video.addEventListener('loadeddata', done, {once: true}); setTimeout(done, 5000);});
      if (g !== generation || !d.open) return;
      if (!video.videoWidth) throw Object.assign(Error('No picture'), {name: 'TimeoutError'});
      setStatus(''); capture.disabled = record.disabled = false;
    } catch (err) {
      if (g !== generation || !d.open) return;
      stop(); video.srcObject = null; video.hidden = true; fail(err); void list(g).catch(() => {});
    }
  }
  picker.onchange = () => {const next = picker.value === '' ? {} : options[Number(picker.value)]; if (next) void start(next, picker.value !== '');};
  retry.onclick = () => void start(choice);
  retake.onclick = () => void start(choice);
  capture.onclick = () => {
    if (!video.videoWidth || !video.videoHeight || !stream || capture.disabled || taking) return;
    taking = capture.disabled = record.disabled = true;
    const g = generation, frame = document.createElement('canvas');
    const scale = Math.min(1, 1920 / Math.max(video.videoWidth,video.videoHeight));
    frame.width = Math.round(video.videoWidth * scale); frame.height = Math.round(video.videoHeight * scale);
    try {frame.getContext('2d').drawImage(video,0,0,frame.width,frame.height);}
    catch {taking = false; capture.disabled = record.disabled = false; return setStatus('Couldn’t capture the photo. Try again.');}
    frame.toBlob(blob => {
      taking = false;
      if (g !== generation || !d.open) return;
      if (!blob) {setStatus('Couldn’t capture the photo. Try again.'); capture.disabled = record.disabled = false; return;}
      showCapture(blob, 'photo', 'jpg', 'image/jpeg');
    },'image/jpeg',.9);
  };
  function showCapture(blob, kind, extension, type) {
    const stamp = new Date().toISOString().replace(/[:.]/g,'-');
    attachment = new File([blob], `Vela ${kind} ${stamp}.${extension}`, {type});
    const preview = kind === 'video' ? review : image;
    url = URL.createObjectURL(attachment);
    preview.src = url;
    preview.hidden = false;
    video.hidden = true;
    stop(); video.srcObject = null; picker.disabled = true;
    capture.hidden = record.hidden = finish.hidden = retry.hidden = true;
    use.innerHTML = `${icon('check', 18)} Use ${kind}`;
    use.hidden = retake.hidden = false;
    setStatus('');
    use.focus();
  }

  record.onclick = async () => {
    if (!format || !stream || record.disabled) return;
    const g = generation;
    recording = picker.disabled = capture.disabled = record.disabled = true;
    setStatus('Starting…');
    const audio = await requestMedia(media, {audio:true, video:false}, 12_000).catch(() => null);
    if (g !== generation || !d.open || stream?.getVideoTracks()[0]?.readyState !== 'live') {
      audio?.getTracks().forEach(track => track.stop());
      if (g === generation) recording = false;
      return;
    }
    microphone = audio;
    const chunks = [];
    let recorder, failed = false;
    function recordingFailed() {
      failed = true;
      clearTimeout(timer);
      if (g !== generation || !d.open) return;
      releaseMic();
      recording = false;
      picker.disabled = capture.disabled = record.disabled = false;
      capture.hidden = record.hidden = false;
      finish.hidden = true;
      setStatus('Could not record video. Try again.');
    }
    try {
      const input = new MediaStream([...stream.getVideoTracks(), ...(audio?.getAudioTracks() ?? [])]);
      recorder = new Recorder(input, {mimeType:format, videoBitsPerSecond:4_000_000});
      recorder.ondataavailable = event => {if (event.data.size) chunks.push(event.data);};
      recorder.onerror = recordingFailed;
      recorder.onstop = () => {
        clearTimeout(timer);
        if (g !== generation || !d.open || failed) return;
        releaseMic();
        recording = false;
        const blob = new Blob(chunks);
        if (!blob.size) {recordingFailed(); return;}
        showCapture(blob, 'video', format === 'video/mp4' ? 'mp4' : 'webm', format);
      };
      recorder.start();
    } catch {
      recordingFailed();
      return;
    }
    capture.hidden = record.hidden = true;
    finish.disabled = false;
    finish.hidden = false;
    finish.focus();
    setStatus(audio ? 'Recording (60-second limit)' : 'Recording without sound (60-second limit)');
    finish.onclick = () => {
      if (recorder.state === 'inactive') return;
      finish.disabled = true;
      recorder.stop();
    };
    timer = setTimeout(finish.onclick, MAX_RECORDING_MS);
  };
  use.onclick = () => {if (!attachment) return; const file = attachment; d.close(); onAttach(file);};
  void start(choice);
  return d;
}

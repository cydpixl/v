import {icon} from './ui/icons.js';
import {modal, toast, iconButton, toggleFullscreen} from './ui/kit.js';
import {escape as e, safeURL} from './util.js';
import {loadMovie, playMovie, stopMovie} from './cinema/movie-stream.mjs';
import {applySharedPlayback, cancelSharedPlayback} from './cinema/shared-playback.mjs';

const fmt = s => {s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0');};

// Synchronized video playback inside a call, using the existing movie-room API.
export function createWatchTogether({api, engine, S, user}) {
  let library = [], tile = null, room = null, movie = null, source = '', revision = 0, heartbeat = null, poll = null, fresh = false, observed = null;
  const cid = () => engine.info?.conversation;
  const isHost = state => state?.controller === S.user.uid;

  async function loadLibrary() {
    const data = await api('/movies');
    library = (data.library || []).filter(m => m.kind !== 'song');
    return library;
  }
  function label(m) {return m.season ? `${m.showTitle || m.title} · S${m.season} E${m.episode}` : m.title;}

  async function open() {
    if (!engine.info) return toast('Join a call to watch together.');
    if (tile) return toast('You’re already watching something. Close it to pick another.');
    const d = modal('Watch together', `<p class="muted">Pick a video. Everyone in the call sees it in sync — play, pause and seeking are shared.</p><div class="picker-search">${icon('search', 16)}<input type="search" placeholder="Search videos" aria-label="Search videos"></div><div class="watch-grid" aria-busy="true"><p class="muted">Loading…</p></div>`, {wide: true});
    const grid = d.querySelector('.watch-grid'), input = d.querySelector('input');
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const list = library.filter(m => !q || label(m).toLowerCase().includes(q));
      grid.setAttribute('aria-busy', 'false');
      grid.innerHTML = list.length ? list.slice(0, 120).map(m => `<button class="watch-card" data-id="${e(m.id)}">${safeURL(m.poster) ? `<img src="${e(safeURL(m.poster))}" alt="" loading="lazy">` : `<span class="watch-ph">${icon('film', 28)}</span>`}<span><strong>${e(label(m))}</strong><small>${e([m.year, m.duration ? fmt(m.duration) : ''].filter(Boolean).join(' · '))}</small></span></button>`).join('') : '<p class="muted">No shared videos available.</p>';
      grid.querySelectorAll('[data-id]').forEach(b => b.onclick = () => {d.close(); start(library.find(m => m.id === b.dataset.id), true).catch(err => {stop(false); toast(err.message, {tone: 'error'});});});
    };
    input.oninput = draw;
    try {await loadLibrary(); draw();} catch (err) {grid.innerHTML = `<p class="form-error">${e(err.message)}</p>`;}
  }

  function ensureTile() {
    if (tile) return tile;
    tile = document.createElement('div');
    tile.className = 'call-tile watch-tile video-on';
    tile.dataset.tile = 'watch';
    tile.innerHTML = `<video playsinline crossorigin="anonymous"></video><div class="watch-bar"><button class="icon-btn" data-w="toggle" aria-label="Play">${icon('play', 18)}</button><span class="watch-time">0:00</span><input type="range" min="0" max="1" step="0.1" value="0" aria-label="Seek"><span class="watch-dur">0:00</span><input class="watch-vol" type="range" min="0" max="1" step="0.01" value="1" aria-label="Volume">${iconButton('refresh', 'Resync', 'data-w="sync"', 16)}${iconButton('fullscreen', 'Fullscreen', 'data-w="fs"', 16)}${iconButton('close', 'Stop watching', 'data-w="close"', 16)}</div><div class="tile-label"><span class="tile-name"></span><span class="watch-status"></span></div>`;
    const video = tile.querySelector('video'), seek = tile.querySelector('[aria-label=Seek]');
    tile.addEventListener('click', ev => {
      const a = ev.target.closest('[data-w]')?.dataset.w;
      if (a === 'toggle') control(video.paused ? 'play' : 'pause');
      if (a === 'sync') resync();
      if (a === 'fs') tile.requestFullscreen ? toggleFullscreen(tile) : video.webkitEnterFullscreen?.();
      if (a === 'close') stop(true);
    });
    tile.addEventListener('dblclick', ev => {if (!ev.target.closest('.watch-bar')) toggleFullscreen(tile);});
    seek.onchange = () => control('seek', Number(seek.value));
    tile.querySelector('.watch-vol').oninput = ev => video.volume = +ev.target.value;
    video.ontimeupdate = () => {seek.max = video.duration || 1; if (document.activeElement !== seek) seek.value = video.currentTime; tile.querySelector('.watch-time').textContent = fmt(video.currentTime); tile.querySelector('.watch-dur').textContent = fmt(video.duration);};
    video.onplay = video.onpause = () => tile.querySelector('[data-w=toggle]').innerHTML = icon(video.paused ? 'play' : 'pause', 18);
    return tile;
  }
  async function start(m, announce) {
    if (!m || !engine.info) return;
    room = cid();
    movie = m;
    ensureTile();
    tile.querySelector('.tile-name').textContent = label(m);
    status('Loading…');
    const result = await api('/movies/' + encodeURIComponent(m.id) + '/play', {method: 'POST'});
    source = result.url;
    const video = tile.querySelector('video');
    cancelSharedPlayback(video);
    loadMovie(video, source);
    fresh = true;
    if (announce) {await send('select', true, 0); playMovie(video).catch(() => status('Press play to start'));}
    clearInterval(poll);
    poll = setInterval(tick, 4000);
    engine.change();
  }
  function status(text) {const s = tile?.querySelector('.watch-status'); if (s) s.textContent = text;}
  async function send(intent, playing, position) {
    if (!movie || !room) return;
    const video = tile.querySelector('video');
    const data = await api('/movie-rooms/' + encodeURIComponent(room), {method: 'POST', body: {movieId: movie.id, position: Number.isFinite(position) ? position : video.currentTime || 0, playing, intent}});
    revision = Math.max(revision, data.state?.revision || 0);
    status('Watching together');
  }
  async function control(intent, position) {
    const video = tile.querySelector('video');
    cancelSharedPlayback(video);
    if (intent === 'play') await playMovie(video).catch(() => {});
    if (intent === 'pause') video.pause();
    if (intent === 'seek') video.currentTime = position;
    await send(intent, intent === 'seek' ? !video.paused : intent === 'play', video.currentTime).catch(err => toast(err.message));
  }
  async function apply(state, serverNow) {
    if (!state) {if (tile && room) stop(false, 'The video was stopped.'); return;}
    if (state.revision && state.revision <= revision && movie?.id === state.movieId) return;
    if (!movie || movie.id !== state.movieId) {
      if (!library.length) await loadLibrary().catch(() => {});
      const m = library.find(x => x.id === state.movieId);
      if (!m) return;
      await start(m, false);
    }
    revision = state.revision || revision;
    applySharedPlayback(tile.querySelector('video'), {...state, url: source}, {reason: state.intent || 'heartbeat', sourceChanged: fresh, elapsedMs: Math.max(0, (serverNow || Date.now()) - state.updated), onBlocked: () => status('Click play to join playback')});
    fresh = false;
    status(isHost(state) ? 'You’re hosting' : 'Synced with ' + (user(state.controller).name || 'host'));
  }
  async function tick() {
    if (!room || !tile) return;
    try {
      const data = await api('/movie-rooms/' + encodeURIComponent(room));
      if (data.state && isHost(data.state)) {const v = tile.querySelector('video'); if (Date.now() - data.state.updated > 9000) await send('heartbeat', !v.paused);}
      else await apply(data.state, data.serverNow);
    } catch {status('Reconnecting…');}
  }
  async function resync() {revision = 0; const data = await api('/movie-rooms/' + encodeURIComponent(room)); await apply(data.state, data.serverNow);}
  async function stop(end, note) {
    if (!tile) return;
    const v = tile.querySelector('video'), r = room;
    clearInterval(poll); clearInterval(heartbeat);
    cancelSharedPlayback(v); stopMovie(v);
    tile.remove(); tile = null; movie = null; room = null; revision = 0; source = '';
    if (end && r) await api('/movie-rooms/' + encodeURIComponent(r), {method: 'DELETE'}).catch(() => {});
    if (note) toast(note);
    engine.change();
  }
  // Called on each call render: keep the tile in the stage and join a room already playing.
  function sync() {
    const info = engine.info;
    if (!info) {if (tile) stop(false); observed = null; return;}
    if (tile) tile.querySelector('video').muted = !!engine.deafened;
    if (observed !== info.id) {
      observed = info.id;
      api('/movie-rooms/' + encodeURIComponent(info.conversation)).then(data => {if (data.state && engine.info?.id === info.id) apply(data.state, data.serverNow);}).catch(() => {});
    }
  }
  function onLive(data) {
    if (data.type === 'movie-state' && cid() && (!data.conversation || data.conversation === cid())) apply(data.state, data.serverNow).catch(() => {});
  }
  return {open, sync, onLive, active: () => !!tile, tile: () => tile, stop};
}

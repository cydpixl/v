// Attachments are immutable, but the server signs a new short-lived address on
// every request. Pages reference a file by id; this module finds it a source:
// memory, then this device's cache, then the network.
const LIFE = 50 * 60_000, MAX_CACHED = 15 * 1024 * 1024, MAX_ENTRIES = 500, PARALLEL = 4;
const links = new Map(), blobs = new Map(), thumbs = new Map(), jobs = new Map(), waiting = new Map();
let api, owner = '', flushTimer, active = 0, writes = 0;
const queue = [];
const sizes = new Map(readSizes());

export function setupMedia(options) {
  api = options.api;
  if (owner !== options.owner) {forget(); owner = options.owner;}
}
export async function clearMedia() {
  forget();
  if ('caches' in window) for (const key of await caches.keys()) if (key.startsWith('vela-media-')) await caches.delete(key);
}
function forget() {
  for (const url of [...blobs.values(), ...thumbs.values()]) if (typeof url === 'string') URL.revokeObjectURL(url);
  for (const map of [links, blobs, thumbs, jobs]) map.clear();
}
const store = () => 'caches' in window && owner ? caches.open('vela-media-' + owner).catch(() => null) : Promise.resolve(null);
const keyFor = (id, thumb) => new URL(`./__media/${thumb ? 't' : 'f'}/${encodeURIComponent(id)}`, document.baseURI).href;

// ---------- Natural sizes, so a picture reserves its space before it loads ----------
function readSizes() {try {return JSON.parse(localStorage.getItem('vela.next.sizes')) || [];} catch {return [];}}
let sizeTimer;
export const sizeOf = id => sizes.get(id);
export function rememberSize(id, w, h) {
  if (!id || !w || !h || sizes.has(id)) return;
  sizes.set(id, [w, h]);
  while (sizes.size > 800) sizes.delete(sizes.keys().next().value);
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(() => {try {localStorage.setItem('vela.next.sizes', JSON.stringify([...sizes]));} catch {}}, 1500);
}

// ---------- Signed addresses, requested in batches ----------
export function linkFor(id, {fresh = false} = {}) {
  const known = links.get(id);
  if (!fresh && known && Date.now() - known.at < LIFE) return Promise.resolve(known.url);
  if (waiting.has(id)) return waiting.get(id).promise;
  const entry = {};
  entry.promise = new Promise((resolve, reject) => Object.assign(entry, {resolve, reject}));
  waiting.set(id, entry);
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 12);
  return entry.promise;
}
async function flush() {
  const batch = [...waiting].filter(([, x]) => !x.sent).slice(0, 50);
  if (!batch.length) return;
  for (const [, x] of batch) x.sent = true;
  if ([...waiting.values()].some(x => !x.sent)) flushTimer = setTimeout(flush, 0);
  let found = {}, problem;
  try {found = (await api('/file-links', {method: 'POST', body: {ids: batch.map(([id]) => id)}})).links || {};}
  catch (error) {problem = error;}
  for (const [id, x] of batch) {
    waiting.delete(id);
    if (found[id]) {links.set(id, {url: found[id], at: Date.now()}); x.resolve(found[id]);}
    else x.reject(problem || Error('This file is no longer available.'));
  }
}

// ---------- Pictures ----------
// A file that was just sent already exists on this device; reuse those bytes.
export function adoptLocal(id, file) {
  if (!id || !file || blobs.has(id)) return;
  blobs.set(id, URL.createObjectURL(file));
  if (file.type?.startsWith('image/')) void keep(id, file);
}
export const localURL = id => blobs.get(id) || '';
async function keep(id, blob, thumb = false) {
  if (blob.size > MAX_CACHED) return;
  const cache = await store();
  if (!cache) return;
  await cache.put(keyFor(id, thumb), new Response(blob, {headers: {'Content-Type': blob.type || 'application/octet-stream'}})).catch(() => {});
  if (++writes % 25 === 0) {
    const keys = await cache.keys();
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(key);
  }
}
async function cached(id, thumb) {
  const hit = await (await store())?.match(keyFor(id, thumb)).catch(() => null);
  return hit ? hit.blob() : null;
}
async function slot(run) {
  if (active >= PARALLEL) await new Promise(next => queue.push(next));
  active++;
  try {return await run();} finally {active--; queue.shift()?.();}
}
async function download(id) {
  for (const fresh of [false, true]) {
    const res = await fetch(await linkFor(id, {fresh}), {referrerPolicy: 'no-referrer'});
    if (res.ok) return res.blob();
    if (![401, 403, 404, 410].includes(res.status)) break;
  }
  throw Error('This file could not be loaded.');
}
export function imageFor(id) {
  if (blobs.has(id)) return Promise.resolve(blobs.get(id));
  if (jobs.has(id)) return jobs.get(id);
  const mine = owner;
  const job = (async () => {
    let blob = await cached(id);
    if (!blob) {blob = await slot(() => download(id)); void keep(id, blob);}
    if (owner !== mine) throw Error('Account changed.');
    const url = URL.createObjectURL(blob);
    blobs.set(id, url);
    return url;
  })().finally(() => jobs.delete(id));
  jobs.set(id, job);
  return job;
}
// Small copies make the Photos & files grid instant after the first visit.
export async function thumbFor(id) {
  if (thumbs.has(id)) return thumbs.get(id);
  let blob = await cached(id, true);
  if (!blob) {
    const full = await imageFor(id);
    try {
      const source = await (await fetch(full)).blob();
      if (source.type === 'image/gif' || source.size < 60_000) return full;
      const bitmap = await createImageBitmap(source);
      rememberSize(id, bitmap.width, bitmap.height);
      const scale = Math.min(1, 360 / Math.min(bitmap.width, bitmap.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bitmap.width * scale)); c.height = Math.max(1, Math.round(bitmap.height * scale));
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bitmap, 0, 0, c.width, c.height); bitmap.close?.();
      blob = await new Promise(done => c.toBlob(done, 'image/webp', .8));
      if (!blob) return full;
      void keep(id, blob, true);
    } catch {return full;}
  }
  const url = URL.createObjectURL(blob);
  thumbs.set(id, url);
  return url;
}

// ---------- Hook up elements carrying data-fid ----------
const seen = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {seen.unobserve(entry.target); void fill(entry.target);}
}, {rootMargin: '700px 0px'});
export function watchMedia(root) {
  for (const el of root.querySelectorAll('[data-fid]:not([data-bound])')) {
    el.dataset.bound = '';
    if (el.tagName === 'IMG') {
      const ready = blobs.get(el.dataset.fid);
      if (ready && !el.dataset.thumb) {show(el, ready); continue;}
    }
    seen.observe(el);
  }
}
function show(el, url) {
  const done = () => {
    el.classList.add('ready');
    if (!el.dataset.thumb) rememberSize(el.dataset.fid, el.naturalWidth, el.naturalHeight);
    el.closest('.media-cell,.wall-item')?.classList.remove('waiting');
  };
  el.src = url;
  if (el.complete && el.naturalWidth) done(); else el.addEventListener('load', done, {once: true});
}
async function fill(el) {
  const id = el.dataset.fid;
  try {
    if (el.tagName === 'IMG') return show(el, await (el.dataset.thumb ? thumbFor(id) : imageFor(id)));
    // Audio and video stream directly. A signed address can expire mid-session.
    let retried = 0;
    el.src = blobs.get(id) || await linkFor(id);
    el.addEventListener('error', async () => {
      if (retried++ > 2) return;
      const at = el.currentTime, playing = !el.paused;
      try {
        el.src = await linkFor(id, {fresh: true});
        el.addEventListener('loadedmetadata', () => {if (at) el.currentTime = at; if (playing) el.play().catch(() => {});}, {once: true});
      } catch {}
    });
  } catch {
    const cell = el.closest('.media-cell,.wall-item');
    if (!cell) return;
    cell.classList.remove('waiting');
    cell.classList.add('broken');
  }
}
export async function saveFile(id, name) {
  const a = document.createElement('a');
  a.href = blobs.get(id) || await linkFor(id, {fresh: true});
  a.download = name || 'file'; a.target = '_blank'; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
}
export const sourceFor = item => item.fid ? item.video ? (blobs.get(item.fid) ? Promise.resolve(blobs.get(item.fid)) : linkFor(item.fid)) : imageFor(item.fid) : Promise.resolve(item.src);

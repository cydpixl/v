// Service worker registration, install prompt, app badge and quiet updates.
let deferred = null, waiting = null, busy = () => false;
const listeners = new Set(), tell = () => listeners.forEach(fn => fn());
addEventListener('beforeinstallprompt', ev => {ev.preventDefault(); deferred = ev; tell();});
addEventListener('appinstalled', () => {deferred = null; tell();});

export const pwa = {
  canInstall: () => !!deferred,
  async install() {if (!deferred) return false; deferred.prompt(); const {outcome} = await deferred.userChoice.catch(() => ({})); deferred = null; tell(); return outcome === 'accepted';},
  onChange: fn => {listeners.add(fn); return () => listeners.delete(fn);},
  standalone: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  badge(count) {try {count ? navigator.setAppBadge?.(count) : navigator.clearAppBadge?.();} catch {}},
  updateReady: () => !!waiting,
  // Never swap versions under a call or an upload.
  update() {if (!waiting || busy()) return false; reloading = true; waiting.postMessage('SKIP_WAITING'); return true;}
};
let reloading = false;

export function registerPWA(options) {
  busy = options.busy;
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  let lastCheck = 0, offered = false;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {if (had && reloading) location.reload();});
  function offer() {
    if (!waiting || offered) return;
    if (busy()) return void setTimeout(offer, 30_000);
    // An untouched app in the background can simply move on by itself.
    if (document.hidden && !document.querySelector('#composer')?.value) return pwa.update();
    offered = true;
    options.toast('A new version of Vela is ready.', {action: {label: 'Update', run: () => {if (!pwa.update()) {offered = false; offer();}}}, timeout: 15_000});
  }
  const found = worker => {if (navigator.serviceWorker.controller) {waiting = worker; tell(); offer();}};
  const start = async () => {
    try {
      const registration = await navigator.serviceWorker.register(new URL('sw.js', document.baseURI), {updateViaCache: 'none'});
      if (registration.waiting) found(registration.waiting);
      registration.addEventListener('updatefound', () => {const w = registration.installing; w?.addEventListener('statechange', () => {if (w.state === 'installed') found(w);});});
      const check = () => {if (navigator.onLine && Date.now() - lastCheck > 900_000) {lastCheck = Date.now(); registration.update().catch(() => {});} if (waiting && document.hidden) {offered = false; offer();}};
      document.addEventListener('visibilitychange', check); addEventListener('online', check); check();
    } catch {}
  };
  if (document.readyState === 'complete') start(); else addEventListener('load', start, {once: true});
}

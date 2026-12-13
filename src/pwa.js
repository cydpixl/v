// Service worker registration, install prompt and app badge.
let deferred = null;
const listeners = new Set();
addEventListener('beforeinstallprompt', ev => {ev.preventDefault(); deferred = ev; listeners.forEach(fn => fn());});
addEventListener('appinstalled', () => {deferred = null; listeners.forEach(fn => fn());});

export const pwa = {
  canInstall: () => !!deferred,
  async install() {if (!deferred) return false; deferred.prompt(); const {outcome} = await deferred.userChoice.catch(() => ({})); deferred = null; listeners.forEach(fn => fn()); return outcome === 'accepted';},
  onChange: fn => listeners.add(fn),
  standalone: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  badge(count) {try {count ? navigator.setAppBadge?.(count) : navigator.clearAppBadge?.();} catch {}}
};

export function registerPWA({toast}) {
  if (!('serviceWorker' in navigator)) return;
  if (import.meta.env.DEV) {navigator.serviceWorker.getRegistrations().then(list => list.forEach(r => r.unregister())).catch(() => {}); return;}
  let lastCheck = 0;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) toast?.('Vela was updated.', {action: {label: 'Reload', run: () => location.reload()}, timeout: 12000});
  });
  const start = async () => {
    try {
      const registration = await navigator.serviceWorker.register(new URL('sw.js', document.baseURI), {updateViaCache: 'none'});
      const check = () => {if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - lastCheck > 900000) {lastCheck = Date.now(); registration.update().catch(() => {});}};
      document.addEventListener('visibilitychange', check);
      addEventListener('online', check);
      check();
    } catch {}
  };
  if (document.readyState === 'complete') start(); else addEventListener('load', start, {once: true});
}

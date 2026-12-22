import {isTouch} from './calls/device.js';

// Makes the installed app behave like a native one: it follows the keyboard,
// swipes back from the edge and swipes a message to reply.
export function bindMobile({back, reply, chatting}) {
  const html = document.documentElement, body = document.body, v = window.visualViewport;
  body.classList.toggle('touch', isTouch());
  body.classList.toggle('standalone', matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
  let queued = 0;
  function fit() {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(() => {
      // Pinch zoom also changes the visual viewport; only follow the keyboard.
      if (v && v.scale > 1.05) return;
      const h = v ? v.height : innerHeight, typing = document.activeElement?.matches('input,textarea,[contenteditable]');
      html.style.setProperty('--vvh', h + 'px');
      html.style.setProperty('--vvt', (v?.offsetTop || 0) + 'px');
      const open = !!typing && isTouch() && Math.max(innerHeight, html.clientHeight, screen.height * .7) - h > 120;
      if (body.classList.contains('kb-open') !== open) {
        body.classList.toggle('kb-open', open);
        const t = document.querySelector('#thread'); if (open && t) requestAnimationFrame(() => t.scrollTop = t.scrollHeight);
      }
    });
  }
  v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit);
  addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));
  document.addEventListener('focusin', () => setTimeout(fit, 60)); document.addEventListener('focusout', () => setTimeout(fit, 60));
  fit();

  let s = null;
  const main = () => document.querySelector('#main');
  addEventListener('touchstart', ev => {
    s = null;
    if (ev.touches.length !== 1 || !matchMedia('(max-width: 760px)').matches || document.querySelector('dialog[open],.menu,.lightbox,.picker')) return;
    const t = ev.touches[0], msg = ev.target.closest('.msg:not(.deleted):not(.pending)');
    if (ev.target.closest('.call-stage,.composer,video,audio,input,textarea,.media-tabs')) return;
    if (t.clientX < 26 && body.classList.contains('chat-open')) s = {kind: 'back', el: main()};
    else if (msg && chatting()) s = {kind: 'reply', el: msg, id: msg.dataset.id};
    if (s) Object.assign(s, {x: t.clientX, y: t.clientY, dx: 0, at: Date.now(), on: false});
  }, {passive: true});
  addEventListener('touchmove', ev => {
    if (!s) return;
    const t = ev.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > dx) {s = null; return;}
      if (dx < 10) return;
      s.on = true; s.el.style.transition = 'none'; if (s.kind === 'reply') s.el.classList.add('swiping');
    }
    if (ev.cancelable) ev.preventDefault();
    s.dx = Math.max(0, s.kind === 'back' ? dx : Math.min(76, dx * .55));
    s.el.style.transform = `translateX(${s.dx}px)`;
    if (s.kind === 'reply' && s.dx > 52 && !s.ready) {s.ready = true; navigator.vibrate?.(8);}
  }, {passive: false});
  const end = () => {
    if (!s) return;
    const g = s; s = null; if (!g.on) return;
    g.el.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; g.el.classList.remove('swiping');
    if (g.kind === 'back' && (g.dx > innerWidth * .32 || g.dx / (Date.now() - g.at) > .5)) {
      g.el.style.transform = 'translateX(100%)';
      setTimeout(() => {g.el.style.transition = 'none'; back(); g.el.style.transform = ''; requestAnimationFrame(() => g.el.style.transition = '');}, 200);
      return;
    }
    g.el.style.transform = ''; setTimeout(() => g.el.style.transition = '', 230);
    if (g.kind === 'reply' && g.dx > 52) reply(g.id);
  };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
}

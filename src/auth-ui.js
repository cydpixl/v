import {auth, persistAuthSession, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut} from './auth.js';
import {assetURL} from './config.js';
import {toast} from './ui/kit.js';
import {escape as e} from './util.js';

// Sign in, sign up, first profile and the "can't connect" screens.
const NAME = /^[a-z0-9_]{3,20}$/, RULE = 'Use a display name and a username of 3–20 letters, numbers or underscores.';
const ERRORS = {
  'auth/invalid-credential': 'That username or password is incorrect.', 'auth/wrong-password': 'That username or password is incorrect.', 'auth/user-not-found': 'That username or password is incorrect.',
  'auth/invalid-email': 'Enter a valid username or email.', 'auth/email-already-in-use': 'That username is taken. Sign in instead.', 'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.', 'auth/network-request-failed': 'Can’t reach sign-in. Check your connection.', 'auth/user-disabled': 'This account has been disabled.'
};
const logo = () => `<img class="auth-logo" src="${assetURL('vela-mark.svg')}" alt="">`;
const page = inner => `<main class="auth"><div class="auth-art" aria-hidden="true"><div class="orb a"></div><div class="orb b"></div></div>${inner}</main>`;
const lock = (form, on) => form.querySelectorAll('button,input').forEach(x => x.disabled = on);
let pending = null;
export const takePendingSignup = () => {const p = pending; pending = null; return p;};

export function splash(root) {root.innerHTML = `<div class="splash"><img src="${assetURL('vela-mark.svg')}" alt=""><div class="spinner"></div></div>`;}

export function authScreen(root, mode = 'login', error = '') {
  const signup = mode === 'signup';
  root.innerHTML = page(`<form class="auth-card" novalidate>${logo()}<h1>${signup ? 'Create your account' : 'Welcome back'}</h1><p class="muted">${signup ? 'Pick a name and username to get started.' : 'Sign in to keep chatting.'}</p>
    ${signup ? '<label class="field"><span>Display name</span><input name="name" autocomplete="name" maxlength="48"></label>' : ''}
    <label class="field"><span>${signup ? 'Username' : 'Username or email'}</span><input name="handle" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="100"></label>
    <label class="field"><span>Password</span><input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
    <p class="form-error" role="alert">${e(error)}</p><button class="btn primary block" type="submit">${signup ? 'Create account' : 'Sign in'}</button>
    <p class="auth-switch">${signup ? 'Already have an account?' : 'New to Vela?'} <button type="button" class="link" data-toggle>${signup ? 'Sign in' : 'Create an account'}</button></p>
    ${signup ? '' : '<button type="button" class="link subtle" data-reset>Forgot your password?</button>'}</form>`);
  const form = root.querySelector('form'), note = form.querySelector('.form-error'), submit = form.querySelector('[type=submit]');
  form.querySelector('[data-toggle]').onclick = () => authScreen(root, signup ? 'login' : 'signup');
  form.querySelector('[data-reset]')?.addEventListener('click', async () => {
    const v = form.handle.value.trim();
    if (!v.includes('@')) return note.textContent = 'Enter the email on your account to reset your password.';
    await sendPasswordResetEmail(auth, v).then(() => toast('Password reset email sent.', {tone: 'success'}), err => note.textContent = ERRORS[err.code] || err.message);
  });
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (submit.disabled) return;
    const handle = form.handle.value.trim().toLowerCase(), password = form.password.value, name = form.name?.value?.trim() || '';
    note.textContent = '';
    if (!handle || !password) return note.textContent = signup ? 'Choose a username and password.' : 'Enter your username and password.';
    if (signup && (!name || !NAME.test(handle))) return note.textContent = RULE;
    if (signup && password.length < 6) return note.textContent = ERRORS['auth/weak-password'];
    lock(form, true); submit.textContent = signup ? 'Creating account…' : 'Signing in…';
    pending = signup ? {name, handle} : null;
    // A stalled connection should never leave someone looking at a dead button.
    const slow = setTimeout(() => {note.textContent = 'Still working. Your connection may be slow.';}, 8000);
    const stuck = setTimeout(() => {note.innerHTML = 'This is taking too long. <button type="button" class="link">Reload and try again</button>'; note.querySelector('button').onclick = () => location.reload();}, 22_000);
    try {
      void Promise.resolve(persistAuthSession()).catch(() => {});
      await (signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, handle.includes('@') ? handle : handle + '@users.connections.invalid', password);
    } catch (err) {
      pending = null; note.textContent = ERRORS[err.code] || err.message || 'Could not sign in. Try again.';
      lock(form, false); submit.textContent = signup ? 'Create account' : 'Sign in';
    } finally {clearTimeout(slow); clearTimeout(stuck);}
  };
  if (matchMedia('(hover: hover)').matches) form.elements[0].focus();
}

export function profileSetup(root, {values = {}, error = '', onSubmit}) {
  root.innerHTML = page(`<form class="auth-card" novalidate>${logo()}<h1>Finish your profile</h1><p class="muted">Choose how friends will find you.</p><label class="field"><span>Display name</span><input name="name" maxlength="48" value="${e(values.name || '')}"></label><label class="field"><span>Username</span><input name="handle" maxlength="20" autocapitalize="none" spellcheck="false" value="${e(values.handle || '')}"></label><p class="form-error" role="alert">${e(error)}</p><button class="btn primary block">Continue</button><button type="button" class="link subtle" data-out>Use another account</button></form>`);
  const form = root.querySelector('form');
  form.querySelector('[data-out]').onclick = () => signOut(auth);
  form.onsubmit = ev => {
    ev.preventDefault();
    const name = form.name.value.trim(), handle = form.handle.value.trim().toLowerCase();
    if (!name || !NAME.test(handle)) return form.querySelector('.form-error').textContent = RULE;
    lock(form, true); onSubmit({name, handle});
  };
}

export function unreachable(root, message, retry = () => location.reload()) {
  const on = navigator.onLine;
  root.innerHTML = page(`<div class="auth-card">${logo()}<h1>${on ? 'Can’t connect' : 'You’re offline'}</h1><p class="muted">${e(on ? message : 'Reconnect to load your conversations.')}</p><button class="btn primary block" data-retry>Try again</button><button class="link subtle" data-out>Use another account</button></div>`);
  root.querySelector('[data-retry]').onclick = retry;
  root.querySelector('[data-out]').onclick = () => signOut(auth);
}

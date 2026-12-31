import { firebaseConfig } from './firebase-config.js';

import { initWallet, loadWallet, clearWallet } from './wallet.js';
import { loadNumbers, clearNumbers } from './numbers.js';

const $ = id => document.getElementById(id);
const say = message => { const target = $('note'); if (target) target.textContent = message; };
const messages = {
  'auth/email-already-in-use': 'That email already has an account. Log in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/weak-password': 'Use at least 8 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a little and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was closed.',
  'auth/unauthorized-domain': 'This web address is not yet allowed in Firebase.',
  'auth/web-storage-unsupported': 'This browser is blocking sign-in storage. Please allow website data for this site and try again.',
  'auth/cancelled-popup-request': 'Another Google sign-in window is already open. Close it and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
  'auth/operation-not-supported-in-this-environment': 'Google sign-in is not supported in this browser mode. Open the site in Safari or Chrome and try again.'
};
const buttons = ['go', 'google', 'forgot'].map($);
let authApi, auth;

async function api(path, token, body = {}) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
    credentials: 'same-origin'
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}

async function establishSession(user) {
  const token = await user.getIdToken(true);
  await api('/api/auth/session/login', token);
  window.signedIn = true;
  window.emailVerified = true;
  location.hash = 'dashboard';
  showVerification(user);
  await loadWallet();
  loadNumbers();
}

function showVerification(user) {
  $('verifyText').textContent = user.emailVerified ? 'Email verified' : 'Email not verified';
  $('verifyHelp').textContent = user.email || '';
}

// After a refresh or a return from Paystack, reopen the dashboard.
async function restore(user) {
  const returning = new URLSearchParams(location.search).has('reference');
  try {
    if (user) {
      const me = await fetch('/api/auth/session/me', { credentials: 'same-origin' });
      if (me.status === 401) await api('/api/auth/session/login', await user.getIdToken(true));
      else if (!me.ok) throw new Error('Could not load your account.');
      window.signedIn = true;
      if (returning || ['', '#login', '#signup'].includes(location.hash)) history.replaceState(null, '', location.search + '#dashboard');
      showVerification(user);
      await loadWallet();
  loadNumbers();
    }
  } catch (error) { say(error.message); }
  window.authReady = true;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

if (!firebaseConfig.apiKey) {
  buttons.forEach(button => button.onclick = () => say('Sign-in is not connected yet.'));
} else {
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const appApi = await import(base + 'firebase-app.js');
  authApi = await import(base + 'firebase-auth.js');
  auth = authApi.getAuth(appApi.initializeApp(firebaseConfig));
  // Use durable browser persistence so sign-in state survives iOS tab/app switching.
  // Google auth stays popup-based; do not use redirect flow in storage-partitioned browsers.
  await authApi.setPersistence(auth, authApi.browserLocalPersistence);

  initWallet(authApi, auth);

  const run = async task => {
    buttons.forEach(button => button.disabled = true);
    say('Please wait…');
    try { await task(); }
    catch (error) { say(messages[error.code] || error.message || 'Something went wrong. Try again.'); }
    finally { buttons.forEach(button => button.disabled = false); }
  };

  $('go').onclick = () => run(async () => {
    const email = $('em').value.trim();
    const password = $('pw').value;
    const signup = location.hash === '#signup';
    if (!email || !password) return say('Enter your email address and password.');
    if (signup) {
      const name = $('fullName').value.trim();
      if (!name) return say('Enter your full name.');
      if (password.length < 8) return say('Use at least 8 characters.');
      const credential = await authApi.createUserWithEmailAndPassword(auth, email, password);
      await authApi.updateProfile(credential.user, { displayName: name });
      await establishSession(credential.user);
      return;
    }
    const credential = await authApi.signInWithEmailAndPassword(auth, email, password);
    await establishSession(credential.user);
  });

  $('google').onclick = () => run(async () => {
    const provider = new authApi.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await authApi.signInWithPopup(auth, provider);
    await establishSession(credential.user);
  });

  $('forgot').onclick = () => run(async () => {
    const email = $('em').value.trim();
    if (!email) return say('Enter your email address first.');
    await authApi.sendPasswordResetEmail(auth, email);
    say('If that email has an account, a password reset link is on its way.');
  });

  $('out').onclick = () => run(async () => {
    await fetch('/api/auth/session/logout', { method: 'POST', credentials: 'same-origin' });
    await authApi.signOut(auth);
    clearWallet();
    clearNumbers();
    window.signedIn = false;
    window.emailVerified = false;
    location.hash = 'login';
  });

  const setTheme = theme => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('ayodeezy-theme', theme); } catch {}
  };
  try {
    const saved = localStorage.getItem('ayodeezy-theme');
    if (saved === 'light' || saved === 'dark') setTheme(saved);
  } catch {}
  const toggleTheme = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  $('themeToggle').onclick = toggleTheme;
  $('themeToggle2').onclick = toggleTheme;

  let first = true;
  authApi.onAuthStateChanged(auth, user => {
    if (first) { first = false; restore(user); }
    if (user) {
      $('who').textContent = user.email || 'Email not available';
      $('sideEmail').textContent = user.email || 'Your account';
      const initial = (user.email || 'A').trim().charAt(0).toUpperCase();
      $('avatarInitial').textContent = initial;
      $('topInitial').textContent = initial;
      $('pw').value = '';
    }
  });
}

import { firebaseConfig } from './firebase-config.js';

const $ = id => document.getElementById(id);
const say = text => { $('note').textContent = text; };
const messages = {
  'auth/email-already-in-use': 'That email already has an account. Log in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/weak-password': 'Use at least 8 characters.',
  'auth/too-many-requests': 'Too many tries. Wait a little and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was closed.',
  'auth/unauthorized-domain': 'This web address is not yet allowed in Firebase.'
};
const buttons = ['go', 'google', 'forgot', 'resend', 'verifyCode'].map($);
let pendingVerification = false;
let authApi, auth;

function showCode(show) {
  pendingVerification = show;
  $('codeWrap').classList.toggle('hide', !show);
  $('verifyCode').classList.toggle('hide', !show);
  $('resend').classList.toggle('hide', !show);
  $('go').classList.toggle('hide', show);
  $('google').classList.toggle('hide', show);
  $('forgot').classList.toggle('hide', show);
}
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
}
async function requestCode(user) {
  await api('/api/auth/verification/request', await user.getIdToken(true));
  showCode(true);
  say('We sent a six-digit code to your email. It expires in 10 minutes.');
}

if (!firebaseConfig.apiKey) {
  buttons.forEach(b => b.onclick = () => say('Sign-in is not connected yet.'));
} else {
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const { initializeApp } = await import(base + 'firebase-app.js');
  authApi = await import(base + 'firebase-auth.js');
  auth = authApi.getAuth(authApi.initializeApp(firebaseConfig));

  const run = async task => {
    buttons.forEach(b => b.disabled = true);
    say('Please wait…');
    try { await task(); }
    catch (e) { say(messages[e.code] || e.message || 'Something went wrong. Try again.'); }
    finally { buttons.forEach(b => b.disabled = false); }
  };

  $('go').onclick = () => run(async () => {
    const email = $('em').value.trim(), password = $('pw').value;
    if (!email || !password) return say('Enter your email address and password.');
    if (location.hash === '#signup') {
      if (password.length < 8) return say('Use at least 8 characters.');
      const credential = await authApi.createUserWithEmailAndPassword(auth, email, password);
      await requestCode(credential.user);
      $('pw').value = '';
      return;
    }
    const credential = await authApi.signInWithEmailAndPassword(auth, email, password);
    if (!credential.user.emailVerified) {
      await requestCode(credential.user);
      return;
    }
    await establishSession(credential.user);
  });

  $('verifyCode').onclick = () => run(async () => {
    const code = $('emailCode').value.trim();
    if (!/^\d{6}$/.test(code)) return say('Enter the six-digit code from your email.');
    const user = auth.currentUser;
    if (!user) return say('Please log in again to verify your email.');
    await api('/api/auth/verification/confirm', await user.getIdToken(true), { code });
    await user.reload();
    await establishSession(auth.currentUser);
  });

  $('google').onclick = () => run(async () => {
    const credential = await authApi.signInWithPopup(auth, new authApi.GoogleAuthProvider());
    if (!credential.user.emailVerified) {
      await requestCode(credential.user);
      return;
    }
    await establishSession(credential.user);
  });

  $('resend').onclick = () => run(async () => {
    const user = auth.currentUser;
    if (!user) return say('Please log in again before requesting another code.');
    await requestCode(user);
  });

  $('forgot').onclick = () => run(async () => {
    const email = $('em').value.trim();
    if (!email) return say('Enter your email address first.');
    await authApi.sendPasswordResetEmail(auth, email);
    say('If that email has an account, a reset link is on its way.');
  });

  $('out').onclick = () => run(async () => {
    await fetch('/api/auth/session/logout', { method: 'POST', credentials: 'same-origin' });
    await authApi.signOut(auth);
    window.signedIn = false;
    window.emailVerified = false;
    showCode(false);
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

  authApi.onAuthStateChanged(auth, async user => {
    window.signedIn = false;
    window.emailVerified = !!user?.emailVerified;
    if (user?.emailVerified) {
      $('who').textContent = user.email || 'Email not available';
      $('sideEmail').textContent = user.email || 'Your account';
      const initial = (user.email || 'A').trim().charAt(0).toUpperCase();
      $('avatarInitial').textContent = initial;
      $('topInitial').textContent = initial;
      $('verifyDot').className = 'verify-dot good';
      $('verifyText').textContent = 'Email verified';
      $('verifyHelp').textContent = 'Your email address has been confirmed.';
      $('pw').value = '';
      if (['#login', '#signup', '#dashboard'].includes(location.hash)) {
        try { await establishSession(user); }
        catch (error) { say(error.message || 'Could not create a secure session.'); }
      }
    } else {
      $('verifyDot').className = 'verify-dot bad';
      $('verifyText').textContent = 'Email not verified';
      $('verifyHelp').textContent = 'Verify your email address before opening the dashboard.';
      if (user && location.hash === '#dashboard') location.hash = 'login';
    }
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

import { firebaseConfig } from './firebase-config.js';

const $ = id => document.getElementById(id);
const say = message => { const target = $('note'); if (target) target.textContent = message; };
const messages = {
  'auth/email-already-in-use': 'That email already has an account. Log in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/weak-password': 'Use at least 8 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a little and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was closed.',
  'auth/unauthorized-domain': 'This web address is not yet allowed in Firebase.'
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
}

if (!firebaseConfig.apiKey) {
  buttons.forEach(button => button.onclick = () => say('Sign-in is not connected yet.'));
} else {
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const appApi = await import(base + 'firebase-app.js');
  authApi = await import(base + 'firebase-auth.js');
  auth = authApi.getAuth(appApi.initializeApp(firebaseConfig));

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
    const credential = await authApi.signInWithPopup(auth, new authApi.GoogleAuthProvider());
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

  authApi.onAuthStateChanged(auth, user => {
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

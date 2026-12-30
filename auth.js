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
const buttons = ['go', 'google', 'forgot'].map($);

if (!firebaseConfig.apiKey) {
  buttons.forEach(b => b.onclick = () => say('Sign-in is not connected yet.'));
} else {
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const { initializeApp } = await import(base + 'firebase-app.js');
  const A = await import(base + 'firebase-auth.js');
  const auth = A.getAuth(initializeApp(firebaseConfig));
  const run = async task => {
    buttons.forEach(b => b.disabled = true);
    say('Please wait…');
    try { await task(); } catch (e) { say(messages[e.code] || 'Something went wrong. Try again.'); }
    buttons.forEach(b => b.disabled = false);
  };

  $('go').onclick = () => run(async () => {
    const email = $('em').value.trim(), password = $('pw').value;
    if (location.hash === '#signup') {
      if (password.length < 8) return say('Use at least 8 characters.');
      await A.createUserWithEmailAndPassword(auth, email, password);
    } else {
      await A.signInWithEmailAndPassword(auth, email, password);
    }
  });
  $('google').onclick = () => run(() => A.signInWithPopup(auth, new A.GoogleAuthProvider()));
  $('forgot').onclick = () => run(async () => {
    await A.sendPasswordResetEmail(auth, $('em').value.trim());
    say('If that email has an account, a reset link is on its way.');
  });
  $('out').onclick = () => A.signOut(auth).then(() => { location.hash = 'login'; });

  A.onAuthStateChanged(auth, user => {
    window.signedIn = !!user;
    if (user) {
      $('who').textContent = user.email;
      $('pw').value = '';
      say('');
      if (['#login', '#signup'].includes(location.hash)) location.hash = 'dashboard';
    }
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

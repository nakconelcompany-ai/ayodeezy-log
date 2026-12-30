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
const buttons = ['go', 'google', 'forgot', 'resend'].map($);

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
    if (!email || !password) return say('Enter your email address and password.');
    if (location.hash === '#signup') {
      if (password.length < 8) return say('Use at least 8 characters.');
      const credential = await A.createUserWithEmailAndPassword(auth, email, password);
      await A.sendEmailVerification(credential.user);
      await A.signOut(auth);
      $('pw').value = '';
      location.hash = 'login';
      say('Your account has been created. Check your inbox for the verification link, then log in.');
      return;
    }

    const credential = await A.signInWithEmailAndPassword(auth, email, password);
    if (!credential.user.emailVerified) {
      await A.sendEmailVerification(credential.user);
      await A.signOut(auth);
      $('pw').value = '';
      say('Your email is not verified yet. We have sent a verification link. Open it, then log in again.');
      return;
    }
    window.signedIn = true;
    window.emailVerified = true;
    location.hash = 'dashboard';
  });

  $('google').onclick = () => run(async () => {
    const credential = await A.signInWithPopup(auth, new A.GoogleAuthProvider());
    if (!credential.user.emailVerified) {
      await A.sendEmailVerification(credential.user);
      await A.signOut(auth);
      say('Please verify your email using the link we sent before entering the dashboard.');
      return;
    }
    window.signedIn = true;
    window.emailVerified = true;
    location.hash = 'dashboard';
  });

  $('resend').onclick = () => run(async () => {
    const email = $('em').value.trim(), password = $('pw').value;
    if (!email || !password) return say('Enter your email and password so we can confirm it is your account.');
    const credential = await A.signInWithEmailAndPassword(auth, email, password);
    if (credential.user.emailVerified) {
      await A.signOut(auth);
      return say('This email is already verified. You can log in now.');
    }
    await A.sendEmailVerification(credential.user);
    await A.signOut(auth);
    $('pw').value = '';
    say('A new verification link has been sent. Check your inbox and spam folder.');
  });

  $('forgot').onclick = () => run(async () => {
    const email = $('em').value.trim();
    if (!email) return say('Enter your email address first.');
    await A.sendPasswordResetEmail(auth, email);
    say('If that email has an account, a reset link is on its way.');
  });

  $('out').onclick = () => A.signOut(auth).then(() => {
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

  A.onAuthStateChanged(auth, user => {
    window.signedIn = !!user && !!user.emailVerified;
    window.emailVerified = !!user && !!user.emailVerified;
    if (user && user.emailVerified) {
      $('who').textContent = user.email || 'Email not available';
      $('sideEmail').textContent = user.email || 'Your account';
      const initial = (user.email || 'A').trim().charAt(0).toUpperCase();
      $('avatarInitial').textContent = initial;
      $('topInitial').textContent = initial;
      $('verifyDot').className = 'verify-dot good';
      $('verifyText').textContent = 'Email verified';
      $('verifyHelp').textContent = 'Your email address has been confirmed.';
      $('pw').value = '';
      if (['#login', '#signup'].includes(location.hash)) location.hash = 'dashboard';
    } else {
      $('verifyDot').className = 'verify-dot bad';
      $('verifyText').textContent = 'Email not verified';
      $('verifyHelp').textContent = 'Verify your email address before opening the dashboard.';
      if (user) {
        A.signOut(auth);
        say('Please verify your email address before logging in.');
      }
    }
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

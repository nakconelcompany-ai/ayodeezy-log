const $ = id => document.getElementById(id);
const naira = kobo => '₦' + (kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 });
let hasPin = false, resetting = false, authApi, auth;

export function initWallet(api, instance) { authApi = api; auth = instance; }
const usesPassword = () => auth.currentUser.providerData.some(p => p.providerId === 'password');

async function call(path, body) {
  const response = await fetch(path, body && {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}

function showPin() {
  $('currentPinRow').hidden = !hasPin || resetting;
  $('resetRow').hidden = !resetting || !usesPassword();
  $('pinForgot').hidden = !hasPin;
  $('pinForgot').textContent = resetting ? 'Cancel' : 'Forgot PIN?';
  $('pinSave').textContent = resetting ? 'Reset PIN' : hasPin ? 'Change PIN' : 'Set PIN';
}

export async function loadWallet() {
  try {
    const reference = new URLSearchParams(location.search).get('reference');
    if (reference) {
      const result = await call('/api/wallet/verify', { reference });
      $('walletNote').textContent = result.paid ? 'Payment received.' : 'Payment not completed yet.';
      history.replaceState(null, '', location.pathname + '#dashboard');
    }
    const data = await call('/api/wallet/balance');
    $('balance').textContent = naira(data.balanceKobo);
    hasPin = data.hasPin;
    showPin();
  } catch (error) { $('walletNote').textContent = error.message; }
}

export function clearWallet() {
  resetting = false;
  $('balance').textContent = '—';
  ['resetPassword', 'currentPin', 'newPin', 'newPin2'].forEach(id => $(id).value = '');
  $('walletNote').textContent = $('pinNote').textContent = '';
}

$('fundBtn').onclick = async () => {
  $('fundBtn').disabled = true;
  $('walletNote').textContent = 'Opening Paystack…';
  try { location.assign((await call('/api/wallet/fund', { amount: Number($('amount').value) })).url); }
  catch (error) { $('walletNote').textContent = error.message; }
  $('fundBtn').disabled = false;
};

async function reset(pin) {
  const user = auth.currentUser;
  try {
    if (usesPassword()) {
      await authApi.reauthenticateWithCredential(user, authApi.EmailAuthProvider.credential(user.email, $('resetPassword').value));
    } else {
      await authApi.reauthenticateWithPopup(user, new authApi.GoogleAuthProvider());
    }
  } catch { throw new Error('We could not confirm it is you. Check your password or Google account.'); }
  const response = await fetch('/api/pin/reset', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken(true) },
    body: JSON.stringify({ pin })
  });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not reset the PIN.');
}

$('pinForgot').onclick = () => { resetting = !resetting; $('pinNote').textContent = ''; showPin(); };

$('pinSave').onclick = async () => {
  const pin = $('newPin').value;
  if (!/^\d{4}$/.test(pin)) return void ($('pinNote').textContent = 'Use exactly 4 digits.');
  if (pin !== $('newPin2').value) return void ($('pinNote').textContent = 'The two PINs do not match.');
  try {
    if (resetting) await reset(pin);
    else await call('/api/pin', { pin, currentPin: $('currentPin').value });
    hasPin = true;
    resetting = false;
    showPin();
    $('pinNote').textContent = 'PIN saved.';
    ['resetPassword', 'currentPin', 'newPin', 'newPin2'].forEach(id => $(id).value = '');
  } catch (error) { $('pinNote').textContent = error.message; }
};

const $ = id => document.getElementById(id);
const naira = kobo => '₦' + (kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 });
let hasPin = false;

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
  $('currentPinRow').hidden = !hasPin;
  $('pinSave').textContent = hasPin ? 'Change PIN' : 'Set PIN';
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
  $('balance').textContent = '—';
  $('walletNote').textContent = $('pinNote').textContent = '';
}

$('fundBtn').onclick = async () => {
  $('fundBtn').disabled = true;
  $('walletNote').textContent = 'Opening Paystack…';
  try { location.assign((await call('/api/wallet/fund', { amount: Number($('amount').value) })).url); }
  catch (error) { $('walletNote').textContent = error.message; }
  $('fundBtn').disabled = false;
};

$('pinSave').onclick = async () => {
  if ($('newPin').value !== $('newPin2').value) return void ($('pinNote').textContent = 'The two PINs do not match.');
  try {
    await call('/api/pin', { pin: $('newPin').value, currentPin: $('currentPin').value });
    hasPin = true;
    showPin();
    $('pinNote').textContent = 'PIN saved.';
    ['currentPin', 'newPin', 'newPin2'].forEach(id => $(id).value = '');
  } catch (error) { $('pinNote').textContent = error.message; }
};

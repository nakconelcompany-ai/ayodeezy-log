import { loadWallet } from './wallet.js';

const $ = id => document.getElementById(id);
const names = { usa: 'United States', england: 'United Kingdom', canada: 'Canada', nigeria: 'Nigeria', germany: 'Germany', france: 'France' };
const naira = kobo => '₦' + (kobo / 100).toLocaleString('en-NG');
let timer;

async function call(url, body) {
  const response = await fetch(url, body && {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}

function make(tag, text, onclick) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (onclick) { element.type = 'button'; element.className = 'preference-btn'; element.onclick = onclick; }
  return element;
}

async function send(body, button) {
  button.disabled = true;
  $('numberNote').textContent = 'Please wait…';
  try { showOrders((await call('/api/numbers', body)).orders); $('numberNote').textContent = ''; }
  catch (error) { $('numberNote').textContent = error.message; await refresh(); }
  button.disabled = false;
  await loadWallet();
}

async function loadStock() {
  $('offers').replaceChildren();
  const product = $('product').value;
  try {
    const { offers } = await call('/api/numbers?product=' + product);
    if (!offers.length) $('offers').append(make('p', 'Out of stock.'));
    for (const offer of offers) {
      const row = make('p', `${names[offer.country]}: ${naira(offer.priceKobo)} (${offer.count} in stock) `);
      row.append(make('button', 'Buy', event => send({ product, country: offer.country, priceKobo: offer.priceKobo, pin: $('buyPin').value }, event.target)));
      $('offers').append(row);
    }
  } catch (error) { $('offers').append(make('p', error.message)); }
}

function showOrders(list) {
  $('orders').replaceChildren(...list.map(order => {
    const row = make('p', `${order.product}, ${names[order.country]}: ${order.phone || ''} `);
    row.append(make('b', order.code ? 'Code: ' + order.code
      : order.status === 'waiting' ? 'Waiting for code… '
      : order.status === 'refunded' ? 'Refunded' : 'Being checked'));
    if (order.status === 'waiting') row.append(make('button', 'Cancel', event => send({ action: 'cancel', id: order.id }, event.target)));
    return row;
  }));
  clearTimeout(timer);
  if (list.some(order => order.status === 'waiting')) timer = setTimeout(async () => { await refresh(); await loadWallet(); }, 6000);
}

async function refresh() {
  try { showOrders((await call('/api/numbers')).orders); }
  catch (error) { $('numberNote').textContent = error.message; }
}

export function loadNumbers() { loadStock(); refresh(); }
export function clearNumbers() {
  clearTimeout(timer);
  ['offers', 'orders'].forEach(id => $(id).replaceChildren());
  $('buyPin').value = $('numberNote').textContent = '';
}
$('product').onchange = loadStock;

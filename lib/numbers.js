import { fail } from "./money.js";
import { checkPin } from "./pin.js";

export const PRODUCTS = ["whatsapp", "telegram", "instagram", "facebook", "tiktok"];
export const COUNTRIES = ["usa", "england", "canada", "nigeria", "germany", "france"];

export async function fivesim(path) {
  const guest = path.startsWith("/guest/");
  const key = process.env.FIVESIM_API_KEY;
  if (!guest && !key) throw fail(503, "Numbers are not switched on yet.");
  const response = await fetch("https://5sim.net/v1" + path, {
    headers: { Accept: "application/json", ...(guest ? {} : { Authorization: "Bearer " + key }) },
    signal: AbortSignal.timeout(8000)
  });
  const text = await response.text();
  try {
    if (response.ok) return JSON.parse(text);
  } catch {}
  // 5sim answered and refused, so nothing was bought.
  console.error("5sim:", response.status, text.slice(0, 200));
  throw Object.assign(fail(502, "That number is not available right now."), { refused: response.status < 500 });
}

export function sellPriceKobo(cost) {
  const rate = Number(process.env.FIVESIM_TO_NAIRA);
  const markup = Number(process.env.PRICE_MARKUP || 2);
  if (!(rate > 0) || !(markup >= 1)) throw fail(503, "Prices are not set up yet.");
  return Math.ceil((cost * rate * markup) / 10) * 1000; // rounded up to ₦10
}

export async function stock(provider, product) {
  if (!PRODUCTS.includes(product)) throw fail(400, "Unknown app.");
  const data = (await provider("/guest/prices?product=" + product))?.[product] || {};
  return COUNTRIES.flatMap(country => {
    const all = Object.entries(data[country] || {}).filter(([, o]) => o.count > 0 && o.cost > 0);
    const good = all.filter(([, o]) => o.rate >= 20);
    const [best] = (good.length ? good : all).sort((a, b) => a[1].cost - b[1].cost);
    if (!best) return [];
    return [{ country, operator: best[0], cost: best[1].cost, count: best[1].count, priceKobo: sellPriceKobo(best[1].cost) }];
  });
}

// One refund per order, however many times this runs.
export async function refund(db, id) {
  await db`INSERT INTO ledger (firebase_uid, amount_kobo, kind, reference)
    SELECT firebase_uid, price_kobo, 'refund', 'refund-' || id FROM orders WHERE id = ${id} AND code IS NULL
    ON CONFLICT (reference) DO NOTHING`;
  await db`UPDATE orders SET status = 'refunded' WHERE id = ${id} AND code IS NULL`;
}

export async function buy(db, provider, uid, { product, country, pin, priceKobo }) {
  await checkPin(db, uid, pin);
  const offer = (await stock(provider, product)).find(o => o.country === country);
  if (!offer) throw fail(409, "Out of stock.");
  if (offer.priceKobo > priceKobo) throw fail(409, "The price changed. Check the new price.");
  const [order] = await db`INSERT INTO orders (firebase_uid, product, country, price_kobo)
    VALUES (${uid}, ${product}, ${country}, ${offer.priceKobo}) RETURNING id`;
  // The lock stops two quick taps spending the same money.
  const [, paid] = await db.transaction([
    db`SELECT pg_advisory_xact_lock(hashtext(${uid}))`,
    db`INSERT INTO ledger (firebase_uid, amount_kobo, kind, reference)
      SELECT ${uid}, ${-offer.priceKobo}, 'purchase', ${"order-" + order.id}
      WHERE (SELECT COALESCE(SUM(amount_kobo), 0) FROM ledger WHERE firebase_uid = ${uid}) >= ${offer.priceKobo}
      RETURNING id`
  ]);
  if (!paid.length) {
    await db`DELETE FROM orders WHERE id = ${order.id}`;
    throw fail(402, "Not enough money in your wallet.");
  }
  let bought;
  try {
    bought = await provider(`/user/buy/activation/${country}/${offer.operator}/${product}`);
  } catch (error) {
    if (error.refused || error.status === 503) await refund(db, order.id);
    else await db`UPDATE orders SET status = 'review' WHERE id = ${order.id}`; // outcome unknown
    throw error;
  }
  await db`UPDATE orders SET provider_id = ${bought.id}, phone = ${bought.phone}, expires_at = ${bought.expires}, status = 'waiting' WHERE id = ${order.id}`;
}

async function settle(db, provider, order, data) {
  const sms = data.sms?.[0];
  if (sms) {
    const code = sms.code || sms.text;
    await db`UPDATE orders SET code = ${code}, status = 'received' WHERE id = ${order.id} AND status = 'waiting'`;
    await provider("/user/finish/" + order.provider_id).catch(() => {});
  } else if (["CANCELED", "TIMEOUT", "BANNED"].includes(data.status)) {
    await refund(db, order.id);
  }
}

export async function cancel(db, provider, uid, id) {
  const [order] = await db`SELECT id, provider_id FROM orders WHERE id = ${id} AND firebase_uid = ${uid} AND status = 'waiting'`;
  if (!order) throw fail(404, "No waiting order found.");
  await settle(db, provider, order, await provider("/user/cancel/" + order.provider_id));
}

export async function orders(db, provider, uid) {
  const waiting = await db`SELECT id, provider_id, expires_at FROM orders WHERE firebase_uid = ${uid} AND status = 'waiting' ORDER BY id LIMIT 5`;
  for (const order of waiting) {
    try {
      let data = await provider("/user/check/" + order.provider_id);
      if (data.status === "PENDING" && !data.sms?.length && new Date(order.expires_at) < new Date()) {
        data = await provider("/user/cancel/" + order.provider_id);
      }
      await settle(db, provider, order, data);
    } catch (error) { console.error("Order check:", order.id, error.message); }
  }
  return db`SELECT id, product, country, price_kobo, phone, code, status, expires_at FROM orders WHERE firebase_uid = ${uid} ORDER BY id DESC LIMIT 10`;
}

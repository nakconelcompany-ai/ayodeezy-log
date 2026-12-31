import { createHmac, timingSafeEqual } from "node:crypto";

export const fail = (status, message) => Object.assign(new Error(message), { status });

export async function paystack(path, body) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw fail(503, "Wallet funding is not switched on yet.");
  const response = await fetch("https://api.paystack.co" + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: body && JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.status) {
    console.error("Paystack error:", response.status, data.message);
    throw fail(502, "Payment service error. Please try again.");
  }
  return data.data;
}

export function validSignature(raw, signature, key) {
  const expected = createHmac("sha512", key).update(raw).digest("hex");
  return typeof signature === "string" && signature.length === expected.length &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// Credits a successful payment once, however many times it is reported.
export async function credit(db, tx) {
  if (tx?.status !== "success" || tx.currency !== "NGN") return false;
  const rows = await db`INSERT INTO ledger (firebase_uid, amount_kobo, kind, reference)
    SELECT firebase_uid, amount_kobo, 'funding', reference FROM payments
    WHERE reference = ${tx.reference} AND amount_kobo = ${tx.amount}
    ON CONFLICT (reference) DO NOTHING RETURNING id`;
  return rows.length === 1;
}

export async function balanceKobo(db, uid) {
  const [row] = await db`SELECT COALESCE(SUM(amount_kobo), 0) AS total FROM ledger WHERE firebase_uid = ${uid}`;
  return Number(row.total);
}

import { randomUUID } from "node:crypto";
import { verifySession, sql, json, method, errorResponse } from "../../lib/server.js";
import { paystack, fail } from "../../lib/money.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const user = await verifySession(req);
    const naira = Number(req.body?.amount);
    if (!Number.isInteger(naira) || naira < 100 || naira > 500000) throw fail(400, "Enter a whole amount from ₦100 to ₦500,000.");
    const reference = "ay-" + randomUUID();
    const db = sql();
    await db`INSERT INTO payments (reference, firebase_uid, amount_kobo) VALUES (${reference}, ${user.uid}, ${naira * 100})`;
    const data = await paystack("/transaction/initialize", {
      email: user.email, amount: naira * 100, currency: "NGN", reference,
      callback_url: `https://${req.headers.host}/`
    });
    return json(res, 200, { url: data.authorization_url });
  } catch (error) { return errorResponse(res, error); }
}

import { verifySession, sql, json, method, errorResponse } from "../../lib/server.js";
import { paystack, credit, balanceKobo, fail } from "../../lib/money.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const user = await verifySession(req);
    const reference = String(req.body?.reference || "");
    const db = sql();
    const own = await db`SELECT 1 FROM payments WHERE reference = ${reference} AND firebase_uid = ${user.uid}`;
    if (!own.length) throw fail(404, "Payment not found.");
    const tx = await paystack("/transaction/verify/" + encodeURIComponent(reference));
    await credit(db, tx);
    return json(res, 200, { paid: tx.status === "success", balanceKobo: await balanceKobo(db, user.uid) });
  } catch (error) { return errorResponse(res, error); }
}

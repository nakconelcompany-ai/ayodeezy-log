import { verifySession, sql, json, method, errorResponse } from "../../lib/server.js";
import { balanceKobo } from "../../lib/money.js";
import { hasPin } from "../../lib/pin.js";

export default async function handler(req, res) {
  if (!method(req, res, "GET")) return;
  try {
    const user = await verifySession(req);
    const db = sql();
    return json(res, 200, { balanceKobo: await balanceKobo(db, user.uid), hasPin: await hasPin(db, user.uid) });
  } catch (error) { return errorResponse(res, error); }
}

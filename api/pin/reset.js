import { verifySession, verifyIdToken, sql, json, method, errorResponse } from "../../lib/server.js";
import { resetPin } from "../../lib/pin.js";
import { fail } from "../../lib/money.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const session = await verifySession(req);
    const fresh = await verifyIdToken(req);
    // The user must have entered their password or Google account in the last 5 minutes.
    if (fresh.uid !== session.uid || Date.now() / 1000 - fresh.auth_time > 300) {
      throw fail(403, "Confirm your sign-in again to reset the PIN.");
    }
    await resetPin(sql(), session.uid, req.body?.pin);
    return json(res, 200, { ok: true });
  } catch (error) { return errorResponse(res, error); }
}

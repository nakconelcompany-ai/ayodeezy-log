import { verifySession, sql, json, errorResponse } from "../../lib/server.js";
import { savePin } from "../../lib/pin.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  try {
    const user = await verifySession(req);
    const { pin, currentPin } = req.body || {};
    await savePin(sql(), user.uid, pin, currentPin);
    return json(res, 200, { ok: true });
  } catch (error) { return errorResponse(res, error); }
}

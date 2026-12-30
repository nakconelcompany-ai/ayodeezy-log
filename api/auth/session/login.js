import { createSession, json, method, errorResponse } from "../../../lib/server.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const user = await createSession(req, res, req.body?.challengeId);
    return json(res, 200, { ok: true, user: { email: user.email, emailVerified: true } });
  } catch (error) { return errorResponse(res, error); }
}

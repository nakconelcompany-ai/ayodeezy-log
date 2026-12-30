import { verifySession, json, method, errorResponse } from "../../../lib/server.js";

export default async function handler(req, res) {
  if (!method(req, res, "GET")) return;
  try {
    const user = await verifySession(req);
    return json(res, 200, { authenticated: true, user: { email: user.email, emailVerified: !!user.email_verified } });
  } catch (error) { return errorResponse(res, error); }
}

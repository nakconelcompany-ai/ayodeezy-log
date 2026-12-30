import { json, method } from "../../../lib/server.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `ay_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
  return json(res, 200, { ok: true });
}

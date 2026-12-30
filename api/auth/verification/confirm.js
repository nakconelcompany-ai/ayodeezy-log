import { sql, verifyIdToken, codeMatches, adminAuth, json, method, errorResponse } from "../../../lib/server.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const user = await verifyIdToken(req);
    const code = String(req.body?.code || "").trim();
    const challengeId = String(req.body?.challengeId || "");
    if (!/^\d{6}$/.test(code)) return json(res, 400, { error: "Enter the six-digit code." });
    const db = sql();
    if (!/^\\d+$/.test(challengeId)) return json(res, 400, { error: "Request a new verification code." });
    const rows = await db`SELECT id, code_hash, attempts, expires_at, consumed
      FROM email_verification_codes WHERE id = ${challengeId} AND firebase_uid = ${user.uid}
      LIMIT 1`;
    const record = rows[0];
    if (!record || record.consumed || new Date(record.expires_at).getTime() <= Date.now()) {
      return json(res, 400, { error: "That code has expired. Request a new one." });
    }
    if (record.attempts >= 5) return json(res, 429, { error: "Too many incorrect attempts. Request a new code." });
    if (!codeMatches(user.uid, code, record.code_hash)) {
      await db`UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = ${record.id}`;
      return json(res, 400, { error: "The code is incorrect." });
    }

    await adminAuth().updateUser(user.uid, { emailVerified: true });
    await db`UPDATE email_verification_codes SET verified_at = now() WHERE id = ${record.id} AND consumed = false`;
    await db`INSERT INTO app_users (firebase_uid, email, email_verified)
      VALUES (${user.uid}, ${user.email.toLowerCase()}, true)
      ON CONFLICT (firebase_uid) DO UPDATE SET email_verified = true, updated_at = now()`;
    return json(res, 200, { ok: true, message: "Email verified." });
  } catch (error) { return errorResponse(res, error); }
}

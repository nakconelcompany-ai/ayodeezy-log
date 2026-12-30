import { sql, verifyIdToken, newCode, hashCode, json, method, errorResponse } from "../../../lib/server.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const user = await verifyIdToken(req);
    if (!user.email) return json(res, 400, { error: "An email address is required." });
    const db = sql();
    const recent = await db`SELECT created_at FROM email_verification_codes
      WHERE firebase_uid = ${user.uid} ORDER BY created_at DESC LIMIT 1`;
    if (recent.length && Date.now() - new Date(recent[0].created_at).getTime() < 60_000) {
      return json(res, 429, { error: "Please wait one minute before requesting another code." });
    }

    const code = newCode();
    const codeHash = hashCode(user.uid, code);
    const inserted = await db`INSERT INTO email_verification_codes
      (firebase_uid, email, code_hash, expires_at, attempts, consumed, verified_at, created_at)
      VALUES (${user.uid}, ${user.email.toLowerCase()}, ${codeHash},
      now() + interval '10 minutes', 0, false, NULL, now())
      RETURNING id`;
    const challengeId = String(inserted[0].id);

    const apiKey = process.env.BREVO_API_KEY;
    const sender = process.env.BREVO_SENDER_EMAIL;
    if (!apiKey || !sender) throw new Error("Brevo is not configured");
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "accept": "application/json", "api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        sender: { name: process.env.BREVO_SENDER_NAME || "Ayodeezylogs", email: sender },
        to: [{ email: user.email }],
        subject: "Your Ayodeezylogs verification code",
        textContent: `Your verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
        htmlContent: `<p>Your Ayodeezylogs verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>This code expires in 10 minutes. Do not share it with anyone.</p>`
      })
    });
    if (!response.ok) {
      console.error("Brevo rejected email:", response.status);
      throw new Error("Brevo email delivery failed");
    }
    return json(res, 200, { ok: true, challengeId, message: "A six-digit verification code has been sent." });
  } catch (error) { return errorResponse(res, error); }
}

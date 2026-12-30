import { sql, verifyIdToken, newCode, hashCode, json, method, errorResponse } from "../../../lib/server.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const user = await verifyIdToken(req);
    if (!user.email) return json(res, 400, { error: "An email address is required." });

    const apiKey = process.env.RESEND_API_KEY;
    const sender = process.env.RESEND_FROM_EMAIL;
    if (!apiKey || !sender) throw new Error("Resend is not configured");

    const db = sql();
    const code = newCode();
    const codeHash = hashCode(user.uid, code);
    const inserted = await db`INSERT INTO email_verification_codes
      (firebase_uid, email, code_hash, expires_at, attempts, consumed, verified_at, created_at)
      VALUES (${user.uid}, ${user.email.toLowerCase()}, ${codeHash},
      now() + interval '10 minutes', 0, false, NULL, now())
      RETURNING id`;
    const challengeId = String(inserted[0].id);

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "authorization": `Bearer ${apiKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        from: sender,
        to: [user.email],
        subject: "Your Ayodeezylogs verification code",
        text: `Your verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
        html: `<p>Your Ayodeezylogs verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>This code expires in 10 minutes. Do not share it with anyone.</p>`
      })
    });

    if (!response.ok) {
      const details = await response.text();
      console.error("Resend rejected email:", response.status, details.slice(0, 1000));
      throw new Error("Resend email request failed");
    }

    const result = await response.json();
    console.info("Resend accepted verification email:", result.id);
    return json(res, 200, {
      ok: true,
      challengeId,
      message: "A six-digit verification code has been sent."
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}

import { sql, verifyIdToken, newCode, hashCode, json, method, errorResponse } from "../../../lib/server.js";

export default async function handler(req, res) {
  if (!method(req, res)) return;
  try {
    const user = await verifyIdToken(req);
    if (!user.email) return json(res, 400, { error: "An email address is required." });

    const apiKey = process.env.BREVO_API_KEY;
    const sender = process.env.BREVO_FROM_EMAIL;
    if (!apiKey || !sender) throw new Error("Brevo is not configured");

    const db = sql();
    const code = newCode();
    const codeHash = hashCode(user.uid, code);
    const inserted = await db`INSERT INTO email_verification_codes
      (firebase_uid, email, code_hash, expires_at, attempts, consumed, verified_at, created_at)
      VALUES (${user.uid}, ${user.email.toLowerCase()}, ${codeHash},
      now() + interval '10 minutes', 0, false, NULL, now())
      RETURNING id`;
    const challengeId = String(inserted[0].id);

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        "accept": "application/json"
      },
      body: JSON.stringify({
        sender: { email: sender, name: "Ayodeezylogs" },
        to: [{ email: user.email }],
        subject: "Your Ayodeezylogs verification code",
        textContent: `Your verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
        htmlContent: `<p>Your Ayodeezylogs verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>This code expires in 10 minutes. Do not share it with anyone.</p>`
      })
    });

    if (!response.ok) {
      const details = await response.text();
      console.error("Brevo rejected email:", response.status, details.slice(0, 1000));
      throw new Error("Brevo email request failed");
    }

    const result = await response.json();
    console.info("Brevo accepted verification email:", result.messageId || "accepted");
    return json(res, 200, {
      ok: true,
      challengeId,
      message: "A six-digit verification code has been sent."
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}

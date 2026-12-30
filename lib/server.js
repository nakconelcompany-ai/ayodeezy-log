import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { neon } from "@neondatabase/serverless";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function adminAuth() {
  if (!getApps().length) {
    const serviceAccount = JSON.parse(required("FIREBASE_SERVICE_ACCOUNT_JSON"));
    initializeApp({ credential: cert(serviceAccount) });
  }
  return getAuth();
}

export const sql = () => neon(required("DATABASE_URL"));

export async function verifyIdToken(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw Object.assign(new Error("Authentication required"), { status: 401 });
  const auth = adminAuth();
  try {
    return await auth.verifyIdToken(match[1], true);
  } catch {
    throw Object.assign(new Error("Invalid or expired sign-in token"), { status: 401 });
  }
}

export async function createSession(req, res, challengeId) {
  const decoded = await verifyIdToken(req);
  if (!decoded.email || !decoded.email_verified) {
    throw Object.assign(new Error("Verify your email before signing in"), { status: 403 });
  }
  if (!challengeId || !/^\\d+$/.test(String(challengeId))) {
    throw Object.assign(new Error("Complete the email verification step first."), { status: 403 });
  }
  const db = sql();
  const used = await db`UPDATE email_verification_codes
    SET consumed = true
    WHERE id = ${String(challengeId)} AND firebase_uid = ${decoded.uid}
      AND verified_at IS NOT NULL AND consumed = false AND expires_at > now()
    RETURNING id`;
  if (!used.length) {
    throw Object.assign(new Error("Your email code has not been verified or has expired. Request a new code."), { status: 403 });
  }
  const auth = adminAuth();
  await db`INSERT INTO app_users (firebase_uid, email, email_verified)
    VALUES (${decoded.uid}, ${decoded.email.toLowerCase()}, true)
    ON CONFLICT (firebase_uid) DO UPDATE SET
      email = EXCLUDED.email, email_verified = true, updated_at = now()`;
  const session = await auth.createSessionCookie(
    req.headers.authorization.slice(7),
    { expiresIn: 5 * 24 * 60 * 60 * 1000 }
  );
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `ay_session=${session}; HttpOnly; SameSite=Lax; Path=/; Max-Age=432000${secure}`);
  return decoded;
}

export function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  const item = raw.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}

export async function verifySession(req) {
  const cookie = readCookie(req, "ay_session");
  if (!cookie) throw Object.assign(new Error("Session required"), { status: 401 });
  try {
    return await adminAuth().verifySessionCookie(cookie, true);
  } catch {
    throw Object.assign(new Error("Session expired. Please log in again."), { status: 401 });
  }
}

export function hashCode(uid, code) {
  return createHmac("sha256", required("EMAIL_CODE_SECRET"))
    .update(uid + ":" + code).digest("hex");
}

export function codeMatches(uid, code, storedHash) {
  const expected = Buffer.from(hashCode(uid, code), "hex");
  const actual = Buffer.from(String(storedHash), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function newCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export function method(req, res, allowed = "POST") {
  if (req.method !== allowed) {
    res.setHeader("Allow", allowed);
    json(res, 405, { error: "Method not allowed" });
    return false;
  }
  return true;
}

export function errorResponse(res, error) {
  const status = Number(error?.status) || 500;
  if (status >= 500) console.error("API error:", error);
  json(res, status, { error: status >= 500 ? "Something went wrong. Please try again." : error.message });
}

export { adminAuth };

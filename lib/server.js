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

export async function createSession(req, res) {
  const decoded = await verifyIdToken(req);
  if (!decoded.email) {
    throw Object.assign(new Error("A valid email address is required"), { status: 403 });
  }
  const db = sql();
  await db`INSERT INTO app_users (firebase_uid, email, email_verified)
    VALUES (${decoded.uid}, ${decoded.email.toLowerCase()}, ${!!decoded.email_verified})
    ON CONFLICT (firebase_uid) DO UPDATE SET
      email = EXCLUDED.email, email_verified = EXCLUDED.email_verified, updated_at = now()`;
  const session = await adminAuth().createSessionCookie(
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

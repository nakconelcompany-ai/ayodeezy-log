import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { fail } from "./money.js";

const hash = (pin, salt) => scryptSync(pin, salt, 32).toString("hex");
export const isPin = pin => typeof pin === "string" && /^\d{4}$/.test(pin);

export async function hasPin(db, uid) {
  return (await db`SELECT 1 FROM wallet_pins WHERE firebase_uid = ${uid}`).length > 0;
}

// Call this before any spending. Three wrong tries lock the PIN for 30 minutes.
export async function checkPin(db, uid, pin) {
  const [row] = await db`UPDATE wallet_pins SET
      attempts = CASE WHEN locked_until <= now() THEN 1 ELSE attempts + 1 END,
      locked_until = CASE WHEN locked_until IS NULL AND attempts + 1 >= 3 THEN now() + interval '30 minutes' ELSE NULL END
    WHERE firebase_uid = ${uid} AND (locked_until IS NULL OR locked_until <= now())
    RETURNING salt, pin_hash`;
  if (!row) throw fail(423, "PIN is locked. Try again in 30 minutes.");
  if (!isPin(pin) || !timingSafeEqual(Buffer.from(hash(pin, row.salt)), Buffer.from(row.pin_hash))) {
    throw fail(403, "Wrong PIN.");
  }
  await db`UPDATE wallet_pins SET attempts = 0, locked_until = NULL WHERE firebase_uid = ${uid}`;
}

export async function savePin(db, uid, pin, currentPin) {
  if (!isPin(pin)) throw fail(400, "Use exactly 4 digits.");
  const exists = await hasPin(db, uid);
  if (exists) await checkPin(db, uid, currentPin);
  const salt = randomBytes(16).toString("hex");
  if (exists) await db`UPDATE wallet_pins SET salt = ${salt}, pin_hash = ${hash(pin, salt)} WHERE firebase_uid = ${uid}`;
  else await db`INSERT INTO wallet_pins (firebase_uid, salt, pin_hash) VALUES (${uid}, ${salt}, ${hash(pin, salt)}) ON CONFLICT DO NOTHING`;
}

// Only for a user who has just signed in again. Also clears any lock.
export async function resetPin(db, uid, pin) {
  if (!isPin(pin)) throw fail(400, "Use exactly 4 digits.");
  const salt = randomBytes(16).toString("hex");
  await db`UPDATE wallet_pins SET salt = ${salt}, pin_hash = ${hash(pin, salt)}, attempts = 0, locked_until = NULL WHERE firebase_uid = ${uid}`;
}

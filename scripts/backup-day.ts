import { createCipheriv, createHmac, randomBytes } from "node:crypto";

/** A day's key: the same HMAC the database's free_day_key() returns while that day is free. */
export function dayKey(puzzleNumber: number, secret: string): Buffer {
  return createHmac("sha256", secret).update(`day:${puzzleNumber}`).digest();
}

/** Encrypt a day's manifest for its public backup file (apps/web/src/lib/backupDay.ts reads it). */
export function encryptDay(puzzleNumber: number, manifest: string, secret: string): { iv: string; data: string } {
  // Deploys pass the repository secret; unset, it arrives as "" and must not become a guessable key.
  if (secret.length < 32) throw new Error("DAY_KEY_SECRET is missing or too short (docs/premium-lock.md).");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", dayKey(puzzleNumber, secret), iv);
  const data = Buffer.concat([cipher.update(manifest, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return { iv: iv.toString("base64"), data: data.toString("base64") };
}

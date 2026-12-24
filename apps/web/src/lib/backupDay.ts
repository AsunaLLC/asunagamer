import { backupPath, dateForPuzzleNumber } from "@purrhaps/core";
import { CDN_BASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

/**
 * Today's puzzles when the server that normally sends them is down (its free
 * daily quota ran out, say): an encrypted static file, plus a key the
 * database gives anyone while that day is free (`free_day_key()`). It never
 * works for another day. See docs/premium-lock.md.
 */
export async function fetchBackupDay(puzzleNumber: number): Promise<unknown> {
  const [file, keyReply] = await Promise.all([
    fetch(`${CDN_BASE_URL}/${backupPath(puzzleNumber)}`, { cache: "no-cache" }),
    fetch(`${SUPABASE_URL}/rest/v1/rpc/free_day_key`, {
      method: "POST",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ day: dateForPuzzleNumber(puzzleNumber) }),
    }),
  ]);
  if (!file.ok || !keyReply.ok) throw new Error(`No backup for puzzle #${puzzleNumber}.`);
  const { iv, data } = (await file.json()) as { iv: string; data: string };
  const key: unknown = await keyReply.json();
  if (typeof key !== "string") throw new Error(`Puzzle #${puzzleNumber} isn't free now.`);
  const aes = await crypto.subtle.importKey("raw", bytes(key), "AES-GCM", false, ["decrypt"]);
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(iv) }, aes, bytes(data));
  return JSON.parse(new TextDecoder().decode(text));
}

function bytes(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

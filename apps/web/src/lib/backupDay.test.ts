import { afterEach, expect, it, vi } from "vitest";
import { dayKey, encryptDay } from "../../../../scripts/backup-day";
import { fetchBackupDay } from "./backupDay";

const SECRET = "a test secret that is long enough";
const backup = encryptDay(7, '{"puzzleNumber":7,"note":"café"}', SECRET);

function serve(key: string | null) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.includes("/rpc/free_day_key") ? key : backup)));
}
afterEach(() => vi.unstubAllGlobals());

it("opens the backup with the day's key, and with no other", async () => {
  serve(dayKey(7, SECRET).toString("base64"));
  expect(await fetchBackupDay(7)).toEqual({ puzzleNumber: 7, note: "café" });
  serve(dayKey(8, SECRET).toString("base64"));
  await expect(fetchBackupDay(7)).rejects.toThrow();
  serve(null); // the day isn't free: the database gives no key
  await expect(fetchBackupDay(7)).rejects.toThrow("isn't free");
});

it("refuses to build a backup without a real secret", () => {
  expect(() => encryptDay(7, "{}", "")).toThrow("DAY_KEY_SECRET");
});

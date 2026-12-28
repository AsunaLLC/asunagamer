import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BrowserContext } from "@playwright/test";
import { handleLocked, type LockedBundle } from "../edge/lock";
import { FROZEN_NOW } from "./queue";

export const DAY_MS = 86_400_000;

/**
 * Put the lock in front of every puzzle request, with a database that `says`
 * what each function answers. `clock.now` is the server's time. `clock.down`:
 * out of quota, Cloudflare skips the Function and serves the export's own
 * file. `free` replaces the days' free random games, by day number.
 */
export async function lockSite(
  context: BrowserContext,
  { free, ...says }: { can_open_day?: boolean; is_premium?: boolean; free?: Record<number, string> } = {},
) {
  const bundle = JSON.parse(readFileSync(new URL("../edge/generated/locked.json", import.meta.url), "utf8")) as LockedBundle;
  if (free) bundle.free = Object.fromEntries(Object.entries(free).map(([day, level]) => [day, `levels/${level}.json`]));
  const clock = { now: FROZEN_NOW, down: false };
  await context.route(/\/cdn\/(daily|levels)\/(?!catalog\.json)/, async (route) => {
    if (clock.down) return route.fulfill({ path: fileURLToPath(new URL(`../out${new URL(route.request().url()).pathname}`, import.meta.url)) });
    const res = await handleLocked(new Request(route.request().url(), { headers: await route.request().allHeaders() }), {
      ...bundle,
      now: () => clock.now,
      asset: async () => new Response(null, { status: 404 }),
      fetch: async (url) => Response.json(says[String(url).split("/rpc/")[1] as keyof typeof says] ?? false),
    });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  return { clock, bundle };
}

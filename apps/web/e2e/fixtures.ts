import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

/**
 * Every spec runs with a saved units choice, so what it reads never depends on the machine's
 * locale or on which origin serves the build. Override with `test.use({ units: "imperial" })`,
 * or `units: null` to test the region default.
 */
/**
 * The Supabase project ref when this checkout builds with accounts on
 * (apps/web/.env.local), else null. CI builds guest-only, with no file.
 */
const SUPABASE_REF = (() => {
  for (const dir of [process.cwd(), join(process.cwd(), "apps/web")]) {
    try {
      const env = readFileSync(join(dir, ".env.local"), "utf8");
      return env.match(/NEXT_PUBLIC_SUPABASE_URL=https:\/\/([a-z0-9]+)\./)?.[1] ?? null;
    } catch {
      // Not here: try the next place, or run guest-only.
    }
  }
  return null;
})();
export const ACCOUNTS_BUILD = SUPABASE_REF !== null;

export const test = base.extend<{
  units: "metric" | "imperial" | null;
  pinUnits: void;
  player: "signed-in" | "guest";
  seedPlayer: void;
}>({
  units: ["metric", { option: true }],
  pinUnits: [
    async ({ context, units }, use) => {
      if (units) {
        await context.addInitScript((choice) => {
          if (window !== window.top) return; // game frames are sandboxed: no storage at all
          if (localStorage.getItem("dg:v2:units") === null) localStorage.setItem("dg:v2:units", choice);
        }, units);
      }
      await use();
    },
    { auto: true },
  ],
  /**
   * With accounts on, guests have no profile, so specs start signed in (a
   * local fake session; the server is stubbed). Sign-in specs use
   * `test.use({ player: "guest" })`. Guest-only builds ignore this.
   */
  player: ["signed-in", { option: true }],
  seedPlayer: [
    async ({ context, player }, use) => {
      if (SUPABASE_REF && player === "signed-in") {
        const user = { id: "e2e-player", email: "player@example.com", aud: "authenticated", role: "authenticated" };
        await context.addInitScript(({ key, user }) => {
          if (window !== window.top) return;
          if (localStorage.getItem(key) !== null) return;
          const now = Math.floor(Date.now() / 1000);
          localStorage.setItem(key, JSON.stringify({
            access_token: "e2e", refresh_token: "e2e", token_type: "bearer",
            expires_in: 31_536_000, expires_at: now + 31_536_000, user,
          }));
        }, { key: `sb-${SUPABASE_REF}-auth-token`, user });
        await context.route("**/rest/v1/**", (route) => route.fulfill({ json: [] }));
        await context.route("**/auth/v1/token*", (route) => route.fulfill({
          json: { access_token: "e2e", refresh_token: "e2e", token_type: "bearer", expires_in: 31_536_000, user },
        }));
      }
      await use();
    },
    { auto: true },
  ],
});

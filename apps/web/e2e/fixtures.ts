import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test as base } from "@playwright/test";
import { PROGRESS_RESET_AT } from "@purrhaps/core";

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
const LOCAL_ENV = (() => {
  for (const dir of [process.cwd(), join(process.cwd(), "apps/web")]) {
    try {
      return readFileSync(join(dir, ".env.local"), "utf8");
    } catch {
      // Not here: try the next place, or run guest-only.
    }
  }
  return "";
})();
const SUPABASE_REF = LOCAL_ENV.match(/NEXT_PUBLIC_SUPABASE_URL=https:\/\/([a-z0-9]+)\./)?.[1] ?? null;
export const ACCOUNTS_BUILD = SUPABASE_REF !== null;
/** Premium locks are on (NEXT_PUBLIC_PREMIUM=on with accounts), as in production. */
export const PREMIUM_BUILD = ACCOUNTS_BUILD && /^NEXT_PUBLIC_PREMIUM=on\s*$/m.test(LOCAL_ENV);
/** Email sign-in runs the bot check (Turnstile), as in production. */
export const BOT_CHECK_BUILD = ACCOUNTS_BUILD && /^NEXT_PUBLIC_TURNSTILE_SITE_KEY=\S/m.test(LOCAL_ENV);

export const test = base.extend<{
  units: "metric" | "imperial" | null;
  pinUnits: void;
  /** Mark this browser as already past the pre-launch progress reset, so seeded results stay. */
  pastProgressReset: boolean;
  markProgressReset: void;
  player: "signed-in" | "guest";
  /** The signed-in player's Premium, as `premium_status()` answers it. */
  premium: boolean;
  seedPlayer: void;
}>({
  units: ["metric", { option: true }],
  pastProgressReset: [true, { option: true }],
  markProgressReset: [
    async ({ context, pastProgressReset }, use) => {
      if (pastProgressReset) {
        await context.addInitScript((at) => {
          if (window !== window.top) return;
          if (localStorage.getItem("dg:progress-reset") === null) localStorage.setItem("dg:progress-reset", at);
        }, PROGRESS_RESET_AT);
      }
      await use();
    },
    { auto: true },
  ],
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
  /**
   * Specs play every page, so the signed-in player has Premium: past days, All
   * days and the random game are open to them, as for a subscriber. What a free
   * player sees (the locks) is covered by `test.use({ premium: false })` specs
   * and by `signInAs` from tiers.ts, whose replies win over these.
   */
  premium: [true, { option: true }],
  seedPlayer: [
    async ({ context, player, premium }, use) => {
      // Never the real bot check: it treats test browsers as bots. Sign-in goes on without it.
      await context.route("https://challenges.cloudflare.com/**", (route) => route.abort());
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
        await context.route("**/rest/v1/rpc/premium_status*", (route) => route.fulfill({
          json: premium ? { premium: true, source: "subscription", periodEnd: "2100-01-01T00:00:00Z" } : { premium: false },
        }));
        await context.route("**/auth/v1/token*", (route) => route.fulfill({
          json: { access_token: "e2e", refresh_token: "e2e", token_type: "bearer", expires_in: 31_536_000, user },
        }));
      }
      await use();
    },
    { auto: true },
  ],
});

import type { BrowserContext, Page } from "@playwright/test";

export type Tier = "free" | "premium" | "dev";

/**
 * Sign the browser in as a player of `tier` without a real account: a stored
 * Supabase session (any `sb-*-auth-token` key, so it fits whichever project
 * the build points at; fixtures.ts's signed-in player wins when it seeded one)
 * and stubbed `premium_status()` / `is_dev()` replies, as the database would
 * send them. Registered after fixtures.ts's catch-all, so these replies win.
 * A guest-only export ignores all of it.
 */
export async function signInAs(context: BrowserContext, tier: Tier): Promise<void> {
  const email = `${tier}@example.com`;
  const user = { id: `fixture-${tier}`, aud: "authenticated", role: "authenticated", email };
  const session = {
    access_token: "fixture",
    refresh_token: "fixture",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: 4_102_444_800, // 2100: never refreshed during a test
    user,
  };
  await context.addInitScript((json) => {
    if (window !== window.top) return; // game frames are sandboxed: no storage at all
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      const stored = getItem.call(this, key);
      return stored === null && /^sb-[^-]+-auth-token$/.test(key) ? json : stored;
    };
  }, JSON.stringify(session));
  await context.route("**/auth/v1/user*", (route) => route.fulfill({ json: user }));
  // Result sync: nothing stored remotely.
  await context.route("**/rest/v1/**", (route) => route.fulfill({ json: [] }));
  await context.route("**/rest/v1/rpc/premium_status*", (route) =>
    route.fulfill({ json: tier === "free" ? { premium: false } : { premium: true, source: tier === "dev" ? "staff" : "subscription", periodEnd: "2100-01-01T00:00:00Z" } }),
  );
  await context.route("**/rest/v1/rpc/is_dev*", (route) => route.fulfill({ json: tier === "dev" }));
}

/** Whether this export has accounts: a signed-in page asks `is_dev()` soon after it loads. */
export async function asksForTier(page: Page, open: () => Promise<unknown>): Promise<boolean> {
  const asked = page.waitForRequest(/\/rest\/v1\/rpc\/is_dev/, { timeout: 5000 }).then(
    () => true,
    () => false,
  );
  await open();
  return asked;
}

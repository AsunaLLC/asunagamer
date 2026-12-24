import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { FROZEN_NOW } from "./queue";
import { signInAs } from "./tiers";

test("static pages and game frames have the enforced security policy", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/violates the following Content Security Policy|Refused to (?:execute|load|frame|connect)/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  const home = await page.goto("/");
  expect(home?.headers()["strict-transport-security"]).toBe("max-age=31536000");
  expect(home?.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(home?.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const manifest = await (await request.get("/cdn/daily/1/manifest.json")).json();
  const game = manifest.puzzles[0].game;
  const frame = await request.get(`/cdn/games/${game.id}/${game.version}/index.html`);
  expect(frame.headers()["access-control-allow-origin"]).toBe("*");
  expect(frame.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(frame.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  // Scripts keep nosniff and HSTS; the policy itself is only for documents (public/_headers).
  const script = await page.locator("script[src*='/_next/static/']").first().getAttribute("src");
  const chunk = await request.get(script ?? "");
  expect(chunk.headers()["x-content-type-options"]).toBe("nosniff");
  expect(chunk.headers()["strict-transport-security"]).toBe("max-age=31536000");
  expect(chunk.headers()["content-security-policy"]).toBeUndefined();
  await page.goto("/play/?n=1&p=1");
  await expect(page.locator("iframe")).toBeVisible();
  await expect(page.frameLocator("iframe").locator("body")).not.toBeEmpty();
  expect(violations).toEqual([]);
});

test("the staging admin still works without the event quota migration and shows physical storage when available", async ({ page }) => {
  test.skip(!ACCOUNTS_BUILD, "Guest-only export");
  const probe = await page.request.get("/admin/");
  test.skip(probe.status() === 404, "Admin is staging-only");
  await signInAs(page.context(), "dev");
  const kpi = { current: 0, previous: 0 };
  const dashboard = {
    range: { days: 30, env: "staging", from: "2026-12-01", to: "2026-12-16", generatedAt: "2026-12-16T18:00:00Z" },
    kpis: { visits: kpi, finishes: kpi, dayCompletes: kpi, shares: kpi, errors: kpi, checkoutStarts: kpi, signups: kpi },
    accounts: { total: 0, premiumActive: 0, premiumPastDue: 0, premiumEnded: 0 },
    daily: [], funnel: { loads: 0, starts: 0, finishes: 0, dayCompletes: 0 }, streaks: [], games: [],
    traffic: { referrers: [], pages: [], standalone: 0 }, health: { byKind: [], top: [] },
  };
  await page.context().route("**/rest/v1/rpc/admin_dashboard*", (route) => route.fulfill({ json: dashboard }));
  await page.context().route("**/rest/v1/rpc/event_ingest_status*", (route) =>
    route.fulfill({ status: 404, json: { code: "PGRST202", message: "Could not find the function public.event_ingest_status" } }),
  );
  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Admin dashboard" })).toBeVisible();
  await page.getByRole("radio", { name: "Staging" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText(/Could not find the function public.event_ingest_status/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Health" })).toBeVisible();
  await page.route("**/rest/v1/rpc/event_ingest_status*", (route) => route.fulfill({
    json: {
      hourLimit: 100000, dayLimit: 250000, hourKept: 0, dayKept: 0, rejectedTotal: 2,
      lastRejectedAt: null, lastRejectedReason: null, storageLimit: 104857600, storageBytes: 104857600,
      storageFull: true, storageRejectedTotal: 2, storageLastRejectedAt: "2026-12-24T12:00:00Z", storageReason: "storage limit",
    },
  }));
  await page.reload();
  await page.getByRole("radio", { name: "Staging" }).click();
  await expect(page.getByText(/Anonymous event storage: 100.0 MiB of 100.0 MiB/)).toBeVisible();
  await expect(page.getByText(/Storage limit reached; new notes are being dropped/)).toBeVisible();
});

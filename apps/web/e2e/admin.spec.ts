import type { Page } from "@playwright/test";
import { puzzleNumberAt, puzzleStartsAt } from "@purrhaps/core";
import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { signInAs } from "./tiers";

/** 1:30 in the afternoon in Seattle on Day 4: there are days to look back at. */
const NOW = new Date(puzzleStartsAt(4).getTime() + 13.5 * 3_600_000);

const DASHBOARD = (() => {
  const kpi = { current: 0, previous: 0 };
  return {
    range: { days: 30, env: "production", from: "2026-12-01", to: "2026-12-16", generatedAt: "2026-12-16T18:00:00Z" },
    kpis: { visits: kpi, finishes: kpi, dayCompletes: kpi, shares: kpi, errors: kpi, checkoutStarts: kpi, signups: kpi },
    // A sandbox subscription in the database: it must not count as live Premium.
    accounts: { total: 5, premiumActive: 7, premiumPastDue: 0, premiumEnded: 0 },
    daily: [], funnel: { loads: 0, starts: 0, finishes: 0, dayCompletes: 0 }, streaks: [], games: [],
    traffic: { referrers: [], pages: [], standalone: 0 }, health: { byKind: [], top: [] },
  };
})();
const INGEST = { hourLimit: 1, dayLimit: 1, hourKept: 0, dayKept: 0, rejectedTotal: 0, lastRejectedAt: null, lastRejectedReason: null };
const RANGE = { days: 30, from: "2026-12-14", to: "2026-12-16" };

const money = (cents: number) => ({
  subscriptions: { ok: true, active: 1, trialing: 0, pastDue: 0, mrr: { usd: 300 }, unpriced: 0, ended: 0 },
  revenue: { ok: true, paid: { usd: cents }, invoices: 14, daily: [{ day: "2026-12-15", currency: "usd", cents }] },
});
const none = (error: string) => ({ subscriptions: { ok: false, error }, revenue: { ok: false, error } });

/** Puzzle ids played on each day; every other day is a quiet one. */
const DAY_PUZZLES = new Map<number, string[]>();
const dayReply = (number: number, env: string) => {
  const counts = (n: number) => ({
    puzzles: (DAY_PUZZLES.get(n) ?? []).map((puzzleId) => ({ puzzleId, loads: 6, starts: 0, finishes: 2, wins: 1, avgScore: 96 })),
    visits: 1, dayCompletes: DAY_PUZZLES.has(n) ? 1 : 0, shares: 0, randomLoads: 3, randomFinishes: 2,
  });
  const today = number === puzzleNumberAt(NOW);
  return { number, env, now: NOW.toISOString(), today, current: counts(number), previous: number > 1 ? counts(number - 1) : null };
};

/** The dashboard as a dev, with `payments` as the server's reply per mode. Returns the modes asked for. */
async function openAdmin(page: Page, payments: Record<"live" | "test", object>): Promise<string[]> {
  test.skip(!ACCOUNTS_BUILD, "Guest-only export");
  const probe = await page.request.get("/admin/");
  test.skip(probe.status() === 404, "Admin is staging-only");
  const asked: string[] = [];
  await signInAs(page.context(), "dev");
  await page.context().route("**/rest/v1/rpc/admin_dashboard*", (route) => route.fulfill({ json: DASHBOARD }));
  await page.context().route("**/rest/v1/rpc/event_ingest_status*", (route) => route.fulfill({ json: INGEST }));
  await page.context().route("**/functions/v1/admin-insights", (route) => {
    const body = route.request().postDataJSON() as { part?: string; mode?: "live" | "test"; number?: number; env?: string };
    if (body.part === "dashboard") return route.fulfill({ json: { dashboard: DASHBOARD } });
    if (body.part === "day") return route.fulfill({ json: { day: dayReply(body.number!, body.env!) } });
    if (body.part === "event-ingest") return route.fulfill({ json: { eventIngest: INGEST } });
    if (body.part === "traffic") return route.fulfill({ json: { range: RANGE, traffic: { ok: false, error: "No traffic here" } } });
    asked.push(body.mode ?? "none");
    return route.fulfill({ json: { range: RANGE, mode: body.mode, ...payments[body.mode!] } });
  });
  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  return asked;
}

test("payments open on Live, and test money shows only under Test", async ({ page }) => {
  const asked = await openAdmin(page, { live: none("Live payments aren't on yet."), test: money(4200) });
  const live = page.getByRole("radio", { name: "Live payments" });
  const testMode = page.getByRole("radio", { name: "Test payments" });
  const premium = page.locator(".admin-tile", { hasText: "Active Premium" });

  await expect(live).toBeChecked();
  await expect(page.getByText("Live payments aren't on yet.").first()).toBeVisible();
  await expect(page.getByText("$42.00")).toHaveCount(0);
  await expect(premium).not.toContainText("7");

  await testMode.click();
  await expect(page.getByText("$42.00").first()).toBeVisible();
  await expect(page.getByText("not real money")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Revenue (test money)" })).toBeVisible();
  await expect(premium).toContainText("Test");
  await expect(premium).toContainText("1");

  await live.click();
  await expect(page.getByText("$42.00")).toHaveCount(0);
  await expect(page.getByText("not real money")).toHaveCount(0);

  // Test is never remembered.
  await testMode.click();
  await expect(page.getByText("$42.00").first()).toBeVisible();
  await page.reload();
  await expect(live).toBeChecked();
  await expect(page.getByText("Live payments aren't on yet.").first()).toBeVisible();
  expect(asked[0]).toBe("live");
  expect(asked.at(-1)).toBe("live");
});

test("after the switch, Live shows real money and Test says its key is missing", async ({ page }) => {
  await openAdmin(page, { live: money(300), test: none("Test payments aren't connected: the server has no Stripe sandbox key.") });
  await expect(page.getByText("Live Stripe")).toBeVisible();
  await expect(page.getByText("$3.00").first()).toBeVisible();
  await page.getByRole("radio", { name: "Test payments" }).click();
  await expect(page.getByText(/Test payments aren't connected/).first()).toBeVisible();
  await expect(page.getByText("$3.00")).toHaveCount(0);
});

test("payments in two currencies get a chart each, with every day's amount", async ({ page }) => {
  const live = {
    ...money(300),
    revenue: {
      ok: true, paid: { usd: 300, eur: 291 }, invoices: 2,
      daily: [{ day: "2026-12-15", currency: "eur", cents: 291 }, { day: "2026-12-15", currency: "usd", cents: 300 }],
    },
  };
  await openAdmin(page, { live, test: money(4200) });
  await expect(page.locator(".admin-tile", { hasText: "Revenue in range" })).toContainText("$3.00 + €2.91");
  for (const [currency, amount] of [["USD", "$3.00"], ["EUR", "€2.91"]] as const) {
    const chart = page.locator("figure", { hasText: `Paid per day in ${currency} (UTC)` });
    await chart.getByText("Show table").click();
    await expect(chart.getByRole("row", { name: /Dec 15/ })).toContainText(amount);
  }
});

test("the payments switch fits a small phone with 44px taps", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  await openAdmin(page, { live: money(300), test: money(4200) });
  await page.getByRole("radio", { name: "Test payments" }).click();
  for (const name of ["Live payments", "Test payments"]) {
    const box = (await page.getByRole("radio", { name }).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("today's three puzzles come first, and the arrows look back without ever naming a day to come", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.setViewportSize({ width: 390, height: 844 });
  const today = puzzleNumberAt(NOW);
  const catalog = (await (await page.request.get("/cdn/daily/catalog.json")).json()) as {
    days: { puzzleNumber: number; puzzles: { title: string; puzzleId: string }[] }[];
  };
  const of = (n: number) => catalog.days.find((d) => d.puzzleNumber === n)!.puzzles;
  DAY_PUZZLES.clear();
  DAY_PUZZLES.set(today - 1, of(today - 1).map((p) => p.puzzleId));
  await openAdmin(page, { live: money(300), test: money(4200) });

  const section = page.locator("section", { has: page.locator("#admin-today") });
  const heading = section.getByRole("heading", { level: 2 });
  const cards = section.locator(".admin-puzzle");
  await expect(heading).toHaveText(new RegExp(`^Today · Day ${today} · `));
  await expect(cards.locator("h3")).toHaveText(of(today).map((p, i) => `Puzzle ${i + 1}${p.title}`));
  await expect(cards.getByText("No plays yet")).toHaveCount(3);
  // A day with a visitor but no plays still shows the visit.
  await expect(section.locator(".admin-day-totals .admin-tile-value")).toHaveText(["1", "0", "0", "3 opened"]);
  await expect(section.getByText("compared with yesterday up to the same time")).toBeVisible();
  await expect(cards.first()).toContainText(`${of(today - 1)[0]!.title}: 6 opens, 2 finished.`);

  // Later stops at today.
  const later = section.getByRole("button", { name: /Later day/ });
  await expect(later).toHaveAttribute("aria-disabled", "true");
  await later.click({ force: true });
  await expect(heading).toHaveText(new RegExp(`^Today · Day ${today} · `));

  // A finish without a recorded start still counts as started, and small numbers stay counts.
  await section.getByRole("button", { name: /Earlier day/ }).click();
  await expect(heading).toHaveText(new RegExp(`^Yesterday · Day ${today - 1} · `));
  await expect(cards.first().locator("dd")).toHaveText(["6", "2", "2", "96", "1 of 2"]);

  // The range is for the sections below.
  await page.getByRole("radio", { name: "7 days" }).click();
  await expect(heading).toHaveText(new RegExp(`Day ${today - 1} · `));

  // Earlier stops at Day 1.
  const earlier = section.getByRole("button", { name: /Earlier day/ });
  for (let n = today - 1; n > 1; n--) await earlier.click();
  await expect(heading).toHaveText(/Day 1 · /);
  await expect(earlier).toHaveAttribute("aria-disabled", "true");
  if (today > 2) await expect(section.getByText("Day 1 has no day before it")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

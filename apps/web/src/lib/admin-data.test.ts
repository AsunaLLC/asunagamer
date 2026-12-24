import { describe, expect, it } from "vitest";
import {
  change,
  compact,
  daysBetween,
  formatMoneyMap,
  gameFlags,
  type GameRow,
  niceTicks,
  parseDashboard,
  parseEventIngestStatus,
  parsePayments,
  parseTraffic,
  percent,
} from "./admin-data";

const kpi = { current: 2, previous: 1 };

function dashboard(over: Record<string, unknown> = {}) {
  return {
    range: { days: 7, env: "production", from: "2026-12-16", to: "2026-12-22", generatedAt: "2026-12-23T05:00:00Z" },
    kpis: { visits: kpi, finishes: kpi, dayCompletes: kpi, shares: kpi, errors: kpi, checkoutStarts: kpi, signups: kpi },
    accounts: { total: 2, premiumActive: 1, premiumPastDue: 0, premiumEnded: 0 },
    daily: [
      {
        day: "2026-12-22", visits: 2, newVisits: 1, loads: 2, starts: 1, finishes: 1, dayCompletes: 1,
        shares: 0, errors: 1, checkoutStarts: 0, signups: 0, loadP50: 510, loadP95: null,
      },
    ],
    funnel: { loads: 2, starts: 1, finishes: 1, dayCompletes: 1 },
    streaks: [{ bucket: "0", visits: 1 }],
    games: [
      {
        gameId: "fat-cat", mode: "daily", loads: 2, starts: 1, finishes: 1, wins: 1, perfects: 0, avgScore: 90,
        loadP50: 510, loadP95: 861, errors: 1, feedback: 1, cutVotes: 0,
      },
    ],
    traffic: { referrers: [{ host: "t.co", visits: 1 }], pages: [{ page: "play", visits: 1 }], standalone: 1 },
    health: {
      byKind: [{ kind: "game", count: 1 }],
      top: [{ kind: "game", message: "Not ready after 15s", gameId: "fat-cat", count: 1, lastSeen: "2026-12-23T05:00:00Z" }],
    },
    ...over,
  };
}

describe("parseDashboard", () => {
  it("reads the database's reply", () => {
    const d = parseDashboard(dashboard());
    expect(d.kpis.visits).toEqual(kpi);
    expect(d.daily[0]?.loadP95).toBeNull();
    expect(d.games[0]?.gameId).toBe("fat-cat");
  });

  it("rejects a reply with the wrong shape", () => {
    expect(() => parseDashboard(null)).toThrow();
    expect(() => parseDashboard(dashboard({ daily: [{ day: "yesterday" }] }))).toThrow();
    expect(() => parseDashboard(dashboard({ games: [{ ...dashboard().games[0], mode: "weird" }] }))).toThrow();
  });
});

describe("parseEventIngestStatus", () => {
  it("shows quota rejections without source identities", () => {
    expect(parseEventIngestStatus({
      hourLimit: 100000, dayLimit: 250000, hourKept: 3, dayKept: 5, rejectedTotal: 2,
      lastRejectedAt: "2026-12-23T05:00:00Z", lastRejectedReason: "hour limit",
    })).toEqual({
      hourLimit: 100000, dayLimit: 250000, hourKept: 3, dayKept: 5, rejectedTotal: 2,
      lastRejectedAt: "2026-12-23T05:00:00Z", lastRejectedReason: "hour limit",
    });
    expect(parseEventIngestStatus({
      hourLimit: 100000, dayLimit: 250000, hourKept: 0, dayKept: 0, rejectedTotal: 0,
      lastRejectedAt: null, lastRejectedReason: null,
    }).lastRejectedAt).toBeNull();
    expect(() => parseEventIngestStatus({ rejectedTotal: "bad" })).toThrow();
  });

  it("separates physical storage rejections and accepts an older migration", () => {
    const old = { hourLimit: 100000, dayLimit: 250000, hourKept: 0, dayKept: 0, rejectedTotal: 2, lastRejectedAt: null, lastRejectedReason: null };
    expect(parseEventIngestStatus(old)).not.toHaveProperty("storage");
    expect(parseEventIngestStatus({
      ...old, storageLimit: 104857600, storageBytes: 104857600, storageFull: true, storageRejectedTotal: 2,
      storageLastRejectedAt: "2026-12-24T12:00:00Z", storageReason: "storage limit",
    }).storage).toEqual({
      limit: 104857600, bytes: 104857600, full: true, rejectedTotal: 2,
      lastRejectedAt: "2026-12-24T12:00:00Z", reason: "storage limit",
    });
    expect(() => parseEventIngestStatus({ ...old, storageLimit: 100, storageBytes: 20, storageFull: "yes" })).toThrow();
  });
});

describe("parseTraffic", () => {
  it("keeps a section that failed as an error", () => {
    const failed = { ok: false, error: "Cloudflare isn't connected yet." };
    expect(parseTraffic({ range: { days: 7, from: "2026-12-17", to: "2026-12-23" }, traffic: failed }).traffic).toEqual(failed);
  });
});

describe("parsePayments", () => {
  const reply = (over: Record<string, unknown> = {}) => ({
    range: { days: 7, from: "2026-12-17", to: "2026-12-23" },
    mode: "live",
    subscriptions: { ok: true, active: 2, trialing: 0, pastDue: 0, mrr: { usd: 600 }, unpriced: 0, ended: 1 },
    revenue: { ok: true, paid: { usd: 600 }, invoices: 2, daily: [{ day: "2026-12-22", currency: "usd", cents: 600 }] },
    ...over,
  });

  it("reads payments in the mode asked for", () => {
    const p = parsePayments(reply(), "live");
    expect(p.mode).toBe("live");
    expect(p.subscriptions.ok && p.subscriptions.mrr).toEqual({ usd: 600 });
  });

  it("refuses a reply in another mode, or one that doesn't say", () => {
    expect(() => parsePayments(reply({ mode: "test" }), "live")).toThrow("aren't shown");
    expect(() => parsePayments(reply(), "test")).toThrow("aren't shown");
    // An older admin-insights: no mode, and its key may be the sandbox's.
    expect(() => parsePayments(reply({ mode: undefined }), "live")).toThrow("aren't shown");
  });

  it("rejects bad currencies", () => {
    expect(() => parsePayments(reply({ revenue: { ok: true, paid: { "<b>": 1 }, invoices: 1, daily: [] } }), "live")).toThrow();
  });
});

describe("helpers", () => {
  it("works out changes and percents", () => {
    expect(change({ current: 15, previous: 10 })).toBe(50);
    expect(change({ current: 3, previous: 0 })).toBeNull();
    expect(percent(1, 3)).toBe(33);
    expect(percent(1, 0)).toBeNull();
  });

  it("picks clean axis ticks", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(95)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(1)).toEqual([0, 1]);
  });

  it("formats numbers and money", () => {
    expect(compact(1234)).toBe("1,234");
    expect(compact(12500)).toBe("12.5K");
    expect(formatMoneyMap({ usd: 1250 })).toBe("$12.50");
    expect(formatMoneyMap({})).toBe("$0.00");
    expect(formatMoneyMap({ usd: 300, jpy: 450 })).toBe("$3.00 + ¥450");
  });

  it("lists every day in a range", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  it("flags games worth a look", () => {
    const g: GameRow = {
      gameId: "fat-cat", mode: "daily", loads: 100, starts: 80, finishes: 50, wins: 10, perfects: 0, avgScore: 20,
      loadP50: 400, loadP95: 4000, errors: 6, feedback: 3, cutVotes: 1,
    };
    expect(gameFlags(g).map((f) => f.label)).toEqual(["Hard", "Errors", "Slow", "Cut votes"]);
    expect(gameFlags({ ...g, wins: 40, errors: 0, loadP95: 900, cutVotes: 0 })).toEqual([]);
  });
});

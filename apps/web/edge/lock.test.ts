import { describe, expect, it, vi } from "vitest";
import { puzzleStartsAt } from "../../../packages/core/src/day";
import { handleLocked, type LockConfig, type LockDeps } from "./lock";

const day = (n: number) => JSON.stringify({ puzzleNumber: n, puzzles: [{ puzzleId: `a@${n}` }, { puzzleId: `b@${n}` }] });
const files = {
  ...Object.fromEntries([1, 2, 3, 8, 9, 10, 11, 12].map((n) => [`daily/${n}/manifest.json`, day(n)])),
  "levels/fat-cat/l1.json": '{"level":1}',
  "levels/ranked/l2.json": '{"level":2}',
  "levels/catwalk/l3.json": '{"level":3}',
};
/** Each day's free random game. */
const free = { 9: "levels/fat-cat/l1.json", 10: "levels/ranked/l2.json", 11: "levels/catwalk/l3.json" };
const withFree = (n: number, level: number) => ({ ...JSON.parse(day(n)), freeLevel: { level } });
const TODAY = 10;
const NOON = new Date(puzzleStartsAt(TODAY).getTime() + 12 * 3_600_000);

/** What the database answers for each player; `token` is the whole identity. */
const players: Record<string, { premium?: boolean; dev?: boolean; finished?: string[] }> = {
  free: {},
  finisher: { finished: ["b@8"] },
  subscriber: { premium: true },
  dev: { premium: true, dev: true },
};

function database() {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const player = players[new Headers(init?.headers).get("Authorization")!.slice("Bearer ".length)];
    if (!player) return Response.json({ message: "JWT expired" }, { status: 401 });
    const args = JSON.parse(String(init?.body)) as { puzzle_ids?: string[] };
    const fn = String(url).split("/rpc/")[1];
    if (fn === "is_dev") return Response.json(player.dev === true);
    if (fn === "is_premium") return Response.json(player.premium === true);
    return Response.json(player.premium === true || !!player.finished?.some((id) => args.puzzle_ids!.includes(id)));
  });
}

function site({ now = NOON, config = {}, fetch = database() as LockDeps["fetch"] }: { now?: Date; config?: Partial<LockConfig>; fetch?: LockDeps["fetch"] } = {}) {
  const asset = vi.fn(async (_request: Request) => new Response("public file"));
  const deps: LockDeps = {
    config: { premium: true, devFuture: false, supabaseUrl: "https://db.test", supabaseKey: "key", ...config },
    files, free, asset, now: () => now, fetch,
  };
  const get = async (path: string, token?: string, init: RequestInit = {}) =>
    handleLocked(new Request(`https://purrhaps.io${path}`, { ...init, headers: token ? { Authorization: `Bearer ${token}` } : {} }), deps);
  return { get, asset, fetch: fetch as ReturnType<typeof database> };
}
const manifest = (n: number | string) => `/cdn/daily/${n}/manifest.json`;
const LEVEL = "/cdn/levels/fat-cat/l1.json";

describe("the Premium lock", () => {
  it("serves today to anyone without asking the database", async () => {
    const { get, fetch } = site();
    const res = await get(manifest(TODAY));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(withFree(TODAY, 2));
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 401], ["expired", 401], ["free", 403], ["finisher", 403], ["subscriber", 200], ["dev", 200],
  ])("past day and level for %s: %i", async (token, status) => {
    const { get } = site();
    for (const path of [manifest(9), LEVEL]) {
      const res = await get(path, token);
      expect(res.status, path).toBe(status);
      if (status !== 200) expect(Object.keys(await res.json())).toEqual(["error"]);
    }
  });

  it("reopens the day a player finished, and only that day", async () => {
    const { get, fetch } = site();
    expect((await get(manifest(8), "finisher")).status).toBe(200);
    expect((await get(manifest(1), "finisher")).status).toBe(403);
    // The free window it hands the database is that day's own.
    const args = JSON.parse(String(fetch.mock.calls[0]![1]!.body)) as { free_from: string; free_until: string };
    expect(Date.parse(args.free_from)).toBe(puzzleStartsAt(8).getTime() - 600_000);
    expect(Date.parse(args.free_until)).toBe(puzzleStartsAt(9).getTime() + 600_000);
  });

  it("gives everyone today's free random game with today, and no other level", async () => {
    const { get } = site();
    for (const token of [undefined, "expired", "free", "subscriber"]) {
      expect(await (await get(manifest(TODAY), token)).json(), token).toEqual(withFree(TODAY, 2));
    }
    // Levels asked for directly stay Premium, today's free one included.
    for (const path of ["/cdn/levels/ranked/l2.json", "/cdn/levels/catwalk/l3.json", LEVEL]) {
      expect((await get(path)).status, path).toBe(401);
      expect((await get(path, "free")).status, path).toBe(403);
      expect((await get(path, "subscriber")).status, path).toBe(200);
    }
    // Nothing the browser sends changes which one it is.
    expect(await (await get(`${manifest(TODAY)}?free=levels/fat-cat/l1.json&n=9`)).json()).toEqual(withFree(TODAY, 2));
  });

  it("switches the free random game at midnight, and never hands out another day's", async () => {
    const midnight = puzzleStartsAt(TODAY + 1).getTime();
    const freeAt = async (ms: number, n: number, token?: string) =>
      ((await (await site({ now: new Date(midnight + ms) }).get(manifest(n), token)).json()) as { freeLevel?: { level: number } }).freeLevel?.level;
    expect(await freeAt(-11 * 60_000, TODAY)).toBe(2);
    expect(await freeAt(-11 * 60_000, TODAY + 1)).toBeUndefined();
    // The ten minutes of grace: both days are open, each with its own.
    for (const ms of [-9 * 60_000, 9 * 60_000]) {
      expect(await freeAt(ms, TODAY)).toBe(2);
      expect(await freeAt(ms, TODAY + 1)).toBe(3);
    }
    expect(await freeAt(11 * 60_000, TODAY + 1)).toBe(3);
    // Over: whoever may still open the day gets its three puzzles only.
    expect(await freeAt(11 * 60_000, TODAY, "subscriber")).toBeUndefined();
    const { get } = site();
    expect(await (await get(manifest(8), "finisher")).json()).toEqual(JSON.parse(day(8)));
    // Nor does a dev looking ahead on staging.
    expect(await (await site({ config: { devFuture: true } }).get(manifest(TODAY + 1), "dev")).json()).toEqual(JSON.parse(day(TODAY + 1)));
  });

  it("still serves a day that has no free random game", async () => {
    const early = site({ now: new Date(puzzleStartsAt(1).getTime() + 3_600_000) });
    expect(await (await early.get(manifest(1))).json()).toEqual(JSON.parse(day(1)));
  });

  it("switches days by its own clock, a few minutes loosely", async () => {
    const midnight = puzzleStartsAt(TODAY + 1).getTime();
    const status = async (ms: number, n: number) => (await site({ now: new Date(midnight + ms) }).get(manifest(n))).status;
    expect(await status(-11 * 60_000, TODAY + 1)).toBe(404);
    expect(await status(-9 * 60_000, TODAY + 1)).toBe(200);
    expect(await status(9 * 60_000, TODAY)).toBe(200);
    expect(await status(11 * 60_000, TODAY)).toBe(401);
  });

  it("serves nobody a day before Day 1 starts, then opens days one at a time", async () => {
    const launch = puzzleStartsAt(1).getTime();
    const at = (ms: number) => site({ now: new Date(launch + ms) }).get;
    for (const early of [-24 * 3_600_000, -3_600_000, -11 * 60_000]) {
      for (const token of [undefined, "subscriber", "dev"]) {
        expect(await (await at(early)(manifest(1), token)).json()).toEqual({ error: "not-yet" });
        for (const n of [0, 2, 3]) expect((await at(early)(manifest(n), token)).status).toBe(404);
      }
    }
    const statuses = async (ms: number) => Promise.all([1, 2, 3].map(async (n) => (await at(ms)(manifest(n))).status));
    expect(await statuses(-9 * 60_000)).toEqual([200, 404, 404]);
    expect(await statuses(0)).toEqual([200, 404, 404]);
    expect(await statuses(23 * 3_600_000)).toEqual([200, 404, 404]);
    expect(await statuses(25 * 3_600_000)).toEqual([401, 200, 404]);
  });

  it("keeps later days from everyone on production, admitting only that tomorrow is loaded", async () => {
    const { get } = site();
    for (const token of [undefined, "subscriber", "dev"]) {
      expect(await (await get(manifest(TODAY + 1), token)).json()).toEqual({ error: "not-yet" });
      expect(await (await get(manifest(TODAY + 2), token)).json()).toEqual({ error: "not-found" });
    }
  });

  it("opens later days to devs on staging", async () => {
    const { get } = site({ config: { devFuture: true } });
    expect((await get(manifest(TODAY + 2), "dev")).status).toBe(200);
    expect((await get(manifest(TODAY + 2), "subscriber")).status).toBe(404);
    expect((await get(manifest(TODAY + 2))).status).toBe(404);
  });

  it("stays locked when the database is down or answers oddly, while today still loads", async () => {
    const broken: LockDeps["fetch"][] = [
      async () => { throw new TypeError("network"); },
      async () => new Response("oops", { status: 500 }),
      async () => new Response("<html>"),
    ];
    for (const fetch of broken) {
      const { get } = site({ fetch });
      expect((await get(manifest(9), "subscriber")).status).toBe(503);
      expect((await get(LEVEL, "subscriber")).status).toBe(503);
      expect((await get(manifest(TODAY), "subscriber")).status).toBe(200);
    }
    const { get } = site({ fetch: async () => Response.json("true") });
    expect((await get(manifest(9), "subscriber")).status).toBe(403);
  });

  it("answers odd spellings of a locked path with nothing", async () => {
    const { get, asset } = site();
    for (const path of [
      "/cdn/daily/09/manifest.json", "/cdn/daily/9/manifest.json/", "/cdn/daily//9/manifest.json", "/cdn/daily/%39/manifest.json",
      "/cdn/daily/9/MANIFEST.json", "/cdn/daily/9.0/manifest.json", "/cdn/levels/fat-cat/l1.json/", "/cdn/levels/fat-cat%2Fl1.json",
      "/cdn/daily/__proto__/manifest.json", "/cdn/levels/constructor/l1.json",
    ]) expect((await get(path)).status, path).toBe(404);
    expect((await get(`${manifest(9)}?n=${TODAY}`)).status).toBe(401);
    expect((await get(manifest(9), undefined, { method: "HEAD" })).status).toBe(401);
    expect((await get(manifest(9), "subscriber", { method: "POST" })).status).toBe(405);
    expect(asset).not.toHaveBeenCalled();
  });

  it("never lets a puzzle be cached or shared between players", async () => {
    const { get } = site();
    expect((await get(manifest(9), undefined, { method: "POST" })).headers.get("X-Content-Type-Options")).toBe("nosniff");
    for (const res of [await get(manifest(TODAY)), await get(manifest(9), "subscriber"), await get(manifest(9))]) {
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
      expect(res.headers.get("Vary")).toBe("Authorization");
      expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
    }
  });

  it("leaves the catalogs public, and everything when Premium is off", async () => {
    expect(await (await site().get("/cdn/daily/catalog.json")).text()).toBe("public file");
    expect(await (await site({ config: { premium: false } }).get(manifest(9))).text()).toBe("public file");
  });
});

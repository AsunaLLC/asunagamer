import { dateForPuzzleNumber, manifestPath, puzzleStartsAt } from "@purrhaps/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const URL = `/cdn/${manifestPath(3)}`;
const slot = (n: number, id: string, version = "0.1.0") => ({
  slot: n, game: { id, version }, puzzleId: id, title: id, maxTries: 3, rules: "Play.", puzzle: {},
});
const manifest = (version: string) => ({
  schemaVersion: 2,
  puzzleNumber: 3,
  date: dateForPuzzleNumber(3),
  puzzles: [slot(1, "fat-cat", version), slot(2, "ricochet"), slot(3, "ranked")],
});
const versionOf = (m: { puzzles: { game: { version: string } }[] }) => m.puzzles[0]!.game.version;

let served = manifest("0.1.0");
let session: Map<string, string>;
let boot: Record<string, unknown>;
const fetchMock = vi.fn(async () => new Response(JSON.stringify(served)));

async function cdn() {
  return import("./cdn");
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: puzzleStartsAt(3).getTime() + 10 * 3_600_000, toFake: ["Date"] });
  served = manifest("0.1.0");
  session = new Map();
  boot = {};
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", {
    __purrhapsBoot: boot,
    sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => session.set(k, v) },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchManifest", () => {
  it("uses the boot script's request, then memory, without asking again", async () => {
    boot[URL] = { at: Date.now(), res: Promise.resolve(new Response(JSON.stringify(manifest("0.1.0")))) };
    const { fetchManifest } = await cdn();
    expect(versionOf(await fetchManifest(3))).toBe("0.1.0");
    expect(versionOf(await fetchManifest(3))).toBe("0.1.0");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(boot).toEqual({});
  });

  it("never revives a boot response left over by a session hit", async () => {
    session.set(`purrhaps:cdn:${URL}`, JSON.stringify({ at: Date.now() - 2 * 60_000, raw: JSON.stringify(manifest("0.1.0")) }));
    boot[URL] = { at: Date.now(), res: Promise.resolve(new Response(JSON.stringify(manifest("0.1.0")))) };
    const { fetchManifest } = await cdn();
    expect(versionOf(await fetchManifest(3))).toBe("0.1.0");

    served = manifest("0.2.0");
    vi.setSystemTime(Date.now() + 9 * 60_000);
    expect(versionOf(await fetchManifest(3))).toBe("0.2.0");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks again when the boot request failed", async () => {
    boot[URL] = { at: Date.now(), res: Promise.reject(new Error("offline")) };
    const { fetchManifest } = await cdn();
    expect(versionOf(await fetchManifest(3))).toBe("0.1.0");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("recheckManifest", () => {
  it("refetches a reused copy older than 30 s and reports only real changes", async () => {
    const { fetchManifest, recheckManifest } = await cdn();
    await fetchManifest(3);
    expect(await recheckManifest(3)).toBeNull(); // still young
    vi.setSystemTime(Date.now() + 60_000);
    expect(await recheckManifest(3)).toBeNull(); // unchanged
    served = manifest("0.2.0");
    vi.setSystemTime(Date.now() + 60_000);
    expect((await recheckManifest(3))?.puzzles[0]?.game.version).toBe("0.2.0");
    expect(versionOf(await fetchManifest(3))).toBe("0.2.0");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("with the Premium lock on", () => {
  const day = (n: number, version = "0.1.0") => ({ ...manifest(version), puzzleNumber: n });
  const refusal = (status: number, error: string) => Response.json({ error }, { status });
  let answers: Record<string, () => Response>;
  let asked: { url: string; auth: string | null }[];
  let saved: Map<string, Response>;

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "key");
    vi.stubEnv("NEXT_PUBLIC_PREMIUM", "on");
    vi.doMock("./supabase", () => ({ accessToken: async () => "player-token" }));
    asked = [];
    saved = new Map();
    answers = { "/cdn/daily/catalog.json": () => Response.json({ schemaVersion: 2, days: [] }) };
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      asked.push({ url, auth: new Headers(init?.headers).get("Authorization") });
      return answers[url]?.() ?? new Response("<h1>404</h1>", { status: 404, headers: { "Content-Type": "text/html" } });
    });
    vi.stubGlobal("caches", {
      open: async () => ({
        match: async (k: string) => saved.get(k)?.clone(),
        put: async (k: string, r: Response) => void saved.set(k, r),
      }),
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("./supabase");
  });

  it("asks for today as nobody, and for a past day as the player", async () => {
    answers[`/cdn/${manifestPath(3)}`] = () => Response.json(day(3));
    answers[`/cdn/${manifestPath(2)}`] = () => refusal(403, "premium");
    const { fetchManifest, PremiumRequiredError } = await cdn();
    await fetchManifest(3);
    await expect(fetchManifest(2)).rejects.toBeInstanceOf(PremiumRequiredError);
    expect(asked).toEqual([
      { url: `/cdn/${manifestPath(3)}`, auth: null },
      { url: `/cdn/${manifestPath(2)}`, auth: "Bearer player-token" },
    ]);
  });

  it("reopens a past day from this device's copy, on the game versions served now", async () => {
    const { saveDay } = await import("./savedDays");
    const { fetchManifest } = await cdn();
    await saveDay(day(2) as never);
    const now = day(2, "0.2.0");
    answers["/cdn/daily/catalog.json"] = () => Response.json({
      schemaVersion: 2,
      days: [{ puzzleNumber: 2, date: dateForPuzzleNumber(2), puzzles: now.puzzles.map(({ rules: _r, puzzle: _p, ...rest }) => rest) }],
    });
    expect(versionOf(await fetchManifest(2))).toBe("0.2.0");
    expect(asked.map((a) => a.url)).toEqual(["/cdn/daily/catalog.json"]);
  });

  it("reopens this device's copy when its slow clock still calls an ended day today", async () => {
    const { saveDay } = await import("./savedDays");
    const { fetchManifest, PremiumRequiredError } = await cdn();
    answers[`/cdn/${manifestPath(3)}`] = () => refusal(401, "sign-in");
    await expect(fetchManifest(3)).rejects.toBeInstanceOf(PremiumRequiredError);
    await saveDay(day(3) as never);
    expect((await fetchManifest(3)).puzzleNumber).toBe(3);
  });

  it("tells a missing puzzle from a lock that isn't answering, and opens today's backup then", async () => {
    answers[`/cdn/${manifestPath(9)}`] = () => refusal(404, "not-found");
    vi.doMock("./backupDay", () => ({ fetchBackupDay: async (n: number) => day(n) }));
    const { fetchManifest, fetchLevelManifest, PuzzleNotFoundError } = await cdn();
    await expect(fetchManifest(9)).rejects.toBeInstanceOf(PuzzleNotFoundError);
    // When the Function can't run, Cloudflare serves the export's placeholder, or its plain 404 page.
    for (const n of [2, 3]) answers[`/cdn/${manifestPath(n)}`] = () => Response.json({ error: "unavailable" });
    await expect(fetchManifest(2)).rejects.toThrow("isn't answering");
    await expect(fetchLevelManifest("fat-cat", "l1")).rejects.toThrow("isn't answering");
    expect((await fetchManifest(3)).puzzleNumber).toBe(3);
    vi.doUnmock("./backupDay");
  });
});

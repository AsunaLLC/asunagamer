import { manifestPath } from "@purrhaps/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const URL = `/cdn/${manifestPath(3)}`;
const slot = (n: number, id: string, version = "0.1.0") => ({
  slot: n, game: { id, version }, puzzleId: id, title: id, maxTries: 3, rules: "Play.", puzzle: {},
});
const manifest = (version: string) => ({
  schemaVersion: 2,
  puzzleNumber: 3,
  date: "2026-12-18",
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
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 18, 18), toFake: ["Date"] });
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

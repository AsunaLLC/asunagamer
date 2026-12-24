import { catalogPath, type GameRef, manifestPath, parseCatalog } from "../packages/core/src/index";

export interface LiveDay {
  /** The deployment announces the day: it is in the public catalog. */
  listed: boolean;
  games: GameRef[];
  /** Anyone can open it now, it is deployed but waits for its midnight, or it isn't there (or needs Premium). */
  puzzles: "open" | "waiting" | "missing";
  /** The site answered that it has no such day, rather than failing to answer. */
  undeployed: boolean;
}

/**
 * What a site shows the public about a day. The catalog says what was
 * deployed: the lock's Function carries the whole queue, so the puzzles alone
 * would look released before any deploy.
 */
export async function liveDay(site: string, n: number): Promise<LiveDay> {
  const get = (path: string) => fetch(`${site.replace(/\/$/, "")}/cdn/${path}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const [catalog, manifest] = await Promise.all([get(catalogPath()), get(manifestPath(n))]);
  if (!catalog.ok) throw new Error(`${site}: catalog HTTP ${catalog.status}`);
  const day = parseCatalog(await catalog.json()).days.find((d) => d.puzzleNumber === n);
  const refusal = manifest.status === 404 ? await manifest.json().catch(() => null) as { error?: unknown } | null : null;
  return {
    listed: !!day,
    games: day?.puzzles.map((p) => p.game) ?? [],
    puzzles: manifest.ok ? "open" : refusal?.error === "not-yet" ? "waiting" : "missing",
    undeployed: refusal?.error === "not-found",
  };
}

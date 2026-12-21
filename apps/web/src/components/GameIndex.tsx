"use client";

/**
 * Dev tier only: every game in the published days or the level library, each
 * with a link to every puzzle it has, playable in any order (`?unlock=1`), and
 * to every library level (played on the spin page). Everyone else gets a
 * plain "not available" and the catalog is never fetched for them.
 */

import type { CatalogDay, LevelCatalog, PuzzleStatus } from "@purrhaps/core";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchCatalog, fetchLevelCatalog, prefetchGame } from "@/lib/cdn";
import { useDev } from "@/lib/dev";
import { playPath, readDayProgress } from "@/lib/progress";
import { Wordmark } from "./Mascot";

interface GamePuzzle {
  puzzleNumber: number;
  slot: number;
  version: string;
  status: PuzzleStatus;
}

interface GameEntry {
  id: string;
  title: string;
  tagline?: string;
  version: string;
  puzzles: GamePuzzle[];
  levels: { id: string; name: string }[];
  /** The game version the level library plays (it can be newer than the last daily puzzle's). */
  levelVersion?: string;
}

type IndexLoad = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; games: GameEntry[] };

/**
 * Group the catalog's puzzles by game, in the order each game first appears. Reads localStorage.
 * `taglines` are the games' own (from the level catalog): a day's tagline pitches only its
 * puzzle ("Rank eight countries..."), so it is the fallback, not the game's description.
 */
function groupByGame(days: readonly CatalogDay[], taglines: ReadonlyMap<string, string> = new Map()): GameEntry[] {
  const games = new Map<string, GameEntry>();
  for (const day of days) {
    for (const p of readDayProgress(day.puzzleNumber, day.puzzles)) {
      const { game, title, tagline, slot } = p.summary;
      let entry = games.get(game.id);
      if (!entry) {
        entry = { id: game.id, title, version: game.version, puzzles: [], levels: [] };
        games.set(game.id, entry);
      }
      // The latest appearance names the game and its current version.
      entry.title = title;
      entry.version = game.version;
      const own = taglines.get(game.id);
      if (own) entry.tagline = own;
      else if (tagline) entry.tagline = tagline;
      entry.puzzles.push({ puzzleNumber: day.puzzleNumber, slot, version: game.version, status: p.status });
    }
  }
  return [...games.values()];
}

/** Add each game's library levels; a game with levels but no daily puzzle yet gets its own entry. */
function withLevels(games: GameEntry[], levels: LevelCatalog | null): GameEntry[] {
  if (!levels) return games;
  const byId = new Map(games.map((g) => [g.id, g]));
  for (const g of levels.games) {
    let entry = byId.get(g.game.id);
    if (!entry) {
      entry = { id: g.game.id, title: g.title, version: g.game.version, puzzles: [], levels: [] };
      if (g.tagline) entry.tagline = g.tagline;
      byId.set(entry.id, entry);
      games.push(entry);
    }
    entry.levels = g.levels.map((l) => ({ id: l.id, name: l.name }));
    entry.levelVersion = g.game.version;
  }
  return games;
}

const STATUS_LABEL: Record<PuzzleStatus, string> = {
  unplayed: "not played",
  "in-progress": "in progress",
  won: "won",
  lost: "lost",
};

export function GameIndex() {
  const dev = useDev();
  const isDev = dev.status === "ready" && dev.dev;
  const denied = dev.status === "ready" && !dev.dev;
  const [load, setLoad] = useState<IndexLoad>({ status: "loading" });

  useEffect(() => {
    if (!isDev) return;
    let cancelled = false;
    const refresh = () =>
      Promise.all([fetchCatalog(), fetchLevelCatalog().catch(() => null)])
        .then(([catalog, levels]) => {
          const taglines = new Map(
            (levels?.games ?? []).flatMap((g) => (g.tagline ? [[g.game.id, g.tagline] as const] : [])),
          );
          if (!cancelled) setLoad({ status: "ready", games: withLevels(groupByGame(catalog.days, taglines), levels) });
        })
        .catch((err: Error) => {
          if (!cancelled) setLoad({ status: "error", message: err.message });
        });
    void refresh();
    // Returning from a game: show what was just played.
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [isDev]);

  return (
    <div className="page">
      <header className="site-header">
        <Link href="/" className="wordmark home-link">
          <Wordmark />
        </Link>
        <div className="header-end">
          <Link href="/" className="header-back-link">
            ← Today
          </Link>
        </div>
      </header>

      <main className="browser">
        <section className="browser-hero" aria-labelledby="game-index-title">
          <div className="browser-heading-row">
            <h1 id="game-index-title" className="browser-title">
              All games
            </h1>
            {isDev && load.status === "ready" && <span className="browser-tally">{load.games.length} games</span>}
          </div>
          {!denied && <p className="muted">For testing: open any puzzle or level of any game, in any order.</p>}
        </section>

        {denied && (
          <section className="browser-empty" data-testid="all-games-unavailable">
            <p className="browser-empty-title">This page isn&apos;t available</p>
            <p className="muted">Today&apos;s puzzles are on the home page.</p>
            <Link href="/" className="ghost-button">
              Back to today
            </Link>
          </section>
        )}

        {!denied && (!isDev || load.status === "loading") && (
          <div className="browser-skeletons" aria-busy="true" aria-label="Loading games">
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
          </div>
        )}

        {isDev && load.status === "error" && (
          <section className="browser-empty" role="alert">
            <p className="browser-empty-title">Could not load the list of games</p>
            <p className="muted">{load.message}</p>
          </section>
        )}

        {isDev && load.status === "ready" && (
          <ol className="game-list" aria-label="Games">
            {load.games.map((game) => (
              <li key={game.id} className="game-index-card" data-game-id={game.id}>
                <div className="game-index-head">
                  <span className="game-title">{game.title}</span>
                  <span className="game-index-id">
                    {game.id} v{game.version}
                  </span>
                </div>
                {game.tagline && <span className="game-tagline">{game.tagline}</span>}
                <ul className="game-index-puzzles" aria-label={`${game.title} puzzles`}>
                  {game.puzzles.map((p) => {
                    const done = p.status === "won" || p.status === "lost";
                    // The slot only tells two puzzles apart when the game plays twice that day.
                    const twice = game.puzzles.some((o) => o !== p && o.puzzleNumber === p.puzzleNumber);
                    const warm = () => prefetchGame({ id: game.id, version: p.version }, "high");
                    return (
                      <li key={`${p.puzzleNumber}-${p.slot}`}>
                        <Link
                          href={`${playPath(p.slot, p.puzzleNumber)}&unlock=1`}
                          className="filter-pill"
                          data-status={done ? "complete" : p.status}
                          data-daily={p.puzzleNumber}
                          aria-label={`Daily #${p.puzzleNumber}, puzzle ${p.slot}: ${STATUS_LABEL[p.status]}`}
                          onPointerDown={warm}
                          onFocus={warm}
                        >
                          Daily #{p.puzzleNumber}
                          {twice && ` · puzzle ${p.slot}`}
                        </Link>
                      </li>
                    );
                  })}
                  {game.levels.map((level, i) => {
                    const warm = () => prefetchGame({ id: game.id, version: game.levelVersion ?? game.version }, "high");
                    return (
                      <li key={`level-${level.id}`}>
                        <Link
                          href={`/spin/?game=${encodeURIComponent(game.id)}&level=${encodeURIComponent(level.id)}`}
                          className="filter-pill"
                          data-level={level.id}
                          aria-label={`Level ${i + 1}: ${level.name}`}
                          onPointerDown={warm}
                          onFocus={warm}
                        >
                          Level {i + 1}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </main>
    </div>
  );
}

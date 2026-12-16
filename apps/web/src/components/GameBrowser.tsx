"use client";

import { type CatalogEntry, normalizedScore, type PuzzleResult, type PuzzleStatus } from "@purrhaps/core";
import { CHARACTER, type Mood } from "@purrhaps/theme";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCatalog, prefetchPuzzle, recheckCatalog } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { displayScore, formatPuzzleDate } from "@/lib/format";
import { getResultStore } from "@/lib/storage";
import { PawIcon } from "./Mascot";
import { MewtexSays } from "./MewtexSays";
import { SimulationBanner } from "./SimulationBanner";

type Filter = "all" | "to-play" | "finished";

interface EntryProgress {
  status: PuzzleStatus;
  result: PuzzleResult | null;
}

type BrowserLoad =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; entries: CatalogEntry[]; progress: Record<number, EntryProgress> };

function readProgress(entries: CatalogEntry[]): Record<number, EntryProgress> {
  const store = getResultStore();
  const progress: Record<number, EntryProgress> = {};
  const results = new Map(store.all().map((r) => [r.gameId, r]));
  for (const entry of entries) {
    const result = results.get(entry.game.id) ?? null;
    progress[entry.puzzleNumber] = {
      status: result?.outcome ?? (store.loadGameState(entry.game.id) === null ? "unplayed" : "in-progress"),
      result,
    };
  }
  return progress;
}

function badgeFor(progress: EntryProgress | undefined): { label: string; tone: PuzzleStatus } {
  if (!progress) return { label: "Not played", tone: "unplayed" };
  if (progress.status === "won" && progress.result) {
    return { label: `Won · ${displayScore(progress.result)}`, tone: "won" };
  }
  if (progress.status === "lost" && progress.result) {
    return { label: `Knocked off · ${displayScore(progress.result)}`, tone: "lost" };
  }
  if (progress.status === "in-progress") {
    return { label: "In progress", tone: "in-progress" };
  }
  return { label: "Not played", tone: "unplayed" };
}

function browserReaction(total: number, won: number, inProgress: number): { mood: Mood; line: string } {
  if (total === 0) {
    return { mood: "napping", line: "Nothing in the arcade yet. Still compiling…" };
  }
  if (won === total) {
    return { mood: "won", line: `You beat all ${total}. Clearly a fluke.` };
  }
  if (won > 0) {
    return { mood: "smug", line: `${won} of ${total} beaten. The rest are waiting.` };
  }
  if (inProgress > 0) {
    return { mood: "smug", line: "Unfinished business? Your lives are right where you left them." };
  }
  return { mood: "smug", line: `${total} games, zero mercy. Pick one and try to beat me.` };
}

function triesLabel(maxTries: number): string {
  return maxTries === 1 ? "1 try" : `${maxTries} tries`;
}

export function GameBrowser() {
  const [todayNumber, setTodayNumber] = useState<number | null>(null);
  const [load, setLoad] = useState<BrowserLoad>({ status: "loading" });
  const [filter, setFilter] = useState<Filter>("all");
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  // Clock, catalog fetch, and localStorage reads stay inside useEffect so the
  // statically prerendered page hydrates cleanly without mismatches.
  useEffect(() => {
    setTodayNumber(currentPuzzleNumber());

    let cancelled = false;
    const show = (entries: CatalogEntry[]) => setLoad({ status: "ready", entries, progress: readProgress(entries) });
    fetchCatalog()
      .then((catalog) => {
        if (cancelled) return;
        show(catalog.entries);
        // A copy reused from earlier in this visit may predate a deploy.
        return recheckCatalog().then((fresh) => {
          if (fresh && !cancelled) show(fresh.entries);
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setLoad({ status: "error", message: err.message });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Refresh local play status when returning from a game via browser back/bfcache.
  useEffect(() => {
    const refresh = () => {
      setTodayNumber(currentPuzzleNumber());
      setLoad((current) =>
        current.status === "ready" ? { ...current, progress: readProgress(current.entries) } : current,
      );
    };
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const entries = load.status === "ready" ? load.entries : [];
  const progress = load.status === "ready" ? load.progress : {};
  const list = useRef<HTMLOListElement>(null);

  // Fetch a game's manifest and bundle as soon as its card is on screen, so
  // tapping it opens the game straight away. Touching a card (below) does the
  // same at high priority, which also covers players on data saver.
  useEffect(() => {
    const rows = list.current?.querySelectorAll<HTMLElement>("[data-puzzle-number]");
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!rows || saveData || typeof IntersectionObserver === "undefined") return;
    const byNumber = new Map(entries.map((e) => [e.puzzleNumber, e]));
    const observer = new IntersectionObserver((seen) => {
      for (const { isIntersecting, target } of seen) {
        const entry = byNumber.get(Number((target as HTMLElement).dataset.puzzleNumber));
        if (!isIntersecting || !entry) continue;
        observer.unobserve(target);
        prefetchPuzzle(entry);
      }
    });
    rows.forEach((row) => observer.observe(row));
    return () => observer.disconnect();
  }, [entries, filter]);

  let wonCount = 0;
  let finishedCount = 0;
  let inProgressCount = 0;
  for (const entry of entries) {
    const status = progress[entry.puzzleNumber]?.status ?? "unplayed";
    if (status === "won") {
      wonCount++;
      finishedCount++;
    } else if (status === "lost") {
      finishedCount++;
    } else if (status === "in-progress") {
      inProgressCount++;
    }
  }
  const toPlayCount = entries.length - finishedCount;

  const visibleEntries = entries.filter((entry) => {
    const status = progress[entry.puzzleNumber]?.status ?? "unplayed";
    if (filter === "to-play") return status === "unplayed" || status === "in-progress";
    if (filter === "finished") return status === "won" || status === "lost";
    return true;
  });

  const reaction =
    load.status === "ready"
      ? browserReaction(entries.length, wonCount, inProgressCount)
      : load.status === "error"
        ? { mood: "error" as const, line: "Catalog crashed. Blame the cables." }
        : null;

  return (
    <div className="page">
      <SimulationBanner />
      <header className="site-header">
        <Link href="/" className="wordmark home-link">
          {SITE_NAME}
        </Link>
        <Link href="/" className="header-back-link">
          ← Today
        </Link>
      </header>

      <main className="browser" data-today-puzzle={todayNumber ?? undefined}>
        <section className="browser-hero" aria-labelledby="browser-title">
          <div className="browser-heading-row">
            <h1 id="browser-title" className="browser-title">
              All games
            </h1>
            {load.status === "ready" && (
              <span className="browser-tally" aria-label={`${wonCount} of ${entries.length} games won`}>
                <PawIcon /> {wonCount}/{entries.length} solved
              </span>
            )}
          </div>
          {reaction && <MewtexSays mood={reaction.mood} line={reaction.line} />}
        </section>

        {load.status === "loading" && (
          <div className="browser-skeletons" aria-busy="true" aria-label="Loading games">
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
          </div>
        )}

        {load.status === "error" && (
          <section className="browser-empty" role="alert">
            <p className="browser-empty-title">Could not load the game list</p>
            <p className="muted">{load.message}</p>
            <button type="button" className="primary-button" onClick={retry}>
              Try again
            </button>
          </section>
        )}

        {load.status === "ready" && entries.length === 0 && (
          <section className="browser-empty">
            <p className="browser-empty-title">No games published yet</p>
            <p className="muted">{CHARACTER.name} is still writing the first puzzle.</p>
            <Link href="/" className="ghost-button">
              Back to today
            </Link>
          </section>
        )}

        {load.status === "ready" && entries.length > 0 && (
          <>
            <div className="filter-bar" role="group" aria-label="Filter games">
              <button
                type="button"
                className="filter-pill"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                All ({entries.length})
              </button>
              <button
                type="button"
                className="filter-pill"
                aria-pressed={filter === "to-play"}
                onClick={() => setFilter("to-play")}
              >
                To play ({toPlayCount})
              </button>
              <button
                type="button"
                className="filter-pill"
                aria-pressed={filter === "finished"}
                onClick={() => setFilter("finished")}
              >
                Finished ({finishedCount})
              </button>
            </div>

            {visibleEntries.length === 0 ? (
              <section className="browser-empty">
                <p className="browser-empty-title">
                  {filter === "finished" ? "No finished games yet" : "You finished every game!"}
                </p>
                <p className="muted">
                  {filter === "finished"
                    ? "Pick any game from the list and take a shot."
                    : `${CHARACTER.name} is already plotting tomorrow's revenge.`}
                </p>
                <button type="button" className="ghost-button" onClick={() => setFilter("all")}>
                  Show all games
                </button>
              </section>
            ) : (
              <ol ref={list} className="game-list" aria-label="Published games">
                {visibleEntries.map((entry) => {
                  const itemProgress = progress[entry.puzzleNumber];
                  const badge = badgeFor(itemProgress);
                  const isToday = todayNumber !== null && entry.puzzleNumber === todayNumber;

                  return (
                    <li key={entry.puzzleNumber}>
                      {/* Client-side navigation: the play page mounts fresh and reuses what was prefetched here. */}
                      <Link
                        href={`/play/?n=${entry.puzzleNumber}`}
                        onPointerDown={() => prefetchPuzzle(entry, "high")}
                        onFocus={() => prefetchPuzzle(entry, "high")}
                        onMouseEnter={() => prefetchPuzzle(entry, "high")}
                        className={`game-row game-row-${badge.tone}${isToday ? " is-today" : ""}`}
                        data-puzzle-number={entry.puzzleNumber}
                        data-game-id={entry.game.id}
                        data-status={badge.tone}
                      >
                        <span className="game-stamp">#{entry.puzzleNumber}</span>
                        <span className="game-info">
                          <span className="game-row-head">
                            <span className="game-title">{entry.title}</span>
                            <span className={`status-pill status-pill-${badge.tone}`}>{badge.label}</span>
                          </span>
                          {entry.tagline && <span className="game-tagline">{entry.tagline}</span>}
                          <span className="game-meta">
                            <span>
                              {formatPuzzleDate(entry.puzzleNumber)} · {itemProgress?.result
                                ? `Best: ${normalizedScore(itemProgress.result)}/100`
                                : triesLabel(entry.maxTries)}
                            </span>
                            {isToday && <span className="today-tag">Today</span>}
                          </span>
                        </span>
                        <span className="game-go" aria-hidden="true">
                          →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        )}
      </main>
    </div>
  );
}

"use client";

import { type CatalogDay, PUZZLES_PER_DAY } from "@purrhaps/core";
import { CHARACTER, type Mood } from "@purrhaps/theme";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { fetchCatalog } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { formatPuzzleDate } from "@/lib/format";
import { dayComplete, nextSlot, playHref, readDayProgress, type SlotProgress } from "@/lib/progress";
import { PawIcon } from "./Mascot";
import { MewtexSays } from "./MewtexSays";
import { SimulationBanner } from "./SimulationBanner";

type Filter = "all" | "to-play" | "finished";

type DayStatus = "unplayed" | "in-progress" | "complete";

type BrowserLoad =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; days: CatalogDay[]; progress: Record<number, SlotProgress[]> };

function readProgress(days: CatalogDay[]): Record<number, SlotProgress[]> {
  const progress: Record<number, SlotProgress[]> = {};
  for (const day of days) progress[day.puzzleNumber] = readDayProgress(day.puzzleNumber, day.puzzles);
  return progress;
}

function dayStatus(progress: SlotProgress[] | undefined): DayStatus {
  if (!progress) return "unplayed";
  if (dayComplete(progress)) return "complete";
  return progress.some((p) => p.status !== "unplayed") ? "in-progress" : "unplayed";
}

function badgeFor(progress: SlotProgress[] | undefined): { label: string; tone: string } {
  const status = dayStatus(progress);
  const finished = progress?.filter((p) => p.result).length ?? 0;
  if (status === "complete") {
    const won = progress!.filter((p) => p.result?.outcome === "won").length;
    return { label: `Done · ${won}/${PUZZLES_PER_DAY} beaten`, tone: won > 0 ? "won" : "lost" };
  }
  if (status === "in-progress") return { label: `${finished}/${PUZZLES_PER_DAY} done`, tone: "in-progress" };
  return { label: "Not played", tone: "unplayed" };
}

function browserReaction(total: number, complete: number, inProgress: number): { mood: Mood; line: string } {
  if (total === 0) {
    return { mood: "napping", line: "Nothing in the arcade yet. Still compiling…" };
  }
  if (complete === total) {
    return { mood: "won", line: `You finished all ${total} days. Clearly a fluke.` };
  }
  if (complete > 0) {
    return { mood: "smug", line: `${complete} of ${total} days done. The rest are waiting.` };
  }
  if (inProgress > 0) {
    return { mood: "smug", line: "Unfinished business? Your lives are right where you left them." };
  }
  return { mood: "smug", line: `${total * PUZZLES_PER_DAY} puzzles, zero mercy. Pick a day and try to beat me.` };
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
    fetchCatalog()
      .then((catalog) => {
        if (cancelled) return;
        setLoad({ status: "ready", days: catalog.days, progress: readProgress(catalog.days) });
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
        current.status === "ready" ? { ...current, progress: readProgress(current.days) } : current,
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

  const days = load.status === "ready" ? load.days : [];
  const progress = load.status === "ready" ? load.progress : {};

  let completeCount = 0;
  let inProgressCount = 0;
  for (const day of days) {
    const status = dayStatus(progress[day.puzzleNumber]);
    if (status === "complete") completeCount++;
    else if (status === "in-progress") inProgressCount++;
  }
  const toPlayCount = days.length - completeCount;

  const visibleDays = days.filter((day) => {
    const status = dayStatus(progress[day.puzzleNumber]);
    if (filter === "to-play") return status !== "complete";
    if (filter === "finished") return status === "complete";
    return true;
  });

  const reaction =
    load.status === "ready"
      ? browserReaction(days.length, completeCount, inProgressCount)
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
              All days
            </h1>
            {load.status === "ready" && (
              <span className="browser-tally" aria-label={`${completeCount} of ${days.length} days complete`}>
                <PawIcon /> {completeCount}/{days.length} complete
              </span>
            )}
          </div>
          {reaction && <MewtexSays mood={reaction.mood} line={reaction.line} />}
        </section>

        {load.status === "loading" && (
          <div className="browser-skeletons" aria-busy="true" aria-label="Loading days">
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
          </div>
        )}

        {load.status === "error" && (
          <section className="browser-empty" role="alert">
            <p className="browser-empty-title">Could not load the list of days</p>
            <p className="muted">{load.message}</p>
            <button type="button" className="primary-button" onClick={retry}>
              Try again
            </button>
          </section>
        )}

        {load.status === "ready" && days.length === 0 && (
          <section className="browser-empty">
            <p className="browser-empty-title">No days published yet</p>
            <p className="muted">{CHARACTER.name} is still writing the first puzzle.</p>
            <Link href="/" className="ghost-button">
              Back to today
            </Link>
          </section>
        )}

        {load.status === "ready" && days.length > 0 && (
          <>
            <div className="filter-bar" role="group" aria-label="Filter days">
              <button
                type="button"
                className="filter-pill"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                All ({days.length})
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
                Finished ({completeCount})
              </button>
            </div>

            {visibleDays.length === 0 ? (
              <section className="browser-empty">
                <p className="browser-empty-title">
                  {filter === "finished" ? "No finished days yet" : "You finished every day!"}
                </p>
                <p className="muted">
                  {filter === "finished"
                    ? "Pick any day from the list and take a shot."
                    : `${CHARACTER.name} is already plotting tomorrow's revenge.`}
                </p>
                <button type="button" className="ghost-button" onClick={() => setFilter("all")}>
                  Show all days
                </button>
              </section>
            ) : (
              <ol className="game-list" aria-label="Published days">
                {visibleDays.map((day) => {
                  const dayProgress = progress[day.puzzleNumber];
                  const badge = badgeFor(dayProgress);
                  const isToday = todayNumber !== null && day.puzzleNumber === todayNumber;
                  const slot = (dayProgress && nextSlot(dayProgress)) ?? 1;

                  return (
                    <li key={day.puzzleNumber}>
                      {/* Plain <a> ensures a clean reload when jumping between /play/?n= puzzles. */}
                      <a
                        href={playHref(slot, day.puzzleNumber)}
                        className={`game-row game-row-${badge.tone}${isToday ? " is-today" : ""}`}
                        data-puzzle-number={day.puzzleNumber}
                        data-game-ids={day.puzzles.map((p) => p.game.id).join(" ")}
                        data-status={dayStatus(dayProgress)}
                      >
                        <span className="game-stamp">#{day.puzzleNumber}</span>
                        <span className="game-info">
                          <span className="game-row-head">
                            <span className="game-title">{day.puzzles.map((p) => p.title).join(" · ")}</span>
                            <span className={`status-pill status-pill-${badge.tone}`}>{badge.label}</span>
                          </span>
                          {day.note && <span className="game-tagline">{day.note}</span>}
                          <span className="game-meta">
                            <span>{formatPuzzleDate(day.puzzleNumber)}</span>
                            {isToday && <span className="today-tag">Today</span>}
                          </span>
                        </span>
                        <span className="game-go" aria-hidden="true">
                          →
                        </span>
                      </a>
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

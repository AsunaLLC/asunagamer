"use client";

import { type CatalogDay, PUZZLES_PER_DAY, scoreTier, type ScoreTier, TIER_LABELS } from "@purrhaps/core";
import { CHARACTER, type Mood } from "@purrhaps/theme";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchCatalog, prefetchPuzzle, recheckCatalog } from "@/lib/cdn";
import { dayAccess, premiumOnlyAccess, showsDay } from "@/lib/access";
import { PREMIUM_ENABLED, SITE_NAME } from "@/lib/config";
import { useMusicScene } from "@/lib/useSound";
import { currentPuzzleNumber } from "@/lib/day";
import { useDevTier } from "@/lib/dev";
import { formatPuzzleDate } from "@/lib/format";
import { dayComplete, dayTier, nextSlot, playPath, readDayProgress, type SlotProgress } from "@/lib/progress";
import { usePremium } from "@/lib/premium";
import { RESULTS_CHANGED } from "@/lib/sync";
import { LockIcon } from "./LockIcon";
import { PremiumGate } from "./PremiumGate";
import { PawIcon, Wordmark } from "./Mascot";
import { MewtexSays } from "./MewtexSays";
import { SoundButton } from "./SoundButton";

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

function badgeFor(progress: SlotProgress[] | undefined): { label: string; tone: string; tier?: ScoreTier } {
  const status = dayStatus(progress);
  const finished = progress?.filter((p) => p.result).length ?? 0;
  if (status === "complete") {
    const won = progress!.filter((p) => p.result?.outcome === "won").length;
    const tier = dayTier(progress!) ?? undefined;
    // Finished is finished: wins and losses show in the day's results, not as "2/3" that reads as unplayed.
    // The pill's colour is the day's tier, so it says which one.
    return { label: tier ? `All ${PUZZLES_PER_DAY} done · ${TIER_LABELS[tier]}` : `All ${PUZZLES_PER_DAY} done`, tone: won > 0 ? "won" : "lost", tier };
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

export function GameBrowser({ children }: { children: ReactNode }) {
  const [todayNumber, setTodayNumber] = useState<number | null>(null);
  const premium = usePremium();
  /** All days is Premium: without it, the list gives way to the Premium sheet. While checking, it keeps loading. */
  const access = premiumOnlyAccess({ enabled: PREMIUM_ENABLED, premium });
  const devTier = useDevTier();
  useMusicScene("full");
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
    const show = (days: CatalogDay[]) => setLoad({ status: "ready", days, progress: readProgress(days) });
    fetchCatalog()
      .then((catalog) => {
        if (cancelled) return;
        show(catalog.days);
        // A copy reused from earlier in this visit may predate a deploy.
        return recheckCatalog().then((fresh) => {
          if (fresh && !cancelled) show(fresh.days);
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
        current.status === "ready" ? { ...current, progress: readProgress(current.days) } : current,
      );
    };
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    // An account sync or sign-out changed this device's results.
    window.addEventListener(RESULTS_CHANGED, refresh);
    return () => {
      window.removeEventListener(RESULTS_CHANGED, refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // Days after today are listed for the dev tier only (kept stable: the prefetch effect below watches `days`).
  const { enabled: devTierOn, dev } = devTier;
  const isDev = dev.status === "ready" && dev.dev;
  const days = useMemo(() => {
    if (load.status !== "ready") return [];
    const tier = { enabled: devTierOn, dev: { status: "ready", dev: isDev } } as const;
    return load.days.filter((d) => showsDay(d.puzzleNumber, todayNumber ?? 0, tier));
  }, [load, todayNumber, devTierOn, isDev]);
  const progress = load.status === "ready" ? load.progress : {};
  const list = useRef<HTMLOListElement>(null);

  // Fetch a day's manifest and the bundle of the puzzle it opens on as soon as
  // its card is on screen, so tapping it opens the game straight away.
  // Touching a card (below) warms the whole day at high priority, which also
  // covers players on data saver.
  useEffect(() => {
    const rows = list.current?.querySelectorAll<HTMLElement>("[data-puzzle-number]");
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!rows || saveData || typeof IntersectionObserver === "undefined") return;
    const byNumber = new Map(days.map((d) => [d.puzzleNumber, d]));
    const observer = new IntersectionObserver((seen) => {
      for (const { isIntersecting, target } of seen) {
        const day = byNumber.get(Number((target as HTMLElement).dataset.puzzleNumber));
        if (!isIntersecting || !day) continue;
        observer.unobserve(target);
        const dayProgress = progress[day.puzzleNumber];
        prefetchPuzzle(day, "low", (dayProgress && nextSlot(dayProgress)) ?? 1, false);
      }
    });
    rows.forEach((row) => observer.observe(row));
    return () => observer.disconnect();
    // Progress only picks which bundle goes first; re-observing on every refresh isn't worth it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, filter]);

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
      <header className="site-header">
        <Link href="/" className="wordmark home-link">
          <Wordmark />
        </Link>
        <div className="header-end">
          <Link href="/" className="header-back-link">
            ← Today
          </Link>
          <SoundButton />
        </div>
      </header>

      <main className="browser" data-today-puzzle={todayNumber ?? undefined}>
        <section className="browser-hero" aria-labelledby="browser-title">
          <div className="browser-heading-row">
            <h1 id="browser-title" className="browser-title">
              All days
            </h1>
            {access === "open" && load.status === "ready" && (
              <span className="browser-tally" aria-label={`${completeCount} of ${days.length} days complete`}>
                <PawIcon /> {completeCount}/{days.length} complete
              </span>
            )}
          </div>
          {children}
          {access === "open" && reaction && <MewtexSays mood={reaction.mood} line={reaction.line} />}
        </section>

        {access === "premium" && <PremiumGate feature={{ kind: "browse" }} />}

        {access !== "premium" && (access === "checking" || load.status === "loading") && (
          <div className="browser-skeletons" aria-busy="true" aria-label="Loading days">
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
            <div className="game-row-skeleton" />
          </div>
        )}

        {access === "open" && load.status === "error" && (
          <section className="browser-empty" role="alert">
            <p className="browser-empty-title">Could not load the list of days</p>
            <p className="muted">{load.message}</p>
            <button type="button" className="primary-button" onClick={retry}>
              Try again
            </button>
          </section>
        )}

        {access === "open" && load.status === "ready" && days.length === 0 && (
          <section className="browser-empty">
            <p className="browser-empty-title">No days published yet</p>
            <p className="muted">{CHARACTER.name} is still writing the first puzzle.</p>
            <Link href="/" className="ghost-button">
              Back to today
            </Link>
          </section>
        )}

        {access === "open" && load.status === "ready" && days.length > 0 && (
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
              <ol ref={list} className="game-list" aria-label="Published days">
                {visibleDays.map((day) => {
                  const dayProgress = progress[day.puzzleNumber];
                  const badge = badgeFor(dayProgress);
                  const isToday = todayNumber !== null && day.puzzleNumber === todayNumber;
                  const slot = (dayProgress && nextSlot(dayProgress)) ?? 1;
                  const warm = () => prefetchPuzzle(day, "high", slot);
                  const hasAnyResult = dayProgress?.some((p) => p.result) ?? false;
                  const needsPremium =
                    todayNumber !== null &&
                    dayAccess({
                      enabled: PREMIUM_ENABLED,
                      puzzleNumber: day.puzzleNumber,
                      today: todayNumber,
                      progress: dayProgress ?? [],
                      premium,
                      devTier,
                    }) === "premium";
                  const upcoming = todayNumber !== null && day.puzzleNumber > todayNumber;

                  return (
                    <li key={day.puzzleNumber}>
                      {/* Client-side navigation: the play page mounts fresh and reuses what was prefetched here. */}
                      <Link
                        href={playPath(slot, day.puzzleNumber)}
                        onPointerDown={warm}
                        onFocus={warm}
                        onMouseEnter={warm}
                        className={`game-row game-row-${badge.tone}${isToday ? " is-today" : ""}`}
                        data-puzzle-number={day.puzzleNumber}
                        data-game-ids={day.puzzles.map((p) => p.game.id).join(" ")}
                        data-status={dayStatus(dayProgress)}
                        data-tier={badge.tier}
                        data-premium={needsPremium || undefined}
                        data-upcoming={upcoming || undefined}
                      >
                        <span className="game-stamp">#{day.puzzleNumber}</span>
                        <span className="game-info">
                          <span className="game-row-head">
                            <span className="game-title">{day.puzzles.map((p) => p.title).join(" · ")}</span>
                            <span className={`status-pill status-pill-${badge.tone}`} data-tier={badge.tier}>
                              {badge.label}
                            </span>
                            {needsPremium && (
                              <span className="status-pill status-pill-premium">
                                <LockIcon size={12} />
                                Premium
                              </span>
                            )}
                          </span>
                          {day.note && <span className="game-tagline">{day.note}</span>}
                          <span className="game-meta">
                            <span>{formatPuzzleDate(day.puzzleNumber)}</span>
                            {hasAnyResult && dayProgress && (
                              <span className="day-tier-dots" aria-hidden="true">
                                {dayProgress.map((p) => (
                                  <span
                                    key={p.summary.slot}
                                    className="day-tier-dot"
                                    data-tier={p.result ? scoreTier(p.result) : undefined}
                                    title={`Puzzle ${p.summary.slot}: ${p.result ? TIER_LABELS[scoreTier(p.result)] : "not played"}`}
                                  />
                                ))}
                              </span>
                            )}
                            {isToday && <span className="today-tag">Today</span>}
                            {upcoming && <span className="today-tag">Upcoming</span>}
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

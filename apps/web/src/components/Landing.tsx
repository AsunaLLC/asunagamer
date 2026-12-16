"use client";

import { computeStats, type DailyManifest, PUZZLES_PER_DAY } from "@purrhaps/core";
import { CHARACTER, type Mood, pickLine } from "@purrhaps/theme";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchCatalog, fetchManifest, PuzzleNotFoundError } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { currentPuzzleNumber, getSimulatedDays, setSimulatedDays } from "@/lib/day";
import { formatPuzzleDate } from "@/lib/format";
import { dayComplete, nextSlot, playHref, readDayProgress, type SlotProgress } from "@/lib/progress";
import { shareDay } from "@/lib/share";
import { getResultStore } from "@/lib/storage";
import { Countdown } from "./Countdown";
import { DayList } from "./DayList";
import { Mascot, PawIcon } from "./Mascot";
import { MewtexSays } from "./MewtexSays";
import { SimulationBanner } from "./SimulationBanner";

type Today =
  | { status: "loading" }
  | { status: "not-ready" }
  | { status: "error"; message: string }
  | { status: "ready"; manifest: DailyManifest; progress: SlotProgress[] };

interface CatalogSummary {
  total: number;
  completed: number;
}

/** What Mewtex says on the landing card. Null while loading. */
function reactionFor(today: Today, n: number): { mood: Mood; line: string } | null {
  switch (today.status) {
    case "loading":
      return null;
    case "not-ready":
      return { mood: "napping", line: pickLine("napping", n) };
    case "error":
      return { mood: "error", line: pickLine("error", n) };
    case "ready": {
      const { progress, manifest } = today;
      if (dayComplete(progress)) {
        const won = progress.filter((p) => p.result?.outcome === "won").length;
        const mood = won * 2 > progress.length ? "won" : "lost";
        return { mood, line: pickLine(mood, n) };
      }
      if (progress.some((p) => p.status !== "unplayed")) return { mood: "smug", line: pickLine("resume", n) };
      return { mood: "smug", line: manifest.note ?? pickLine("dare", n) };
    }
  }
}

export function Landing() {
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [today, setToday] = useState<Today>({ status: "loading" });
  const [catalogSummary, setCatalogSummary] = useState<CatalogSummary | null>(null);
  const [streak, setStreak] = useState(0);
  const [shareLabel, setShareLabel] = useState(`Share all ${PUZZLES_PER_DAY}`);

  // Everything here depends on the clock or localStorage, so it runs after
  // hydration (the page itself is prerendered at build time).
  useEffect(() => {
    const n = currentPuzzleNumber();
    const store = getResultStore();
    setPuzzleNumber(n);
    setStreak(computeStats(store.all(), n).currentStreak);

    let cancelled = false;
    fetchManifest(n)
      .then((manifest) => {
        if (cancelled) return;
        const progress = readDayProgress(n, manifest.puzzles);
        setStreak(computeStats(store.all(), n).currentStreak);
        setToday({ status: "ready", manifest, progress });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setToday(err instanceof PuzzleNotFoundError ? { status: "not-ready" } : { status: "error", message: err.message });
      });

    fetchCatalog()
      .then((catalog) => {
        if (cancelled) return;
        const completed = catalog.days.filter((day) => dayComplete(readDayProgress(day.puzzleNumber, day.puzzles))).length;
        setStreak(computeStats(store.all(), n).currentStreak);
        setCatalogSummary({ total: catalog.days.length, completed });
      })
      .catch(() => {
        // Keep the browse link usable even if the optional summary fetch fails.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function share(n: number, progress: SlotProgress[]) {
    const entries = progress.map((p) => ({ title: p.summary.title, result: p.result! }));
    if ((await shareDay(n, entries)) === "copied") {
      setShareLabel("Copied!");
      setTimeout(() => setShareLabel(`Share all ${PUZZLES_PER_DAY}`), 2000);
    }
  }

  // TEMPORARY testing aid: make the site act as if it were the next day.
  function simulateNextDay() {
    setSimulatedDays(getSimulatedDays() + 1);
    window.location.reload();
  }

  const reaction = puzzleNumber !== null ? reactionFor(today, puzzleNumber) : null;
  const streakLine =
    streak > 0 ? (
      <>
        <PawIcon /> {streak}-day streak
      </>
    ) : null;

  return (
    <div className="page">
      <SimulationBanner />
      <header className="site-header">
        <span className="wordmark">{SITE_NAME}</span>
        <span className="muted">{puzzleNumber !== null && formatPuzzleDate(puzzleNumber)}</span>
      </header>

      <main className="landing" data-puzzle-number={puzzleNumber ?? undefined}>
        <section className="today" aria-labelledby="today-title">
          {reaction ? (
            <MewtexSays mood={reaction.mood} line={reaction.line} size="lg" />
          ) : (
            <Mascot mood="smug" className="mascot-hero" />
          )}
          <p className="eyebrow">
            Today&apos;s {PUZZLES_PER_DAY} by {CHARACTER.name}
            {puzzleNumber !== null && ` · #${puzzleNumber}`}
          </p>

          {today.status === "loading" && (
            <h2 id="today-title" className="today-title" aria-busy="true">
              &nbsp;
            </h2>
          )}

          {today.status === "not-ready" && (
            <>
              <h2 id="today-title" className="today-title">
                Not ready yet
              </h2>
              <p className="today-sub">{CHARACTER.name} is still writing today&apos;s puzzles. Check back soon.</p>
              {streakLine && <p className="today-meta">{streakLine}</p>}
            </>
          )}

          {today.status === "error" && (
            <>
              <h2 id="today-title" className="today-title">
                Back soon
              </h2>
              <p className="today-sub">{today.message}</p>
            </>
          )}

          {today.status === "ready" && puzzleNumber !== null && <TodayCard today={today} />}

          {today.status === "ready" && (
            <p className="today-meta">
              {streakLine}
              {streakLine && dayComplete(today.progress) && " · "}
              {dayComplete(today.progress) && <Countdown />}
            </p>
          )}
          {today.status === "ready" && dayComplete(today.progress) && puzzleNumber !== null && (
            <div className="button-row">
              <button type="button" className="primary-button" onClick={() => share(puzzleNumber, today.progress)}>
                {shareLabel}
              </button>
            </div>
          )}
        </section>

        <Link href="/games/" className="browse-banner">
          <span className="browse-banner-copy">
            <span className="browse-banner-title">Browse all days</span>
            <span className="browse-banner-sub">
              {catalogSummary ? (
                catalogSummary.completed > 0 ? (
                  <>
                    {catalogSummary.total} days · <PawIcon /> {catalogSummary.completed} complete
                  </>
                ) : (
                  `${catalogSummary.total} days · ${catalogSummary.total * PUZZLES_PER_DAY} puzzles`
                )
              ) : (
                `Every puzzle by ${CHARACTER.name}`
              )}
            </span>
          </span>
          <span className="browse-banner-cta" aria-hidden="true">
            {catalogSummary ? `${catalogSummary.total} →` : "→"}
          </span>
        </Link>

        {/* TEMPORARY testing aid. Remove with lib/day.ts's simulator. */}
        <div className="dev-tools">
          <span>Testing</span>
          <button type="button" className="ghost-button" onClick={simulateNextDay}>
            Next day →
          </button>
        </div>
      </main>
    </div>
  );
}

/** Today's three puzzles and the call to action for the next one. */
function TodayCard({ today }: { today: Extract<Today, { status: "ready" }> }) {
  const { progress } = today;
  const upNext = nextSlot(progress);
  const done = upNext === null;
  const won = progress.filter((p) => p.result?.outcome === "won").length;
  const next = upNext === null ? null : progress[upNext - 1]!;
  return (
    <>
      <h2 id="today-title" className="today-title">
        {done ? `${won} of ${progress.length} beaten` : `Puzzle ${upNext} of ${progress.length}: ${next!.summary.title}`}
      </h2>
      <DayList progress={progress} current={upNext ?? undefined} />
      {next && (
        <div className="button-row">
          <a className="primary-button" href={playHref(next.summary.slot)}>
            {next.status === "in-progress" ? "Continue" : upNext === 1 ? "Play" : "Play next"}
          </a>
        </div>
      )}
    </>
  );
}

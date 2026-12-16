"use client";

import {
  computeStats,
  type DailyManifest,
  formatResultScore,
  type PuzzleResult,
  type PuzzleStatus,
} from "@purrhaps/core";
import { CHARACTER, type Mood, pickLine } from "@purrhaps/theme";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchCatalog, fetchManifest, PuzzleNotFoundError } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { currentPuzzleNumber, getSimulatedDays, setSimulatedDays } from "@/lib/day";
import { formatPuzzleDate } from "@/lib/format";
import { shareResult } from "@/lib/share";
import { getResultStore } from "@/lib/storage";
import { Countdown } from "./Countdown";
import { Mascot, PawIcon } from "./Mascot";
import { MewtexSays } from "./MewtexSays";
import { SimulationBanner } from "./SimulationBanner";

type Today =
  | { status: "loading" }
  | { status: "not-ready" }
  | { status: "error"; message: string }
  | { status: "ready"; manifest: DailyManifest; progress: PuzzleStatus; result: PuzzleResult | null };

interface CatalogSummary {
  total: number;
  solved: number;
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
    case "ready":
      if (today.result) return { mood: today.result.outcome, line: pickLine(today.result.outcome, n) };
      return { mood: "smug", line: pickLine(today.progress === "in-progress" ? "resume" : "dare", n) };
  }
}

export function Landing() {
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [today, setToday] = useState<Today>({ status: "loading" });
  const [catalogSummary, setCatalogSummary] = useState<CatalogSummary | null>(null);
  const [streak, setStreak] = useState(0);
  const [shareLabel, setShareLabel] = useState("Share");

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
        store.forgetStale(n, manifest.game.id);
        setStreak(computeStats(store.all(), n).currentStreak);
        setToday({ status: "ready", manifest, progress: store.status(n), result: store.get(n) });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setToday(err instanceof PuzzleNotFoundError ? { status: "not-ready" } : { status: "error", message: err.message });
      });

    fetchCatalog()
      .then((catalog) => {
        if (cancelled) return;
        for (const entry of catalog.entries) store.forgetStale(entry.puzzleNumber, entry.game.id);
        setStreak(computeStats(store.all(), n).currentStreak);
        const solved = catalog.entries.filter((entry) => store.status(entry.puzzleNumber) === "won").length;
        setCatalogSummary({ total: catalog.entries.length, solved });
      })
      .catch(() => {
        // Keep the browse link usable even if the optional summary fetch fails.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function share(manifest: DailyManifest, result: PuzzleResult) {
    if ((await shareResult(manifest.title, result)) === "copied") {
      setShareLabel("Copied!");
      setTimeout(() => setShareLabel("Share"), 2000);
    }
  }

  // TEMPORARY testing aid: make the site act as if it were the next day.
  function simulateNextDay() {
    setSimulatedDays(getSimulatedDays() + 1);
    window.location.reload();
  }

  const reaction = puzzleNumber !== null ? reactionFor(today, puzzleNumber) : null;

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
            Today&apos;s game by {CHARACTER.name}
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
              <p className="today-sub">{CHARACTER.name} is still writing today&apos;s game. Check back soon.</p>
              {streak > 0 && (
                <p className="today-meta">
                  <PawIcon /> {streak}-day streak
                </p>
              )}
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

          {today.status === "ready" && today.result && (
            <>
              <h2 id="today-title" className="today-title">
                {today.manifest.title}
              </h2>
              <p className="today-sub">
                {today.result.outcome === "won" ? "Solved · " : "Knocked off · "}
                <b>{formatResultScore(today.result)}</b>
              </p>
              {today.result.shareBody && (
                <pre className="share-grid" aria-label="Your result">
                  {today.result.shareBody}
                </pre>
              )}
              <div className="button-row">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => today.result && share(today.manifest, today.result)}
                >
                  {shareLabel}
                </button>
                <Link className="ghost-button" href="/play/">
                  View board
                </Link>
              </div>
              <p className="today-meta">
                {streak > 0 && (
                  <>
                    <PawIcon /> {streak}-day streak ·{" "}
                  </>
                )}
                <Countdown />
              </p>
            </>
          )}

          {today.status === "ready" && !today.result && (
            <>
              <h2 id="today-title" className="today-title">
                {today.manifest.title}
              </h2>
              {today.manifest.tagline && <p className="today-sub">{today.manifest.tagline}</p>}
              <div className="button-row">
                <Link className="primary-button" href="/play/">
                  {today.progress === "in-progress" ? "Continue" : "Play"}
                </Link>
              </div>
              {streak > 0 && (
                <p className="today-meta">
                  <PawIcon /> {streak}-day streak
                </p>
              )}
            </>
          )}
        </section>

        <Link href="/games/" className="browse-banner">
          <span className="browse-banner-copy">
            <span className="browse-banner-title">Browse all games</span>
            <span className="browse-banner-sub">
              {catalogSummary ? (
                catalogSummary.solved > 0 ? (
                  <>
                    {catalogSummary.total} games · <PawIcon /> {catalogSummary.solved} solved
                  </>
                ) : (
                  `${catalogSummary.total} games · Play any day`
                )
              ) : (
                `Every game by ${CHARACTER.name}`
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

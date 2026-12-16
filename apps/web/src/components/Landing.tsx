"use client";

import { type DailyManifest, type PuzzleResult, scoreTier } from "@purrhaps/core";
import { CHARACTER, pickLine, type Reaction } from "@purrhaps/theme";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchManifest, prefetchGame, PuzzleNotFoundError } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { getSimulatedDays, setSimulatedDays } from "@/lib/day";
import { hostFonts } from "@/lib/fonts";
import { displayScore, formatPuzzleDate } from "@/lib/format";
import { shareNote, shareResult } from "@/lib/share";
import { usePlayer } from "@/lib/usePlayer";
import { SocialPanel } from "@/social/SocialPanel";
import { Countdown } from "./Countdown";
import { Mascot, PawIcon } from "./Mascot";
import { MewtexSays } from "./MewtexSays";
import { PlayerProfile } from "./PlayerProfile";
import { SimulationBanner } from "./SimulationBanner";
import { PersonalHistory, StatsPanel, Yesterday } from "./StatsPanel";

type Today =
  | { status: "loading" }
  | { status: "not-ready" }
  | { status: "error"; message: string }
  | { status: "ready"; manifest: DailyManifest };

/** What Mewtex says on the landing card. Null while loading. */
function reactionFor(today: Today, n: number, result: PuzzleResult | null, hasBoard: boolean): Reaction | null {
  switch (today.status) {
    case "loading":
      return null;
    case "not-ready":
      return { mood: "napping", line: pickLine("napping", n) };
    case "error":
      return { mood: "error", line: pickLine("error", n) };
    case "ready":
      if (result) return { mood: result.outcome, line: pickLine(result.outcome, n) };
      return { mood: "smug", line: pickLine(hasBoard ? "resume" : "dare", n) };
  }
}

export function Landing() {
  const { player, refresh, total } = usePlayer("landing");
  const puzzleNumber = player?.today ?? null;
  const result = player?.result;
  const streak = player?.personal.stats.currentStreak ?? 0;
  const [today, setToday] = useState<Today>({ status: "loading" });
  const catalogSummary = total !== null && player ? { total, solved: player.solved } : null;
  const [shareLabel, setShareLabel] = useState("Share");

  useEffect(() => {
    if (puzzleNumber === null) return;
    let cancelled = false;
    fetchManifest(puzzleNumber)
      .then((manifest) => {
        if (cancelled) return;
        refresh(manifest);
        setToday({ status: "ready", manifest });
        // Have today's game ready before the player taps Play.
        prefetchGame(manifest.game);
        void hostFonts();
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setToday(err instanceof PuzzleNotFoundError ? { status: "not-ready" } : { status: "error", message: err.message });
      });

    return () => {
      cancelled = true;
    };
  }, [puzzleNumber, refresh]);

  async function share(manifest: DailyManifest, result: PuzzleResult) {
    if (!player) return;
    const outcome = await shareResult(manifest.title, result, player.profile);
    if (outcome !== "shared") {
      setShareLabel(outcome === "copied" ? "Copied!" : "Not shared");
      setTimeout(() => setShareLabel("Share"), 2000);
    }
  }

  // TEMPORARY testing aid: make the site act as if it were the next day.
  function simulateNextDay() {
    setSimulatedDays(getSimulatedDays() + 1);
    window.location.reload();
  }

  const reaction = player && reactionFor(today, player.today, player.result, player.hasBoard);

  return (
    <div className="page">
      <SimulationBanner />
      <header className="site-header">
        <div>
          <span className="wordmark">{SITE_NAME}</span>
          {puzzleNumber !== null && <div className="muted">{formatPuzzleDate(puzzleNumber)}</div>}
        </div>
        {player && <PlayerProfile profile={player.profile} results={player.history} refresh={refresh} />}
      </header>

      <main className="landing" data-puzzle-number={puzzleNumber ?? undefined}>
        {player && !player.persistent && <p role="alert">Storage is unavailable. Progress will be lost on reload.</p>}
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

          {today.status === "ready" && result && (
            <>
              <h2 id="today-title" className="today-title">
                {today.manifest.title}
              </h2>
              <p className="today-sub">
                {result.outcome === "won" ? "Solved · " : "Knocked off · "}
                <b>{displayScore(result)}</b>
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => share(today.manifest, result)}
                >
                  {shareLabel}
                </button>
                <Link className="ghost-button" href="/play/">
                  {player.hasBoard ? "View board" : "View result"}
                </Link>
              </div>
              <p className="share-note">{shareNote(today.manifest.title, result, true)}</p>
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

          {today.status === "ready" && !result && (
            <>
              <h2 id="today-title" className="today-title">
                {today.manifest.title}
              </h2>
              {today.manifest.tagline && <p className="today-sub">{today.manifest.tagline}</p>}
              <div className="button-row">
                <Link className="primary-button" href="/play/">
                  {player?.hasBoard ? "Continue" : "Play"}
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

        {player && (
          <>
            {today.status !== "loading" && (
              <SocialPanel
                placement="landing"
                profile={player.profile}
                today={player.today}
                results={player.personal.history}
                manifest={today.status === "ready" ? today.manifest : null}
              />
            )}
            <Yesterday personal={player.personal} />
            <details className="personal">
              <summary>Stats &amp; history</summary>
              <StatsPanel stats={player.allStats} highlightTier={result ? scoreTier(result) : undefined} />
              <PersonalHistory history={player.history} stats={player.allStats} />
            </details>
            {player.persistent && <p className="local-note">Your profile and progress are saved in this browser only.</p>}
          </>
        )}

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

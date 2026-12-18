"use client";

import { type DailyManifest, dayMeter, PUZZLES_PER_DAY, puzzleIdOf } from "@purrhaps/core";
import { CHARACTER, type Mood, pickLine } from "@purrhaps/theme";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { fetchCatalog, fetchManifest, prefetchGame, PuzzleNotFoundError } from "@/lib/cdn";
import { hostFonts } from "@/lib/fonts";
import { beatMewtexLine, formatPuzzleDate } from "@/lib/format";
import { dayComplete, nextSlot, playHref, readDayProgress, type SlotProgress } from "@/lib/progress";
import { shareDay, shareNote } from "@/lib/share";
import { playHostSound } from "@/lib/audio";
import { useMusicScene } from "@/lib/useSound";
import { usePlayer } from "@/lib/usePlayer";
import { SocialPanel } from "@/social/SocialPanel";
import { Countdown } from "./Countdown";
import { DayList } from "./DayList";
import { PawIcon, Wordmark } from "./Mascot";
import { Avatar } from "./Avatar";
import { PurrMeter } from "./PurrMeter";
import { MewtexSays } from "./MewtexSays";
import { HeaderAccount } from "./HeaderAccount";
import { PlayerProfile } from "./PlayerProfile";
import { SoundButton } from "./SoundButton";
import { SpinBanner } from "./SpinBanner";
import { StreakNudge } from "./StreakNudge";
import { PersonalHistory, StatsPanel, Yesterday } from "./StatsPanel";
import { LegalFooter } from "./LegalPage";

type Today =
  | { status: "loading" }
  | { status: "not-ready" }
  | { status: "error"; message: string }
  | { status: "ready"; manifest: DailyManifest; progress: SlotProgress[] };

interface CatalogSummary {
  total: number;
  completed: number;
  /** TEMPORARY: distinct games, for the "Browse all games" development link. */
  games: number;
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

/** A finished day's puzzles as share entries. */
function entriesOf(progress: readonly SlotProgress[]) {
  return progress.flatMap((p) => (p.result ? [{ title: p.summary.title, result: p.result }] : []));
}

export function Landing() {
  const { player, refresh } = usePlayer("landing");
  const puzzleNumber = player?.today ?? null;
  const streak = player?.personal.stats.currentStreak ?? 0;
  const beatStreak = player?.personal.mewtex.current ?? 0;
  const [today, setToday] = useState<Today>({ status: "loading" });
  // The lullaby once today's three are done; the full theme otherwise.
  useMusicScene(today.status === "ready" && dayComplete(today.progress) ? "napping" : "full");
  const [catalogSummary, setCatalogSummary] = useState<CatalogSummary | null>(null);
  const [shareLabel, setShareLabel] = useState(`Share all ${PUZZLES_PER_DAY}`);

  // Everything here depends on the clock or localStorage, so it runs after
  // hydration (the page itself is prerendered at build time).
  useEffect(() => {
    if (puzzleNumber === null) return;
    const n = puzzleNumber;
    let cancelled = false;
    fetchManifest(n)
      .then((manifest) => {
        if (cancelled) return;
        refresh(manifest);
        const progress = readDayProgress(n, manifest.puzzles);
        setToday({ status: "ready", manifest, progress });
        // Have the next game ready before the player taps Play.
        const next = manifest.puzzles.find((p) => p.slot === (nextSlot(progress) ?? 1));
        if (next) prefetchGame(next.game);
        void hostFonts();
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setToday(err instanceof PuzzleNotFoundError ? { status: "not-ready" } : { status: "error", message: err.message });
      });

    fetchCatalog()
      .then((catalog) => {
        if (cancelled) return;
        const completed = catalog.days.filter((day) => dayComplete(readDayProgress(day.puzzleNumber, day.puzzles))).length;
        const games = new Set(catalog.days.flatMap((day) => day.puzzles.map((p) => p.game.id))).size;
        setCatalogSummary({ total: catalog.days.length, completed, games });
      })
      .catch(() => {
        // Keep the browse link usable even if the optional summary fetch fails.
      });

    return () => {
      cancelled = true;
    };
  }, [puzzleNumber, refresh]);

  async function share(n: number, progress: SlotProgress[]) {
    const outcome = await shareDay(n, entriesOf(progress), player?.profile);
    if (outcome === "copied") playHostSound("share");
    if (outcome !== "shared") {
      setShareLabel(outcome === "copied" ? "Copied!" : "Not shared");
      setTimeout(() => setShareLabel(`Share all ${PUZZLES_PER_DAY}`), 2000);
    }
  }

  const reaction = puzzleNumber !== null ? reactionFor(today, puzzleNumber) : null;
  // Results the today card and Yesterday already show; the history lists only the rest.
  const shownAbove = new Set([
    ...(today.status === "ready" ? today.progress.flatMap((p) => (p.result ? [puzzleIdOf(p.result)] : [])) : []),
    ...(player?.personal.yesterday ?? []).map(({ result }) => puzzleIdOf(result)),
  ]);
  const streakLine =
    streak > 0 || beatStreak > 0 ? (
      <>
        {streak > 0 && (
          <>
            <PawIcon /> {streak}-day streak
          </>
        )}
        {streak > 0 && beatStreak > 0 && " · "}
        {beatStreak > 0 && (
          <span data-testid="landing-mewtex-streak">{beatMewtexLine(beatStreak)}</span>
        )}
      </>
    ) : null;

  const allDone = today.status === "ready" && dayComplete(today.progress);
  const loading = today.status === "loading";
  // Labels the day's heading, so it lives in each state's heading group.
  const eyebrow = (
    <p className="eyebrow">
      Today&apos;s {PUZZLES_PER_DAY} by {CHARACTER.name}
      {/* The number arrives with the loaded card: added to this centred line it would nudge it sideways. */}
      {!loading && puzzleNumber !== null && ` · #${puzzleNumber}`}
    </p>
  );

  return (
    // While today's card loads, what follows it stays hidden (globals.css), so
    // the card can take its real height without pushing anything on screen.
    <div className="page" data-loading={loading || undefined}>
      <header className="site-header">
        <div>
          <span className="wordmark"><Wordmark /></span>
          {/* The line is there from the first paint, so the date filling it in moves nothing. */}
          <div className="muted">{puzzleNumber !== null ? formatPuzzleDate(puzzleNumber) : "\u00a0"}</div>
        </div>
        {/* Sign in and the profile arrive together, so neither nudges the other. */}
        <div className="header-end">
          {player && <HeaderAccount />}
          {player && <PlayerProfile profile={player.profile} results={player.history} refresh={refresh} />}
          <SoundButton />
        </div>
      </header>

      <main className="landing" data-puzzle-number={puzzleNumber ?? undefined}>
        {player && !player.persistent && <p role="alert">Storage is unavailable. Progress will be lost on reload.</p>}
        {/* A new card replaces the skeleton (keyed by status) rather than reflowing it. */}
        <section key={loading ? "loading" : "loaded"} className="today" aria-labelledby="today-title" aria-busy={loading || undefined}>
          {reaction ? (
            <MewtexSays mood={reaction.mood} line={reaction.line} size="lg" />
          ) : (
            <MewtexSays mood="smug" line={"\u2026"} size="lg" />
          )}
          {loading && <TodaySkeleton eyebrow={eyebrow} />}

          {today.status === "not-ready" && (
            <div className="today-head">
              {eyebrow}
              <h2 id="today-title" className="today-title">
                Not ready yet
              </h2>
              <p className="today-sub">{CHARACTER.name} is still writing today&apos;s puzzles. Check back soon.</p>
              {streakLine && <p className="today-meta">{streakLine}</p>}
            </div>
          )}

          {today.status === "error" && (
            <div className="today-head">
              {eyebrow}
              <h2 id="today-title" className="today-title">
                Back soon
              </h2>
              <p className="today-sub">{today.message}</p>
            </div>
          )}

          {today.status === "ready" && puzzleNumber !== null && (
            <TodayCard
              eyebrow={eyebrow}
              today={today}
              meta={
                dayComplete(today.progress) ? (
                  <>
                    {streakLine}
                    {streakLine && " · "}
                    <Countdown />
                  </>
                ) : (
                  streakLine
                )
              }
            />
          )}
          {today.status === "ready" && dayComplete(today.progress) && puzzleNumber !== null && (
            <div className="today-share">
              <div className="button-row">
                <button type="button" className="primary-button" onClick={() => share(puzzleNumber, today.progress)}>
                  {shareLabel}
                </button>
              </div>
              <p className="share-note">{shareNote(entriesOf(today.progress), true)}</p>
            </div>
          )}
          {/* All done: a random game is the next thing to do, right after sharing. */}
          {allDone && <SpinBanner variant="next" />}
        </section>

        {!allDone && <SpinBanner />}

        <StreakNudge streak={streak} />

        {player && (
          <>
            {today.status !== "loading" && (
              <SocialPanel
                placement="landing"
                profile={player.profile}
                today={player.today}
                results={player.personal.history}
                games={today.status === "ready"
                  ? today.manifest.puzzles.map((p) => ({ puzzleNumber: today.manifest.puzzleNumber, maxTries: p.maxTries, game: p.game, title: p.title }))
                  : null}
              />
            )}
            <Yesterday personal={player.personal} />
            <section className="personal" aria-labelledby="personal-title">
              <h2 id="personal-title"><Avatar player={player.profile} small />Stats &amp; history</h2>
              <div className="personal-body">
                <StatsPanel stats={player.allStats} streak={false} />
                <PersonalHistory history={player.history} stats={player.allStats} shownAbove={shownAbove} />
              </div>
            </section>
            {player.persistent && <p className="local-note">Your profile and progress are saved in this browser only.</p>}
          </>
        )}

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

        {/* TEMPORARY development aid: remove with app/all-games/ and GameIndex. */}
        <Link href="/all-games/" className="browse-banner">
          <span className="browse-banner-copy">
            <span className="browse-banner-title">Browse all games</span>
            <span className="browse-banner-sub">
              {catalogSummary ? `${catalogSummary.games} games · for testing` : "Every game, for testing"}
            </span>
          </span>
          <span className="browse-banner-cta" aria-hidden="true">
            {catalogSummary ? `${catalogSummary.games} →` : "→"}
          </span>
        </Link>
      </main>
      <LegalFooter />
    </div>
  );
}

/** The shape of today's card while it loads: the day's puzzles, the first one featured with its Play button. */
function TodaySkeleton({ eyebrow }: { eyebrow: ReactNode }) {
  return (
    <>
      <div className="today-head">
        {eyebrow}
        <h2 id="today-title" className="visually-hidden">
          Loading today&apos;s puzzles
        </h2>
      </div>
      <ol className="day-list" aria-hidden="true">
        {Array.from({ length: PUZZLES_PER_DAY }, (_, i) => (
          <li key={i}>
            {i === 0 ? (
              <span className="day-row day-row-skeleton day-row-featured">
                <span className="day-feature-copy">
                  <span className="day-feature-head">
                    <span className="day-slot">1</span>
                    <span className="skeleton-bar skeleton-day-title" />
                  </span>
                  <span className="skeleton-bar skeleton-day-line" />
                  <span className="skeleton-bar skeleton-day-line short" />
                </span>
                <span className="primary-button day-play skeleton-button">Play</span>
              </span>
            ) : (
              <span className="day-row day-row-skeleton">
                <span className="day-slot">{i + 1}</span>
                <span className="day-info">
                  <span className="skeleton-bar skeleton-day-title" />
                  <span className="skeleton-bar skeleton-day-pill" />
                </span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

/**
 * Today's three puzzles and the call to action for the next one. A finished day
 * says so plainly, with the countdown beside it: how many were won is in the
 * list below and the share card, never in a line that reads as unfinished.
 */
function TodayCard({ eyebrow, today, meta }: { eyebrow: ReactNode; today: Extract<Today, { status: "ready" }>; meta: ReactNode }) {
  const { progress } = today;
  const upNext = nextSlot(progress);
  const done = upNext === null;
  const next = upNext === null ? null : progress[upNext - 1]!;
  return (
    <>
      <div className="today-head">
        {eyebrow}
        {/* While the day is open, the featured puzzle card says what to do: the heading is for screen readers. */}
        <h2 id="today-title" className={done ? "today-title" : "visually-hidden"}>
          {done ? "All done for today" : `Puzzle ${upNext} of ${progress.length}: ${next!.summary.title}`}
        </h2>
        {done && <p className="today-meta today-done-meta">{meta}</p>}
      </div>
      {/* The next puzzle is the list's big card, with its button, so Play is on a phone's first screen. */}
      <DayList
        progress={progress}
        current={upNext ?? undefined}
        feature={next ? { slot: next.summary.slot, label: next.status === "in-progress" ? "Continue" : upNext === 1 ? "Play" : "Play next" } : undefined}
      />
      <PurrMeter meter={dayMeter(progress.flatMap((p) => (p.result ? [p.result] : [])), progress.length)} compact />
      {!done && <p className="today-meta">{meta}</p>}
    </>
  );
}

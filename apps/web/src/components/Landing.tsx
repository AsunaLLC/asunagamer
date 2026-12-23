"use client";

import { type DailyManifest, dayMeter, PUZZLES_PER_DAY, puzzleIdOf } from "@purrhaps/core";
import { CHARACTER, type Mood, pickLine } from "@purrhaps/theme";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { showsDay } from "@/lib/access";
import { fetchCatalog, fetchManifest, prefetchGame, PuzzleNotFoundError } from "@/lib/cdn";
import { IS_STAGING } from "@/lib/config";
import { useDevTier } from "@/lib/dev";
import { hostFonts } from "@/lib/fonts";
import { formatPuzzleDate } from "@/lib/format";
import { dayComplete, nextSlot, playHref, readDayProgress, type SlotProgress } from "@/lib/progress";
import { shareDay, shareNote } from "@/lib/share";
import { playHostSound } from "@/lib/audio";
import { useMusicScene } from "@/lib/useSound";
import { usePlayer } from "@/lib/usePlayer";
import { useAccount } from "@/lib/account";
import { Countdown } from "./Countdown";
import { DayList } from "./DayList";
import { PawIcon, Wordmark } from "./Mascot";
import { Avatar } from "./Avatar";
import { BrowseBanner } from "./BrowseBanner";
import { PurrMeter } from "./PurrMeter";
import { MewtexSays } from "./MewtexSays";
import { PlayerProfile } from "./PlayerProfile";
import { SoundButton } from "./SoundButton";
import { ShareStatus } from "./ShareStatus";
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
        return { mood: "smug", line: pickLine(won * 2 > progress.length ? "won" : "lost", n) };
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

/** `about` is what the site is and its questions, rendered at build time for crawlers and new players. */
export function Landing({ about }: { about?: ReactNode }) {
  const { player, refresh, total } = usePlayer("landing");
  const account = useAccount();
  const puzzleNumber = player?.today ?? null;
  const streak = player?.personal.stats.currentStreak ?? 0;
  const [today, setToday] = useState<Today>({ status: "loading" });
  // The lullaby once today's three are done; the full theme otherwise.
  useMusicScene(today.status === "ready" && dayComplete(today.progress) ? "napping" : "full");
  const [catalogDays, setCatalogDays] = useState<{ puzzleNumber: number; complete: boolean }[] | null>(null);
  const devTier = useDevTier();
  // Days after today count only for the dev tier, as in All days.
  const listed =
    catalogDays && puzzleNumber !== null ? catalogDays.filter((d) => showsDay(d.puzzleNumber, puzzleNumber, devTier)) : null;
  const catalogSummary: CatalogSummary | null = listed
    ? { total: listed.length, completed: listed.filter((d) => d.complete).length }
    : null;
  const [shareLabel, setShareLabel] = useState("Share score");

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
        // Have the next game ready before the player taps Play, once the card
        // above has painted (so the download doesn't hold up its first paint).
        const next = manifest.puzzles.find((p) => p.slot === (nextSlot(progress) ?? 1));
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (cancelled) return;
            if (next) prefetchGame(next.game);
            void hostFonts();
          }),
        );
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setToday(err instanceof PuzzleNotFoundError ? { status: "not-ready" } : { status: "error", message: err.message });
      });

    fetchCatalog()
      .then((catalog) => {
        if (cancelled) return;
        setCatalogDays(
          catalog.days.map((day) => ({
            puzzleNumber: day.puzzleNumber,
            complete: dayComplete(readDayProgress(day.puzzleNumber, day.puzzles)),
          })),
        );
      })
      .catch(() => {
        // Keep the browse link usable even if the optional summary fetch fails.
      });

    return () => {
      cancelled = true;
    };
  }, [puzzleNumber, refresh]);

  async function share(n: number, progress: SlotProgress[]) {
    const outcome = await shareDay(n, entriesOf(progress));
    if (outcome === "copied") playHostSound("share");
    if (outcome !== "shared") {
      setShareLabel(outcome === "copied" ? "Copied!" : "Not shared");
      setTimeout(() => setShareLabel("Share score"), 2000);
    }
  }

  const reaction = puzzleNumber !== null ? reactionFor(today, puzzleNumber) : null;
  // Results the today card and Yesterday already show; the history lists only the rest.
  const shownAbove = new Set([
    ...(today.status === "ready" ? today.progress.flatMap((p) => (p.result ? [puzzleIdOf(p.result)] : [])) : []),
    ...(player?.personal.yesterday ?? []).map(({ result }) => puzzleIdOf(result)),
  ]);
  const streakLine =
    streak > 0 ? (
      <>
        <PawIcon /> {streak}-day streak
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
      <header className="site-header landing-header">
        <div>
          <h1 className="wordmark"><Wordmark /><span className="visually-hidden"> daily puzzles</span></h1>
          {/* The line is there from the first paint, so the date filling it in moves nothing. */}
          <div className="muted">{puzzleNumber !== null ? formatPuzzleDate(puzzleNumber) : "\u00a0"}</div>
        </div>
        <div className="header-end">
          {player && <PlayerProfile profile={player.profile} refresh={refresh} />}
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
              <div className="today-share-main">
                <div className="button-row">
                  <button type="button" className="primary-button" onClick={() => share(puzzleNumber, today.progress)}>
                    {shareLabel}
                  </button>
                  <ShareStatus label={shareLabel} />
                </div>
                <p className="share-note">{shareNote(entriesOf(today.progress))}</p>
              </div>
              {/* All done: a random game is the next thing to do, right after sharing. */}
              <SpinBanner variant="next" />
            </div>
          )}
        </section>

        {!allDone && <SpinBanner />}

        <BrowseBanner
          count={catalogSummary?.total ?? null}
          sub={
            catalogSummary ? (
              catalogSummary.completed > 0 ? (
                <>
                  {catalogSummary.total} days · <PawIcon /> {catalogSummary.completed} complete
                </>
              ) : (
                `${catalogSummary.total} days · ${catalogSummary.total * PUZZLES_PER_DAY} puzzles`
              )
            ) : (
              `Every puzzle by ${CHARACTER.name}`
            )
          }
        />

        <StreakNudge streak={streak} />

        {player && (
          <>
            <Yesterday personal={player.personal} />
            <section className="personal" aria-labelledby="personal-title">
              <h2 id="personal-title">{account.status !== "guest" && <Avatar id={player.profile.avatar} small />}Stats &amp; history</h2>
              <div className="personal-body">
                <StatsPanel
                  stats={player.allStats}
                  streak={false}
                  highlights={{ results: player.personal.history, today: player.today, ready: total !== null }}
                />
                <PersonalHistory history={player.history} stats={player.allStats} shownAbove={shownAbove} />
              </div>
            </section>
          </>
        )}

        {about}
        {devTier.dev.status === "ready" && devTier.dev.dev && <DevTools />}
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

/**
 * Dev tier only (is_dev() in the database): the tools for the people building
 * Purrhaps, under one strip that says so. The admin dashboard is staging-only.
 */
function DevTools() {
  return (
    <section className="dev-tools" aria-labelledby="dev-tools-title" data-testid="dev-tools">
      <p className="dev-tools-banner" id="dev-tools-title">
        <span className="dev-tools-badge">Dev</span>
        Dev tools: only dev accounts see these
      </p>
      <AllGamesBanner />
      {IS_STAGING && <AdminBanner />}
    </section>
  );
}

/** Dev tier, staging only: adoption, traffic, revenue and health (/admin/). */
function AdminBanner() {
  return (
    <Link href="/admin/" className="browse-banner" data-testid="admin-link">
      <span className="browse-banner-copy">
        <span className="browse-banner-title">Admin dashboard</span>
        <span className="browse-banner-sub">Players, traffic, revenue and errors</span>
      </span>
      <span className="browse-banner-cta" aria-hidden="true">
        →
      </span>
    </Link>
  );
}

/** Dev tier only: every game and every puzzle, in any order (/all-games/). */
function AllGamesBanner() {
  return (
    <Link href="/all-games/" className="browse-banner" data-testid="all-games-link">
      <span className="browse-banner-copy">
        <span className="browse-banner-title">Browse all games</span>
        <span className="browse-banner-sub">For testing: every game and level, in any order</span>
      </span>
      <span className="browse-banner-cta" aria-hidden="true">
        →
      </span>
    </Link>
  );
}

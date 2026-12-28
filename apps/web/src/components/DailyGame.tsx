"use client";

import {
  computeStats,
  type DailyManifest,
  dayMeter,
  meterStep,
  mewtexStreaks,
  PUZZLES_PER_DAY,
  type PuzzleResult,
  scoreTier,
  type SlotManifest,
  slotOf,
} from "@purrhaps/core";
import type { CompleteResult, GuessMeta } from "@purrhaps/sdk";
import { CHARACTER } from "@purrhaps/theme";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FeedbackPanel } from "@/feedback/FeedbackPanel";
import { playHostSound, stingerMs } from "@/lib/audio";
import { finishReaction, FINISH_DELAY_MS, lineSeed, useCelebration } from "@/lib/celebration";
import { fetchManifest, gameUrl, PremiumRequiredError, PuzzleNotFoundError, recheckManifest } from "@/lib/cdn";
import { dayAccess, premiumOnlyAccess } from "@/lib/access";
import { useAccount } from "@/lib/account";
import { PREMIUM_ENABLED, SITE_NAME } from "@/lib/config";
import { currentPuzzleNumber, parseRequestedPuzzleNumber, parseRequestedSlot, parseUnlockAll } from "@/lib/day";
import { useDevTier } from "@/lib/dev";
import { hostFonts } from "@/lib/fonts";
import { displayScore, formatLocalUnlockTime } from "@/lib/format";
import { trackError, track } from "@/lib/events";
import { dayComplete, nextSlot, playHref, readDayProgress, type SlotProgress } from "@/lib/progress";
import { usePremium } from "@/lib/premium";
import { usePremiumLocked } from "@/lib/premium-lock";
import { saveDay } from "@/lib/savedDays";
import { SHARE_NOTE, shareDay } from "@/lib/share";
import { getResultStore } from "@/lib/storage";
import { pushResult, useResultsChanged } from "@/lib/sync";
import { useMusicScene } from "@/lib/useSound";
import { useWatch } from "@/lib/useWatch";
import { usePlayer } from "@/lib/usePlayer";
import { AccountButton, DialogWithAccount } from "./AccountButton";
import { Celebration } from "./Celebration";
import { Countdown } from "./Countdown";
import { DayFinale } from "./DayFinale";
import { DayList } from "./DayList";
import { Dialog } from "./Dialog";
import { GameFrame, type GameFrameHandle, GameLoader } from "./GameFrame";
import { MewtexSays } from "./MewtexSays";
import { LockIcon } from "./LockIcon";
import { PremiumChecking, PremiumDialog, PremiumGate } from "./PremiumGate";
import { Wordmark } from "./Mascot";
import { PurrMeter } from "./PurrMeter";
import { ResultsSheet } from "./ResultsSheet";
import { ShareStatus } from "./ShareStatus";
import { SoundButton } from "./SoundButton";
import { SoundSetting } from "./SoundSetting";
import { UnitsSetting } from "./UnitsSetting";
import { SpinBanner } from "./SpinBanner";
import { StatsPanel, TIER_META } from "./StatsPanel";
import { Perch } from "./Perch";

type Load =
  | { status: "loading" }
  | { status: "not-ready" }
  /** The server wants Premium for this day. */
  | { status: "premium"; signedOut: boolean }
  | { status: "error"; message: string }
  /** The requested puzzle waits on an earlier one of the day. */
  | { status: "locked"; manifest: DailyManifest; slot: number; progress: SlotProgress[] }
  | {
      status: "ready";
      manifest: DailyManifest;
      slot: SlotManifest;
      progress: SlotProgress[];
      savedState: unknown;
      /** Finished elsewhere: synced results don't include a board to show. */
      boardless: boolean;
      /** Counts manifest replacements (a recheck found a newer one), to restart the game frame. */
      rev: number;
    };

export function DailyGame() {
  const { player, refresh } = usePlayer("play");
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (saveError) trackError("save", saveError, { mode: "daily" });
  }, [saveError]);
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [todayNumber, setTodayNumber] = useState<number | null>(null);
  const [unlockTime, setUnlockTime] = useState("");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  /** Bumped to ask for the day again once the player signs in or has Premium. */
  const [attempt, setAttempt] = useState(0);
  /** What the server has already been asked again as, so a refusal is final. */
  const askedAs = useRef(new Set<"player" | "premium">());
  /** `?unlock=1`: any puzzle in any order, for the dev tier only. */
  const [unlockAll, setUnlockAll] = useState(false);
  const [result, setResult] = useState<PuzzleResult | null>(null);
  const [dialog, setDialog] = useState<"none" | "help" | "stats">("none");
  /** All days is Premium: without it, its links open the Premium sheet instead. */
  const browseLocked = usePremiumLocked();
  const [browsePremium, setBrowsePremium] = useState(false);
  const openBrowsePremium = useCallback(() => {
    setDialog("none");
    setBrowsePremium(true);
  }, []);
  /** The finished puzzle's results sheet: open on finish, on reopen and from /games/. */
  const [sheetOpen, setSheetOpen] = useState(true);
  /** Bumped to move focus into the sheet. */
  const [sheetFocus, setSheetFocus] = useState(0);
  /** The key of the game frame that has its height (see GameFrame's onSettled). */
  const [settledFrame, setSettledFrame] = useState<string | null>(null);
  const [shareLabel, setShareLabel] = useState("");
  /** Mewtex's Verdict over the page: "fresh" plays it (the finish that completes the day), "open" shows the end state. */
  const [finale, setFinale] = useState<"closed" | "fresh" | "open">("closed");
  const frame = useRef<GameFrameHandle>(null);
  const celebration = useCelebration();
  /**
   * The board stays playable after a saved loss: keep saving it. A game from before open-ended puzzles had
   * no move limit said so itself (`continues`); a board it left unsolved carries on until the game reports it done.
   */
  const boardLive = useRef(false);

  const openSheet = useCallback(() => {
    setSheetOpen(true);
    setSheetFocus((n) => n + 1);
  }, []);

  useEffect(() => {
    const today = currentPuzzleNumber();
    const requested = parseRequestedPuzzleNumber(window.location.search);
    const requestedSlot = parseRequestedSlot(window.location.search);
    const n = requested ?? today;
    setTodayNumber(today);
    setPuzzleNumber(n);
    setUnlockAll(parseUnlockAll(window.location.search));
    setUnlockTime(formatLocalUnlockTime(today + 1));

    void hostFonts();
    let cancelled = false;
    const show = (manifest: DailyManifest, rev: number) => {
      refresh(manifest);
      if (PREMIUM_ENABLED) void saveDay(manifest);
      const progress = readDayProgress(n, manifest.puzzles);
      // No slot asked for: the next unfinished puzzle, or the last one once the day is done.
      const want = requestedSlot ?? nextSlot(progress) ?? PUZZLES_PER_DAY;
      const slot = manifest.puzzles[want - 1]!;
      if (progress[want - 1]!.locked) {
        setLoad({ status: "locked", manifest, slot: want, progress });
        return;
      }
      const existing = progress[want - 1]!.result;
      setResult(existing);
      if (existing) openSheet();
      const savedState = getResultStore().loadGameState(slot.puzzleId);
      boardLive.current = existing?.outcome === "lost" && savedState !== null;
      setLoad({ status: "ready", manifest, slot, progress, savedState, boardless: !!existing && savedState === null, rev });
    };
    fetchManifest(n)
      .then((manifest) => {
        if (cancelled) return;
        show(manifest, 0);
        // A copy reused from earlier in this visit may predate a deploy: check it, and swap if it changed.
        return recheckManifest(n).then((fresh) => {
          if (fresh && !cancelled) show(fresh, 1);
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        if (err instanceof PuzzleNotFoundError) {
          setLoad({ status: "not-ready" });
          return;
        }
        if (err instanceof PremiumRequiredError) {
          setLoad({ status: "premium", signedOut: err.signedOut });
          return;
        }
        trackError("manifest", err.message, { mode: "daily", puzzleNumber: n });
        setLoad({ status: "error", message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [refresh, openSheet, attempt]);

  const finished = !!result;
  const closeDialog = useCallback(() => {
    setDialog("none");
    // A finished game may sit under the expanded sheet: keep the dialog's own focus restore instead.
    if (!finished) frame.current?.focus();
  }, [finished]);

  const toggleSheet = useCallback((open: boolean) => {
    setSheetOpen(open);
    setShareLabel("");
  }, []);

  // Mewtex watches from its perch: every guess gets a face, some get a line.
  const playing = load.status === "ready" ? load.slot : null;
  const watch = useWatch({
    seed: load.status === "ready" ? lineSeed(load.manifest.puzzleNumber, load.slot.slot) : 0,
    active: load.status === "ready" && !load.boardless && !result,
    maxTries: playing?.maxTries ?? 1,
    ...(playing?.lives !== undefined ? { lives: playing.lives } : {}),
  });
  const onGuess = watch.onGuess;

  // A fresh puzzle 2 or 3: Mewtex says how it feels about the day so far.
  const openKey = load.status === "ready" && !load.boardless && !result && load.savedState === null ? `${load.manifest.puzzleNumber}.${load.slot.slot}` : null;
  useEffect(() => {
    if (!openKey || load.status !== "ready") return;
    const previous = load.progress[load.slot.slot - 2]?.result ?? null;
    const timer = setTimeout(() => watch.onOpen(load.slot.slot, previous ? scoreTier(previous) !== "missed" : null), 600);
    return () => clearTimeout(timer);
    // Once per fresh puzzle.
  }, [openKey]);

  // An account sync can bring in this puzzle's result from another device,
  // and signing out clears it: show what the device holds now.
  const onResultsChanged = useCallback(() => {
    if (load.status !== "ready") return;
    const stored = getResultStore().get(load.slot.puzzleId);
    if (stored && !result) openSheet();
    setResult(stored);
    setLoad({ ...load, progress: readDayProgress(load.manifest.puzzleNumber, load.manifest.puzzles) });
  }, [load, result, openSheet]);
  useResultsChanged(onResultsChanged);

  const onComplete = useCallback(
    (r: CompleteResult) => {
      // A puzzle left open past midnight is no longer today's: don't record it.
      if (load.status !== "ready" || todayNumber !== currentPuzzleNumber()) return;
      const { manifest, slot } = load;
      boardLive.current = r.continues === true;
      // A restored game reports its result again on reopen: the first one stands, and the
      // sheet stays as the player left it (they may have collapsed it to see the review).
      if (result && result.puzzleNumber === manifest.puzzleNumber && slotOf(result) === slot.slot) return;
      let recorded: PuzzleResult;
      try {
        recorded = getResultStore().record({
          puzzleNumber: manifest.puzzleNumber,
          slot: slot.slot,
          gameId: slot.game.id,
          ...(slot.puzzleId !== slot.game.id ? { puzzleId: slot.puzzleId } : {}),
          gameTitle: slot.title,
          outcome: r.outcome,
          tries: r.tries,
          maxTries: slot.maxTries,
          shareBody: r.shareBody,
          ...(r.scoreLabel !== undefined ? { scoreLabel: r.scoreLabel } : {}),
          ...(r.score !== undefined ? { score: r.score } : {}),
          ...(r.perfect !== undefined ? { perfect: r.perfect } : {}),
          completedAt: new Date().toISOString(),
        });
        refresh();
      } catch {
        setSaveError("Could not save your result. Check available browser storage.");
        return;
      }
      pushResult(recorded);
      const nextProgress = readDayProgress(manifest.puzzleNumber, manifest.puzzles);
      const where = { mode: "daily", gameId: slot.game.id, puzzleId: slot.puzzleId, puzzleNumber: manifest.puzzleNumber, slot: slot.slot } as const;
      track({ ...where, name: "puzzle_finish", props: { outcome: r.outcome, score: r.score, perfect: r.perfect, tries: r.tries, maxTries: slot.maxTries } });
      if (dayComplete(nextProgress)) track({ mode: "daily", puzzleNumber: manifest.puzzleNumber, name: "day_complete" });
      setResult(recorded);
      setLoad({ ...load, progress: nextProgress });
      // Lost but still playable: the result is in the bar, and the board keeps the player.
      if (r.continues) setSheetOpen(false);
      else if (dayComplete(nextProgress)) {
        // The day's last finish: Mewtex's Verdict takes the place of the puzzle's own reveal and celebration.
        setSheetOpen(false);
        setFinale("fresh");
        return;
      } else openSheet();
      celebration.start();
    },
    [load, refresh, todayNumber, openSheet, result, celebration],
  );

  const progress = load.status === "ready" || load.status === "locked" ? load.progress : [];
  const complete = dayComplete(progress);
  const isToday = puzzleNumber === null || todayNumber === null || puzzleNumber === todayNumber;
  // Past days the player hasn't touched need Premium (when Premium is switched on),
  // and days after today are for the dev tier.
  const premium = usePremium();
  const signedIn = useAccount().status === "signed-in";
  const devTier = useDevTier();
  const access =
    (load.status === "ready" || load.status === "locked") && todayNumber !== null
      ? dayAccess({
          enabled: PREMIUM_ENABLED,
          puzzleNumber: load.manifest.puzzleNumber,
          today: todayNumber,
          progress: load.progress,
          premium,
          devTier,
        })
      : load.status === "premium"
        ? premiumOnlyAccess({ enabled: PREMIUM_ENABLED, premium })
        : "open";
  // Signed in (they may have finished this day elsewhere) or subscribed while the sheet was up: ask the server once more.
  useEffect(() => {
    if (load.status !== "premium") return;
    const as = access === "open" ? "premium" : signedIn && load.signedOut ? "player" : null;
    if (!as) return;
    if (askedAs.current.has(as)) {
      if (as === "premium") setLoad({ status: "error", message: "Could not check your Premium. Reload the page to try again." });
      return;
    }
    askedAs.current.add(as);
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  }, [load, access, signedIn]);
  const devUnlock = unlockAll && devTier.dev.status === "ready" && devTier.dev.dev;
  // A dev's `?unlock=1` opens a puzzle that waits on an earlier one.
  useEffect(() => {
    if (load.status !== "locked" || !devUnlock) return;
    const slot = load.manifest.puzzles[load.slot - 1]!;
    const existing = load.progress[load.slot - 1]!.result;
    setResult(existing);
    if (existing) openSheet();
    const savedState = getResultStore().loadGameState(slot.puzzleId);
    const { manifest, progress } = load;
    setLoad({ status: "ready", manifest, slot, progress, savedState, boardless: !!existing && savedState === null, rev: 0 });
  }, [load, devUnlock, openSheet]);
  // Still finding out whether `?unlock=1` applies: don't flash "go in order" at a dev.
  const unlockPending = unlockAll && load.status === "locked" && devTier.enabled && devTier.dev.status === "unknown";

  const entries = progress.flatMap((p) => (p.result ? [{ title: p.summary.title, result: p.result }] : []));
  const share = useCallback(async () => {
    if (load.status !== "ready" || !complete) return;
    const outcome = await shareDay(load.manifest.puzzleNumber, entries);
    if (outcome === "copied") playHostSound("share");
    if (outcome !== "shared") setShareLabel(outcome === "copied" ? "Copied!" : "Not shared");
  }, [load, entries, complete]);

  const slot = load.status === "ready" ? load.slot : null;
  const stats = player?.allStats ?? null;
  // The results sheet shows this game's all-time record (not the day's: the meter is the day).
  const gameId = result?.gameId;
  const gameStats = useMemo(
    () => (player && gameId ? computeStats(player.history.filter((r) => r.gameId === gameId), player.today) : null),
    [player, gameId],
  );
  // Links stay on today's page without a number, so they survive midnight.
  const linkNumber = isToday ? undefined : (puzzleNumber ?? undefined);
  const upNext = nextSlot(progress);
  const nextUp = upNext !== null && slot && upNext !== slot.slot ? progress[upNext - 1]!.summary : null;
  const finish = result && slot ? finishReaction(result, slot.slot, entries.map((e) => e.result)) : null;
  // The day's Purr Meter: the puzzle just finished fills its share after the tier mark stamps.
  const dayResults = entries.map((e) => e.result);
  const meter = dayMeter(dayResults, PUZZLES_PER_DAY);
  const step = result && slot ? meterStep(dayResults, slot.slot, PUZZLES_PER_DAY) : null;
  const fillSlot = celebration.playing && step && slot ? slot.slot : null;
  const fillBefore = step?.before ?? 0;
  const fillCrossed = step?.crossed ?? false;
  const meterFill = useMemo(
    () => (fillSlot === null ? null : { slot: fillSlot, before: fillBefore, crossed: fillCrossed }),
    // A new fill per fresh finish (run), not per render.
    [fillSlot, fillBefore, fillCrossed, celebration.run],
  );

  const finaleStreaks = useMemo(
    () =>
      isToday && player
        ? { days: player.allStats.currentStreak, mewtex: mewtexStreaks(player.history, player.today, PUZZLES_PER_DAY).current }
        : null,
    [isToday, player],
  );
  // Closing the verdict lands on the last puzzle's results, as its own finish would have.
  const closeFinale = useCallback(() => {
    setFinale("closed");
    openSheet();
  }, [openSheet]);

  const reopenFinale = useCallback(() => setFinale("open"), []);

  // The theme plays softly while you think, brightly over the results, and as a lullaby once the day is done.
  useMusicScene(load.status === "loading" ? null : complete ? "napping" : load.status === "ready" && !result ? "focus" : "full");

  // After a fresh finish's stinger: a chime if the next puzzle just opened, or the streak going up.
  const afterFinish = finish && celebration.run ? (nextUp ? "unlock" : complete && player && player.allStats.currentStreak > 0 ? "streak" : null) : null;
  const finishKind = finish?.kind;
  useEffect(() => {
    if (!afterFinish || !finishKind) return;
    const timer = setTimeout(() => playHostSound(afterFinish), FINISH_DELAY_MS + stingerMs(finishKind) + 250);
    return () => clearTimeout(timer);
    // Once per fresh finish.
  }, [celebration.run]);

  // A game frame is on the page: the sheet's reveal waits until it has its height.
  const frameKey = load.status === "ready" && !load.boardless ? `${load.manifest.puzzleNumber}.${load.slot.slot}:${load.rev}` : null;

  return (
    <main className="shell" data-puzzle-number={puzzleNumber ?? undefined} data-slot={slot?.slot} data-puzzle-id={slot?.puzzleId}>
      <header className="topbar" data-screen-edge="top">
        <div className="brand">
          <h1>
            <Link href="/" className="home-link">
              <Wordmark />
            </Link>
          </h1>
          {puzzleNumber !== null && (
            <span className="puzzle-meta">
              #{puzzleNumber}
              {slot ? ` · ${slot.slot}/${PUZZLES_PER_DAY} · ${slot.title}` : ""}
            </span>
          )}
        </div>
        <nav className="actions">
          {browseLocked ? (
            <button
              type="button"
              className="icon-button"
              data-locked
              aria-label="All days (Premium)"
              title="All days (Premium)"
              onClick={openBrowsePremium}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <rect x="1" y="1" width="6" height="6" rx="1.5" />
                <rect x="9" y="1" width="6" height="6" rx="1.5" />
                <rect x="1" y="9" width="6" height="6" rx="1.5" />
                <rect x="9" y="9" width="6" height="6" rx="1.5" />
              </svg>
              <LockIcon size={14} className="lock-icon icon-lock-badge" />
            </button>
          ) : (
            <Link href="/games/" className="icon-button" aria-label="All days" title="All days">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <rect x="1" y="1" width="6" height="6" rx="1.5" />
                <rect x="9" y="1" width="6" height="6" rx="1.5" />
                <rect x="1" y="9" width="6" height="6" rx="1.5" />
                <rect x="9" y="9" width="6" height="6" rx="1.5" />
              </svg>
            </Link>
          )}
          <button type="button" className="icon-button" aria-label="How to play" onClick={() => setDialog("help")}>
            ?
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Statistics"
            onClick={() => (result && slot ? openSheet() : setDialog("stats"))}
          >
            ▤
          </button>
          <SoundButton />
        </nav>
      </header>

      {player && !player.persistent && <p role="alert">Storage is unavailable. Progress will be lost on reload.</p>}
      {saveError && <p role="alert">{saveError}</p>}
      <div className={result && slot ? "play-area has-results" : "play-area"}>
        <section className="stage">
          {/* Mewtex perches from the first paint and stays after the finish, so the game never moves under him. */}
          {(load.status === "loading" || (load.status === "ready" && access === "open" && !load.boardless)) && (
            <Perch perch={finish ? { mood: finish.mood, line: null, beat: 0 } : watch.perch} />
          )}
          {load.status === "loading" && (
            <div className="game-slot">
              <GameLoader label={isToday ? "Loading today's puzzles…" : `Loading puzzle #${puzzleNumber}…`} />
            </div>
          )}
          {(load.status === "not-ready" || access === "future") && (
            <div className="notice notice-stack">
              <p>
                {isToday
                  ? "Today's puzzles aren't ready yet. Mewtex is still compiling them."
                  : `Puzzle #${puzzleNumber} isn't ready yet. Mewtex is still compiling it.`}
              </p>
              <div className="button-row">
                {browseLocked ? (
                  <button type="button" className="ghost-button locked-button" data-locked onClick={openBrowsePremium}>
                    <LockIcon size={16} />
                    Browse all days<span className="visually-hidden"> (Premium)</span>
                  </button>
                ) : (
                  <Link href="/games/" className="ghost-button">
                    Browse all days
                  </Link>
                )}
                <Link href="/" className="ghost-button">
                  Back to today
                </Link>
              </div>
            </div>
          )}
          {(access === "checking" || unlockPending) && <PremiumChecking />}
          {access === "premium" && load.status !== "loading" && puzzleNumber !== null && (
            <PremiumGate feature={{ kind: "day", puzzleNumber }} />
          )}
          {load.status === "locked" && access === "open" && !unlockPending && !devUnlock && (
            <div className="notice notice-stack">
              <MewtexSays mood="smug" line="Nice try. My puzzles go in order." />
              <p>
                Finish puzzle {nextSlot(load.progress)} first: puzzle {load.slot} unlocks after it.
              </p>
              <DayList progress={load.progress} puzzleNumber={linkNumber} showTaglines={false} />
              <a className="primary-button" href={playHref(nextSlot(load.progress) ?? 1, linkNumber)}>
                Play puzzle {nextSlot(load.progress)}
              </a>
            </div>
          )}
          {load.status === "error" && <p className="notice error">{load.message}</p>}
          {load.status === "ready" && access === "open" && load.boardless && (
            <p className="notice">This result was restored without a board. <Link href="/">Return home</Link></p>
          )}
          {load.status === "ready" && access === "open" && !load.boardless && (
            <GameFrame
              key={frameKey!}
              ref={frame}
              src={gameUrl(load.slot.game)}
              loadingLabel={`Loading ${load.slot.title}…`}
              puzzleNumber={load.manifest.puzzleNumber}
              maxTries={load.slot.maxTries}
              puzzle={load.slot.puzzle}
              savedState={load.savedState}
              focusOnReady={!result}
              onState={(s) => {
                watch.onActivity();
                if ((result && !boardLive.current) || currentPuzzleNumber() !== todayNumber) return;
                try {
                  getResultStore().saveGameState(load.slot.puzzleId, s);
                } catch {
                  setSaveError("Could not save your board. Check available browser storage.");
                }
              }}
              events={{
                mode: "daily",
                gameId: load.slot.game.id,
                puzzleId: load.slot.puzzleId,
                puzzleNumber: load.manifest.puzzleNumber,
                slot: load.slot.slot,
              }}
              onGuess={onGuess}
              onComplete={onComplete}
              onError={(message) => setLoad({ status: "error", message })}
              onSettled={() => setSettledFrame(frameKey)}
            />
          )}
        </section>
        {result && slot && (
          <ResultsSheet
            tier={scoreTier(result)}
            tierLabel={TIER_META[scoreTier(result)].label}
            play={celebration.playing}
            score={displayScore(result)}
            expanded={sheetOpen}
            onExpandedChange={toggleSheet}
            focusRequest={sheetFocus}
            settled={frameKey === null || settledFrame === frameKey}
            action={
              nextUp ? (
                <a className="primary-button results-action" href={playHref(nextUp.slot, linkNumber)}>
                  <span className="results-action-text">
                    <span className="results-action-kicker">Next:</span>{" "}
                    <span className="results-action-label">{nextUp.title}</span>
                  </span>
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                    <path d="M2 7h9M7.5 3 11.5 7l-4 4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              ) : (
                complete && (
                  <>
                    <button type="button" className="primary-button results-action" onClick={share}>
                      <span className="results-action-label">{shareLabel || "Share score"}</span>
                    </button>
                    <ShareStatus label={shareLabel} />
                  </>
                )
              )
            }
          >
            {/*
              The bar above is the result (tier, score) and the one next step, and the top bar names
              the game and the day: the body never repeats them, nor lists the day's games.
            */}
            <div className="result-summary" data-play={celebration.playing || undefined}>
              <MewtexSays mood={finish!.mood} line={finish!.line} react={celebration.playing ? finish!.kind : undefined} />
            </div>
            <PurrMeter meter={meter} fill={meterFill} delayMs={FINISH_DELAY_MS + 350} />
            {/* Until the day is done, the bar's Next is the next step: no countdown competing with it. */}
            {complete && (
              <div className="day-done">
                <p className="day-done-title">{isToday ? "All done for today" : `All ${PUZZLES_PER_DAY} done`}</p>
                <p className="next-puzzle day-done-line">
                  {isToday && player && player.allStats.currentStreak > 0 && (
                    <span className="streak-chip" data-testid="day-streak">
                      {player.allStats.currentStreak}-day streak
                    </span>
                  )}
                  <span>
                    <Countdown />
                  </span>
                </p>
                <button type="button" className="ghost-button day-done-verdict" onClick={() => setFinale("open")}>
                  See your day
                </button>
                <p className="share-note">{SHARE_NOTE}</p>
                {/* After Share score in the bar, a random game is the next thing to do: the home page's own spin. */}
                <SpinBanner variant="next" />
              </div>
            )}
            {gameStats && <StatsPanel stats={gameStats} game={slot.title} />}
            {load.status === "ready" && load.manifest.puzzleNumber === result.puzzleNumber && slotOf(result) === slot.slot && (
              <FeedbackPanel manifest={slot} target={{ puzzleNumber: result.puzzleNumber, slot: slotOf(result) }} />
            )}
            <AccountButton />
          </ResultsSheet>
        )}
        {finish && <Celebration kind={finish.kind} run={celebration.run} delayMs={FINISH_DELAY_MS} />}
      </div>

      {complete && load.status === "ready" && (
        <DayFinale
          open={finale !== "closed"}
          fresh={finale === "fresh"}
          onClose={closeFinale}
          onReturn={reopenFinale}
          puzzleNumber={load.manifest.puzzleNumber}
          entries={entries}
          meter={meter}
          streaks={finaleStreaks}
          onShare={share}
          shareLabel={shareLabel}
        />
      )}

      <Dialog open={dialog === "help"} title={slot ? `How to play ${slot.title}` : "How to play"} onClose={closeDialog}>
        <p>{slot?.rules ?? `Mewtex writes ${PUZZLES_PER_DAY} puzzles every day. Everyone gets the same ones.`}</p>
        <p className="muted">
          Mewtex writes {PUZZLES_PER_DAY} puzzles a day, played in order. Finish all {PUZZLES_PER_DAY} to keep your
          streak. New ones unlock every day at midnight Seattle time
          {unlockTime && ` (${unlockTime} where you are)`}.
        </p>
        <SoundSetting />
        <UnitsSetting />
      </Dialog>

      {dialog === "stats" && (
        <DialogWithAccount title="Statistics" onClose={closeDialog}>
          {progress.length > 0 && <DayList progress={progress} puzzleNumber={linkNumber} current={slot?.slot} showTaglines={false} />}
          {stats && <StatsPanel stats={stats} />}
          <p className="next-puzzle">
            <Countdown />
          </p>
          <AccountButton />
          <p className="dialog-footer-link">
            {browseLocked ? (
              <button type="button" className="text-button locked-button" onClick={openBrowsePremium}>
                <LockIcon size={14} />
                Browse all days<span className="visually-hidden"> (Premium)</span>
              </button>
            ) : (
              <Link href="/games/" className="text-button">
                Browse all days →
              </Link>
            )}
          </p>
        </DialogWithAccount>
      )}
      <PremiumDialog open={browsePremium} onClose={() => setBrowsePremium(false)} feature={{ kind: "browse" }} title="All days" />
    </main>
  );
}


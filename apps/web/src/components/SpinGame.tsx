"use client";

import { formatResultScore, type LevelManifest, levelKey, scoreTier, type SpinResult } from "@purrhaps/core";
import type { CompleteResult, GuessMeta } from "@purrhaps/sdk";
import { type Celebration as CelebrationKind, celebrationLine, type Reaction, resultReaction } from "@purrhaps/theme";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FeedbackPanel } from "@/feedback/FeedbackPanel";
import { premiumOnlyAccess } from "@/lib/access";
import { playHostSound } from "@/lib/audio";
import { FINISH_DELAY_MS, useCelebration } from "@/lib/celebration";
import { fetchLevelCatalog, fetchLevelManifest, gameUrl, PremiumRequiredError, PuzzleNotFoundError } from "@/lib/cdn";
import { PREMIUM_ENABLED } from "@/lib/config";
import { hostFonts } from "@/lib/fonts";
import { withoutEmoji } from "@/lib/format";
import { track, trackError } from "@/lib/events";
import { shareSpin } from "@/lib/share";
import { usePremium } from "@/lib/premium";
import { fetchFreeLevel, freeResult, getSpinStore, parseSpinParams, useSpinOffer } from "@/lib/spin";
import { useMusicScene } from "@/lib/useSound";
import { useWatch } from "@/lib/useWatch";
import { Celebration } from "./Celebration";
import { Dialog } from "./Dialog";
import { GameFrame, type GameFrameHandle, GameLoader } from "./GameFrame";
import { MewtexSays } from "./MewtexSays";
import { Wordmark } from "./Mascot";
import { PremiumChecking, PremiumGate } from "./PremiumGate";
import { ResultsSheet } from "./ResultsSheet";
import { ShareStatus } from "./ShareStatus";
import { SoundButton } from "./SoundButton";
import { SoundSetting } from "./SoundSetting";
import { UnitsSetting } from "./UnitsSetting";
import { PremiumDialog, preloadOn, preloadPremium, preloadSpin, SpinDialog } from "./OnDemand";
import { TIER_META } from "./StatsPanel";
import { Perch } from "./Perch";

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      manifest: LevelManifest;
      /** 1-based position of the level in its game's library: handed to the game as its puzzle number. */
      levelNumber: number;
      savedState: unknown;
    };

/** A stable seed per level, so Mewtex's lines read the same on every visit. */
function levelSeed(game: string, level: string): number {
  let h = 0;
  for (const c of levelKey(game, level)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return (h >>> 0) % 100_000;
}

function finishOf(result: SpinResult, seed: number): { kind: CelebrationKind; mood: Reaction["mood"]; line: string } {
  const tier = scoreTier(result);
  const base = resultReaction(tier, seed);
  return tier === "purrfect" ? { kind: "purrfect", mood: "won", line: celebrationLine("purrfect", seed) } : { kind: tier, ...base };
}

function displaySpinScore(result: SpinResult): string {
  return formatResultScore({ ...result, scoreLabel: withoutEmoji(result.scoreLabel ?? "") });
}

/**
 * One level from the random spin (`/spin/?game=<id>&level=<level>`). It plays
 * like a daily puzzle, but its result and board are kept by `SpinStore`, so
 * streaks, stats and the day list never see it. The results bar's one
 * action is Spin again. Without Premium only the day's free game opens here
 * (it comes with today's puzzles, so the server decides which it is); any
 * other level shows the Premium sheet, even from a direct link.
 */
export function SpinGame() {
  const [warmHome, setWarmHome] = useState(false);
  const [params, setParams] = useState<{ game: string; level: string } | null>(null);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [result, setResult] = useState<SpinResult | null>(null);
  const [dialog, setDialog] = useState<"none" | "help" | "spin" | "premium">("none");
  const offer = useSpinOffer();
  const [sheetOpen, setSheetOpen] = useState(true);
  const [sheetFocus, setSheetFocus] = useState(0);
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (saveError) trackError("save", saveError, { mode: "spin" });
  }, [saveError]);
  const [shareLabel, setShareLabel] = useState("");
  /** The level whose game frame has its height (see GameFrame's onSettled). */
  const [settledFrame, setSettledFrame] = useState<string | null>(null);
  const frame = useRef<GameFrameHandle>(null);
  const celebration = useCelebration();
  /** Today's free game when that's the level asked for, null when it's another one, undefined until known. */
  const [free, setFree] = useState<LevelManifest | null | undefined>(undefined);
  const premiumAccess = premiumOnlyAccess({ enabled: PREMIUM_ENABLED, premium: usePremium() });
  // No level asked for: the page just offers a spin, to everyone.
  const access = free || load.status === "missing" ? "open" : free === undefined ? "checking" : premiumAccess;
  const open = access === "open";
  /** The board stays playable after a saved loss: keep saving it (see DailyGame). */
  const boardLive = useRef(false);
  const lastBoard = useRef<unknown>(undefined);

  const openSheet = useCallback(() => {
    setSheetOpen(true);
    setSheetFocus((n) => n + 1);
  }, []);

  useEffect(() => {
    const wanted = parseSpinParams(window.location.search);
    setParams(wanted);
    if (!wanted) {
      setLoad({ status: "missing" });
      return;
    }
    let live = true;
    void fetchFreeLevel().then((level) => {
      if (live) setFree(level?.puzzle.game.id === wanted.game && level.level.id === wanted.level ? level : null);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const wanted = parseSpinParams(window.location.search);
    // The server only gives any other level to a Premium player.
    if (!wanted || !open || free === undefined) return;
    void hostFonts();
    let cancelled = false;
    Promise.all([free ?? fetchLevelManifest(wanted.game, wanted.level), fetchLevelCatalog()])
      .then(([manifest, catalog]) => {
        if (cancelled) return;
        const levels = catalog.games.find((g) => g.game.id === wanted.game)?.levels ?? [];
        const index = levels.findIndex((l) => l.id === wanted.level);
        const spins = getSpinStore();
        // Finished here on an earlier day, and now it's the free one again: a fresh go.
        if (free && !freeResult(free)) spins.startOver(wanted.game, wanted.level);
        const existing = spins.get(wanted.game, wanted.level);
        setResult(existing);
        if (existing) openSheet();
        const savedState = existing && existing.outcome !== "lost" ? null : spins.loadBoard(wanted.game, wanted.level);
        boardLive.current = existing?.outcome === "lost" && savedState !== null;
        lastBoard.current = undefined;
        setLoad({
          status: "ready",
          manifest,
          levelNumber: index >= 0 ? index + 1 : 1,
          // A finished level's board is gone, except one still being played past a loss.
          savedState,
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        if (err instanceof PuzzleNotFoundError) {
          setLoad({ status: "missing" });
          return;
        }
        if (err instanceof PremiumRequiredError) {
          setLoad({ status: "error", message: "Could not check your Premium. Reload the page to try again." });
          return;
        }
        trackError("manifest", err.message, { mode: "spin", gameId: wanted.game, puzzleId: `${wanted.game}/${wanted.level}` });
        setLoad({ status: "error", message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [openSheet, open, free]);

  const slot = load.status === "ready" ? load.manifest.puzzle : null;
  const seed = params ? levelSeed(params.game, params.level) : 0;

  // Mewtex watches from its perch: every guess gets a face, some get a line.
  const watch = useWatch({
    seed,
    active: access === "open" && load.status === "ready" && !result,
    maxTries: slot?.maxTries ?? 1,
    ...(slot?.lives !== undefined ? { lives: slot.lives } : {}),
  });
  const onGuess = watch.onGuess;

  const onComplete = useCallback(
    (r: CompleteResult) => {
      if (load.status !== "ready" || !params) return;
      boardLive.current = r.continues === true;
      // A restored game reports its result again on reopen: the first one stands.
      if (result) return;
      let recorded: SpinResult;
      try {
        recorded = getSpinStore().record({
          game: params.game,
          level: params.level,
          gameTitle: load.manifest.puzzle.title,
          outcome: r.outcome,
          tries: r.tries,
          maxTries: load.manifest.puzzle.maxTries,
          ...(r.scoreLabel !== undefined ? { scoreLabel: r.scoreLabel } : {}),
          ...(r.score !== undefined ? { score: r.score } : {}),
          ...(r.perfect !== undefined ? { perfect: r.perfect } : {}),
          completedAt: new Date().toISOString(),
        });
      } catch {
        setSaveError("Could not save your result. Check available browser storage.");
        return;
      }
      // Recording drops the board; one still being played keeps its place.
      if (r.continues && lastBoard.current !== undefined) {
        try {
          getSpinStore().saveBoard(params.game, params.level, lastBoard.current);
        } catch {
          setSaveError("Could not save your board. Check available browser storage.");
        }
      }
      track({
        mode: "spin",
        gameId: params.game,
        puzzleId: `${params.game}/${params.level}`,
        name: "puzzle_finish",
        props: { outcome: r.outcome, score: r.score, perfect: r.perfect, tries: r.tries, maxTries: load.manifest.puzzle.maxTries },
      });
      setResult(recorded);
      // Lost but still playable: the result is in the bar, and the board keeps the player.
      if (r.continues) setSheetOpen(false);
      else openSheet();
      celebration.start();
    },
    [load, params, result, openSheet, celebration],
  );

  const tier = result ? scoreTier(result) : null;
  const score = result ? displaySpinScore(result) : "";
  const finish = result ? finishOf(result, seed) : null;
  useMusicScene(
    access === "checking" || load.status === "loading" ? null : access === "open" && load.status === "ready" && !result ? "focus" : "full",
  );

  const share = useCallback(async () => {
    if (!result) return;
    const outcome = await shareSpin(result.gameTitle, { ...result, scoreLabel: result.scoreLabel && withoutEmoji(result.scoreLabel) });
    if (outcome === "copied") playHostSound("share");
    setShareLabel(outcome === "copied" ? "Copied!" : outcome === "failed" ? "Not shared" : "");
  }, [result]);

  const closeDialog = useCallback(() => {
    setDialog("none");
    if (!result) frame.current?.focus();
  }, [result]);

  return (
    <main
      className="shell"
      data-mode="spin"
      data-spin-game={params?.game}
      data-spin-level={params?.level}
    >
      <header className="topbar" data-screen-edge="top">
        <div className="brand">
          <h1>
            <Link href="/" className="home-link" prefetch={warmHome ? null : false} {...preloadOn(() => setWarmHome(true))}>
              <Wordmark />
            </Link>
          </h1>
          <span className="puzzle-meta">
            {load.status === "ready" ? `${load.manifest.puzzle.title} · Level ${load.levelNumber}` : "Random game"}
          </span>
        </div>
        <nav className="actions">
          <button type="button" className="icon-button" aria-label="How to play" onClick={() => setDialog("help")}>
            ?
          </button>
          <SoundButton />
        </nav>
      </header>

      {saveError && <p role="alert">{saveError}</p>}
      <div className={access === "open" && result && tier ? "play-area has-results" : "play-area"}>
        <section className="stage">
          {access === "checking" &&
            (free === undefined ? (
              <div className="game-slot">
                <GameLoader label="Loading your random game…" />
              </div>
            ) : (
              <PremiumChecking />
            ))}
          {access === "premium" && <PremiumGate feature={{ kind: "spin" }} />}
          {/* Mewtex perches from the first paint and stays after the finish, so the game never moves under him. */}
          {access === "open" && (load.status === "loading" || (load.status === "ready" && params)) && (
            <Perch perch={finish ? { mood: finish.mood, line: null, beat: 0 } : watch.perch} />
          )}
          {access === "open" && load.status === "loading" && (
            <div className="game-slot">
              <GameLoader label="Loading your random game…" />
            </div>
          )}
          {access === "open" && (load.status === "missing" || load.status === "error") && (
            <div className="notice notice-stack">
              <p>
                {load.status === "error"
                  ? load.message
                  : params
                    ? "That level doesn't exist. Spin for another one."
                    : "Roll the dice for a game and level outside today's three."}
              </p>
              <div className="button-row">
                <button type="button" className="primary-button" {...preloadOn(preloadSpin)} onClick={() => setDialog("spin")}>
                  Random game
                </button>
                <Link href="/" className="ghost-button">
                  Back to today
                </Link>
              </div>
            </div>
          )}
          {access === "open" && load.status === "ready" && params && (
            <GameFrame
              key={levelKey(params.game, params.level)}
              ref={frame}
              src={gameUrl(load.manifest.puzzle.game)}
              loadingLabel={`Loading ${load.manifest.puzzle.title}…`}
              frameTitle="Random game"
              puzzleNumber={load.levelNumber}
              maxTries={load.manifest.puzzle.maxTries}
              puzzle={load.manifest.puzzle.puzzle}
              savedState={load.savedState}
              focusOnReady={!result}
              onState={(s) => {
                watch.onActivity();
                lastBoard.current = s;
                if (result && !boardLive.current) return;
                try {
                  getSpinStore().saveBoard(params.game, params.level, s);
                } catch {
                  setSaveError("Could not save your board. Check available browser storage.");
                }
              }}
              events={{ mode: "spin", gameId: params.game, puzzleId: `${params.game}/${params.level}` }}
              onGuess={onGuess}
              onComplete={onComplete}
              onError={(message) => setLoad({ status: "error", message })}
              onSettled={() => setSettledFrame(levelKey(params.game, params.level))}
            />
          )}
        </section>
        {access === "open" && result && tier && (
          <ResultsSheet
            tier={tier}
            tierLabel={TIER_META[tier].label}
            play={celebration.playing}
            score={score}
            expanded={sheetOpen}
            onExpandedChange={(open) => {
              setSheetOpen(open);
              setShareLabel("");
            }}
            focusRequest={sheetFocus}
            settled={!(load.status === "ready" && params) || settledFrame === levelKey(params.game, params.level)}
            action={
              premiumAccess === "premium" ? (
                <button type="button" className="primary-button results-action" {...preloadOn(preloadPremium)} onClick={() => setDialog("premium")}>
                  <span className="results-action-label">Get unlimited random games</span>
                </button>
              ) : (
                <button type="button" className="primary-button results-action" {...preloadOn(preloadSpin)} onClick={() => setDialog("spin")}>
                  <span className="results-action-label">Spin again</span>
                </button>
              )
            }
          >
            <div className="result-summary" data-play={celebration.playing || undefined}>
              <MewtexSays mood={finish!.mood} line={finish!.line} react={celebration.playing ? finish!.kind : undefined} />
            </div>
            <div className="spin-done">
              <p className="spin-done-note">
                Random games don&apos;t count toward your streak or stats.
                {premiumAccess === "premium" && " There's a new free one every day at midnight Seattle time."}
              </p>
              <div className="button-row">
                <button type="button" className="ghost-button" onClick={share} data-testid="spin-share">
                  {shareLabel || "Share score"}
                </button>
                <ShareStatus label={shareLabel} />
                <Link href="/" className="ghost-button">
                  Back to today
                </Link>
              </div>
            </div>
            {load.status === "ready" && params && (
              <FeedbackPanel manifest={load.manifest.puzzle} target={{ level: levelKey(params.game, params.level) }} />
            )}
          </ResultsSheet>
        )}
        {finish && <Celebration kind={finish.kind} run={celebration.run} delayMs={FINISH_DELAY_MS} />}
      </div>

      <Dialog open={dialog === "help"} title={slot ? `How to play ${slot.title}` : "How to play"} onClose={closeDialog}>
        <p>{slot?.rules ?? "A random game and level, outside today's puzzles."}</p>
        <p className="muted">
          Random games are extra levels, outside today&apos;s three. They never count toward your streak, stats or today&apos;s puzzles.
        </p>
        <SoundSetting />
        <UnitsSetting />
      </Dialog>
      <SpinDialog open={dialog === "spin"} offer={offer} onClose={closeDialog} />
      <PremiumDialog open={dialog === "premium"} onClose={closeDialog} feature={{ kind: "spin-played" }} title="Random game" />
    </main>
  );
}

"use client";

import {
  computeStats,
  type DailyManifest,
  formatResultScore,
  type PuzzleResult,
  scoreTier,
} from "@purrhaps/core";
import type { CompleteResult } from "@purrhaps/sdk";
import { pickLine, type Reaction, watchReaction } from "@purrhaps/theme";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FeedbackPanel } from "@/feedback/FeedbackPanel";
import { fetchManifest, gameUrl, PuzzleNotFoundError } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { currentPuzzleNumber, parseRequestedPuzzleNumber } from "@/lib/day";
import { formatLocalUnlockTime } from "@/lib/format";
import { shareResult } from "@/lib/share";
import { getResultStore } from "@/lib/storage";
import { Countdown } from "./Countdown";
import { Dialog } from "./Dialog";
import { GameFrame, type GameFrameHandle } from "./GameFrame";
import { MewtexSays } from "./MewtexSays";
import { SimulationBanner } from "./SimulationBanner";
import { StatsPanel } from "./StatsPanel";
import { Watcher } from "./Watcher";

type Load =
  | { status: "loading" }
  | { status: "not-ready" }
  | { status: "error"; message: string }
  | { status: "ready"; manifest: DailyManifest; savedState: unknown };

export function DailyGame() {
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [todayNumber, setTodayNumber] = useState<number | null>(null);
  const [unlockTime, setUnlockTime] = useState("");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [result, setResult] = useState<PuzzleResult | null>(null);
  const [dialog, setDialog] = useState<"none" | "help" | "results">("none");
  const [copied, setCopied] = useState(false);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const frame = useRef<GameFrameHandle>(null);

  useEffect(() => () => clearTimeout(reactionTimer.current), []);

  useEffect(() => {
    const today = currentPuzzleNumber();
    const requested = parseRequestedPuzzleNumber(window.location.search);
    const n = requested ?? today;
    setTodayNumber(today);
    setPuzzleNumber(n);
    setUnlockTime(formatLocalUnlockTime(today + 1));

    const store = getResultStore();

    let cancelled = false;
    fetchManifest(n)
      .then((manifest) => {
        if (cancelled) return;
        store.forgetStale(n, manifest.game.id);
        const existing = store.get(n);
        setResult(existing);
        if (existing) setDialog("results");
        setLoad({ status: "ready", manifest, savedState: store.loadGameState(n) });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setLoad(err instanceof PuzzleNotFoundError ? { status: "not-ready" } : { status: "error", message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeDialog = useCallback(() => {
    setDialog("none");
    setCopied(false);
    frame.current?.focus();
  }, []);

  // Mewtex reacts to each guess for a few seconds.
  const onGuess = useCallback(
    (tries: number) => {
      if (load.status !== "ready") return;
      const next = watchReaction(tries, load.manifest.maxTries, load.manifest.puzzleNumber);
      if (!next) return;
      setReaction(next);
      clearTimeout(reactionTimer.current);
      reactionTimer.current = setTimeout(() => setReaction(null), 3500);
    },
    [load],
  );

  const onComplete = useCallback(
    (r: CompleteResult) => {
      if (load.status !== "ready") return;
      const { manifest } = load;
      const recorded = getResultStore().record({
        puzzleNumber: manifest.puzzleNumber,
        gameId: manifest.game.id,
        outcome: r.outcome,
        tries: r.tries,
        maxTries: manifest.maxTries,
        shareBody: r.shareBody,
        ...(r.scoreLabel !== undefined ? { scoreLabel: r.scoreLabel } : {}),
        ...(r.score !== undefined ? { score: r.score } : {}),
        ...(r.perfect !== undefined ? { perfect: r.perfect } : {}),
        completedAt: new Date().toISOString(),
      });
      clearTimeout(reactionTimer.current);
      setReaction(null);
      setResult(recorded);
      setDialog("results");
    },
    [load],
  );

  const share = useCallback(async () => {
    if (load.status !== "ready" || !result) return;
    if ((await shareResult(load.manifest.title, result)) === "copied") setCopied(true);
  }, [load, result]);

  const manifest = load.status === "ready" ? load.manifest : null;
  const stats = todayNumber !== null ? computeStats(getResultStoreSafe(), todayNumber) : null;
  const isToday = puzzleNumber === null || todayNumber === null || puzzleNumber === todayNumber;

  return (
    <main className="shell" data-puzzle-number={puzzleNumber ?? undefined}>
      <SimulationBanner />
      <header className="topbar">
        <div className="brand">
          <h1>
            <Link href="/" className="home-link">
              {SITE_NAME}
            </Link>
          </h1>
          {puzzleNumber !== null && (
            <span className="puzzle-meta">
              #{puzzleNumber}
              {manifest ? ` · ${manifest.title}` : ""}
            </span>
          )}
        </div>
        <nav className="actions">
          {load.status === "ready" && !result && <Watcher reaction={reaction} />}
          <Link href="/games/" className="icon-button" aria-label="All games" title="All games">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <rect x="1" y="1" width="6" height="6" rx="1.5" />
              <rect x="9" y="1" width="6" height="6" rx="1.5" />
              <rect x="1" y="9" width="6" height="6" rx="1.5" />
              <rect x="9" y="9" width="6" height="6" rx="1.5" />
            </svg>
          </Link>
          <button type="button" className="icon-button" aria-label="How to play" onClick={() => setDialog("help")}>
            ?
          </button>
          <button type="button" className="icon-button" aria-label="Statistics" onClick={() => setDialog("results")}>
            ▤
          </button>
        </nav>
      </header>

      <section className="stage">
        {load.status === "loading" && (
          <p className="notice">{isToday ? "Loading today's puzzle…" : `Loading puzzle #${puzzleNumber}…`}</p>
        )}
        {load.status === "not-ready" && (
          <div className="notice notice-stack">
            <p>
              {isToday
                ? "Today's game isn't ready yet. Mewtex is still compiling it."
                : `Puzzle #${puzzleNumber}'s game isn't ready yet. Mewtex is still compiling it.`}
            </p>
            <div className="button-row">
              <Link href="/games/" className="ghost-button">
                Browse all games
              </Link>
              <Link href="/" className="ghost-button">
                Back to today
              </Link>
            </div>
          </div>
        )}
        {load.status === "error" && <p className="notice error">{load.message}</p>}
        {load.status === "ready" && (
          <GameFrame
            key={load.manifest.puzzleNumber}
            ref={frame}
            src={gameUrl(load.manifest.game)}
            puzzleNumber={load.manifest.puzzleNumber}
            maxTries={load.manifest.maxTries}
            puzzle={load.manifest.puzzle}
            savedState={load.savedState}
            onState={(s) => getResultStore().saveGameState(load.manifest.puzzleNumber, s)}
            onGuess={onGuess}
            onComplete={onComplete}
            onError={(message) => setLoad({ status: "error", message })}
          />
        )}
      </section>

      <Dialog open={dialog === "help"} title={manifest ? `How to play ${manifest.title}` : "How to play"} onClose={closeDialog}>
        <p>{manifest?.rules ?? "A new puzzle every day. Everyone gets the same one."}</p>
        <p className="muted">
          Everyone plays the same puzzle. A new one unlocks every day at midnight Seattle time
          {unlockTime && ` (${unlockTime} where you are)`}.
        </p>
      </Dialog>

      <Dialog
        open={dialog === "results"}
        title={resultDialogTitle(result)}
        onClose={closeDialog}
      >
        {result && (
          <div className="result-summary">
            <MewtexSays mood={result.outcome} line={pickLine(result.outcome, result.puzzleNumber)} />
            <p className="result-score">
              #{result.puzzleNumber} · {formatResultScore(result)}
            </p>
            {result.shareBody && <pre className="share-preview">{result.shareBody}</pre>}
            <button type="button" className="primary-button" onClick={share}>
              {copied ? "Copied!" : "Share"}
            </button>
          </div>
        )}
        {result && manifest?.puzzleNumber === result.puzzleNumber && <FeedbackPanel manifest={manifest} result={result} />}
        {stats && <StatsPanel stats={stats} highlightTier={result ? scoreTier(result) : undefined} />}
        <p className="next-puzzle">
          <Countdown />
        </p>
        <p className="dialog-footer-link">
          <Link href="/games/" className="text-button">
            Browse all games →
          </Link>
        </p>
      </Dialog>
    </main>
  );
}

function resultDialogTitle(result: PuzzleResult | null): string {
  if (!result) return "Statistics";
  const tier = scoreTier(result);
  if (tier === "purrfect") return "Purrfect!";
  if (tier === "missed") return "Knocked off the table";
  return "You landed it!";
}

function getResultStoreSafe(): PuzzleResult[] {
  return typeof window === "undefined" ? [] : getResultStore().all();
}

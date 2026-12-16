"use client";

import { type DailyManifest, type PuzzleResult, scoreTier } from "@purrhaps/core";
import type { CompleteResult } from "@purrhaps/sdk";
import { pickLine, type Reaction, watchReaction } from "@purrhaps/theme";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FeedbackPanel } from "@/feedback/FeedbackPanel";
import { fetchManifest, gameUrl, PuzzleNotFoundError, recheckManifest } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { hostFonts } from "@/lib/fonts";
import { displayScore, formatLocalUnlockTime } from "@/lib/format";
import { shareNote, shareResult } from "@/lib/share";
import { getResultStore } from "@/lib/storage";
import { usePlayer } from "@/lib/usePlayer";
import { SocialPanel } from "@/social/SocialPanel";
import { Countdown } from "./Countdown";
import { Dialog } from "./Dialog";
import { GameFrame, type GameFrameHandle, GameLoader } from "./GameFrame";
import { MewtexSays } from "./MewtexSays";
import { SimulationBanner } from "./SimulationBanner";
import { StatsPanel } from "./StatsPanel";
import { Watcher } from "./Watcher";

type Load =
  | { status: "loading" }
  | { status: "not-ready" }
  | { status: "error"; message: string }
  /** `rev` counts manifest replacements (a recheck found a newer one), to restart the game frame. */
  | { status: "ready"; manifest: DailyManifest; savedState: unknown; rev: number };

export function DailyGame() {
  const { player, refresh } = usePlayer("play");
  const puzzleNumber = player?.puzzleNumber ?? null;
  const todayNumber = player?.today ?? null;
  const result = player?.result;
  const [unlockTime, setUnlockTime] = useState("");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [dialog, setDialog] = useState<"none" | "help" | "results">("none");
  const [shareLabel, setShareLabel] = useState("Share");
  const [saveError, setSaveError] = useState("");
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const frame = useRef<GameFrameHandle>(null);

  useEffect(() => () => clearTimeout(reactionTimer.current), []);

  useEffect(() => {
    if (load.status === "ready" && result) setDialog("results");
  }, [load.status, result?.puzzleNumber]);

  useEffect(() => {
    if (puzzleNumber === null || todayNumber === null) return;
    setUnlockTime(formatLocalUnlockTime(todayNumber + 1));
    void hostFonts();
    let cancelled = false;
    const show = (manifest: DailyManifest, rev: number) => {
      refresh(manifest);
      setLoad({ status: "ready", manifest, savedState: getResultStore().loadGameState(manifest.game.id), rev });
    };
    fetchManifest(puzzleNumber)
      .then((manifest) => {
        if (cancelled) return;
        show(manifest, 0);
        // A copy reused from earlier in this visit may predate a deploy: check it, and swap if it changed.
        return recheckManifest(puzzleNumber).then((fresh) => {
          if (fresh && !cancelled) show(fresh, 1);
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setLoad(err instanceof PuzzleNotFoundError ? { status: "not-ready" } : { status: "error", message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [puzzleNumber, todayNumber, refresh]);

  const closeDialog = useCallback(() => {
    setDialog("none");
    setShareLabel("Share");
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
      if (load.status !== "ready" || todayNumber !== currentPuzzleNumber()) return;
      const { manifest } = load;
      clearTimeout(reactionTimer.current);
      setReaction(null);
      try {
        getResultStore().record({
          puzzleNumber: manifest.puzzleNumber,
          gameId: manifest.game.id,
          gameTitle: manifest.title,
          ...r,
          maxTries: manifest.maxTries,
          completedAt: new Date().toISOString(),
        });
        refresh();
      } catch {
        setSaveError("Could not save your result. Check available browser storage.");
      }
    },
    [load, refresh, todayNumber],
  );

  const isToday = puzzleNumber === todayNumber;
  const share = useCallback(async () => {
    if (load.status !== "ready" || !result) return;
    const outcome = await shareResult(load.manifest.title, result, isToday ? player.profile : undefined);
    if (outcome !== "shared") setShareLabel(outcome === "copied" ? "Copied!" : "Not shared");
  }, [load, result, player, isToday]);

  const manifest = load.status === "ready" ? load.manifest : null;
  const note = manifest && result && shareNote(manifest.title, result, isToday);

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

      {player && !player.persistent && <p role="alert">Storage is unavailable. Progress will be lost on reload.</p>}
      {saveError && <p role="alert">{saveError}</p>}
      <section className="stage">
        {load.status === "loading" && (
          <div className="game-slot">
            <GameLoader label={isToday ? "Loading today's puzzle…" : `Loading puzzle #${puzzleNumber}…`} />
          </div>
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
        {load.status === "ready" && result && !player.hasBoard && (
          <p className="notice">This result was saved without a board. <Link href="/">Return home</Link></p>
        )}
        {load.status === "ready" && (!result || player.hasBoard) && (
          <GameFrame
            key={`${load.manifest.puzzleNumber}:${load.rev}`}
            ref={frame}
            src={gameUrl(load.manifest.game)}
            loadingLabel={`Loading ${load.manifest.title}…`}
            puzzleNumber={load.manifest.puzzleNumber}
            maxTries={load.manifest.maxTries}
            puzzle={load.manifest.puzzle}
            savedState={load.savedState}
            onState={(s) => {
              if (result || currentPuzzleNumber() !== todayNumber) return;
              try {
                getResultStore().saveGameState(load.manifest.game.id, s);
              } catch {
                setSaveError("Could not save your board. Check available browser storage.");
              }
            }}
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
        title={resultDialogTitle(result ?? null)}
        onClose={closeDialog}
      >
        {result && (
          <div className="result-summary">
            <MewtexSays mood={result.outcome} line={pickLine(result.outcome, result.puzzleNumber)} />
            <p className="result-score">
              #{result.puzzleNumber} · {displayScore(result)}
            </p>
            <button type="button" className="primary-button" onClick={share} disabled={!manifest}>
              {shareLabel}
            </button>
            {note && <p className="share-note">{note}</p>}
          </div>
        )}
        {isToday && result && dialog === "results" && (
          <SocialPanel placement="result" profile={player.profile} today={player.today} results={player.personal.history} />
        )}
        {result && manifest?.puzzleNumber === result.puzzleNumber && <FeedbackPanel manifest={manifest} result={result} />}
        {player && <StatsPanel stats={player.allStats} highlightTier={result ? scoreTier(result) : undefined} />}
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

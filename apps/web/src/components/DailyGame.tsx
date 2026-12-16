"use client";

import {
  buildShareText,
  computeStats,
  type DailyManifest,
  type PuzzleResult,
  puzzleNumberForLocalDate,
} from "@dg/core";
import type { CompleteResult } from "@dg/sdk";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchManifest, gameUrl } from "@/lib/cdn";
import { BASE_PATH, SITE_NAME } from "@/lib/config";
import { getResultStore } from "@/lib/storage";
import { Countdown } from "./Countdown";
import { Dialog } from "./Dialog";
import { GameFrame, type GameFrameHandle } from "./GameFrame";
import { StatsPanel } from "./StatsPanel";

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; manifest: DailyManifest; savedState: unknown };

/** Which puzzle to show: today's, or an earlier one via ?n= (archive). */
function choosePuzzle(today: number): number {
  const n = Number(new URLSearchParams(window.location.search).get("n"));
  return Number.isInteger(n) && n >= 1 && n <= today ? n : today;
}

export function DailyGame() {
  const [today, setToday] = useState<number | null>(null);
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [result, setResult] = useState<PuzzleResult | null>(null);
  const [dialog, setDialog] = useState<"none" | "help" | "results">("none");
  const [copied, setCopied] = useState(false);
  const frame = useRef<GameFrameHandle>(null);

  useEffect(() => {
    const t = puzzleNumberForLocalDate();
    const n = choosePuzzle(t);
    setToday(t);
    setPuzzleNumber(n);

    const store = getResultStore();
    const existing = store.get(n);
    setResult(existing);
    if (existing) setDialog("results");

    let cancelled = false;
    fetchManifest(n)
      .then((manifest) => {
        if (!cancelled) setLoad({ status: "ready", manifest, savedState: store.loadGameState(n) });
      })
      .catch((err: Error) => {
        if (!cancelled) setLoad({ status: "error", message: err.message });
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
        completedAt: new Date().toISOString(),
      });
      setResult(recorded);
      setDialog("results");
    },
    [load],
  );

  const share = useCallback(async () => {
    if (load.status !== "ready" || !result) return;
    const text = buildShareText({
      siteName: SITE_NAME,
      title: load.manifest.title,
      result,
      url: `${window.location.origin}${BASE_PATH}/`,
    });
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      // User cancelled the share sheet, or clipboard is blocked: nothing to do.
    }
  }, [load, result]);

  const manifest = load.status === "ready" ? load.manifest : null;
  const isArchive = today !== null && puzzleNumber !== null && puzzleNumber !== today;
  const stats = today !== null ? computeStats(getResultStoreSafe(), today) : null;

  return (
    <main className="shell" data-puzzle-number={puzzleNumber ?? undefined}>
      <header className="topbar">
        <div className="brand">
          <h1>{SITE_NAME}</h1>
          {puzzleNumber !== null && (
            <span className="puzzle-meta">
              #{puzzleNumber}
              {manifest ? ` · ${manifest.title}` : ""}
              {isArchive && " · archive"}
            </span>
          )}
        </div>
        <nav className="actions">
          {isArchive && (
            <a className="link-button" href={`${BASE_PATH}/`}>
              Today
            </a>
          )}
          <button type="button" className="icon-button" aria-label="How to play" onClick={() => setDialog("help")}>
            ?
          </button>
          <button type="button" className="icon-button" aria-label="Statistics" onClick={() => setDialog("results")}>
            ▤
          </button>
        </nav>
      </header>

      <section className="stage">
        {load.status === "loading" && <p className="notice">Loading today&apos;s puzzle…</p>}
        {load.status === "error" && <p className="notice error">{load.message}</p>}
        {load.status === "ready" && (
          <GameFrame
            ref={frame}
            src={gameUrl(load.manifest.game)}
            puzzleNumber={load.manifest.puzzleNumber}
            maxTries={load.manifest.maxTries}
            puzzle={load.manifest.puzzle}
            savedState={load.savedState}
            onState={(s) => getResultStore().saveGameState(load.manifest.puzzleNumber, s)}
            onComplete={onComplete}
            onError={(message) => setLoad({ status: "error", message })}
          />
        )}
      </section>

      <Dialog open={dialog === "help"} title={manifest ? `How to play ${manifest.title}` : "How to play"} onClose={closeDialog}>
        <p>{manifest?.rules ?? "A new puzzle every day. Everyone gets the same one."}</p>
        <p className="muted">A new puzzle unlocks every day at midnight, your local time.</p>
      </Dialog>

      <Dialog
        open={dialog === "results"}
        title={result ? (result.outcome === "won" ? "Solved!" : "Out of tries") : "Statistics"}
        onClose={closeDialog}
      >
        {result && (
          <div className="result-summary">
            <p className="result-score">
              #{result.puzzleNumber} · {result.outcome === "won" ? result.tries : "X"}/{result.maxTries}
            </p>
            <pre className="share-preview">{result.shareBody}</pre>
            <button type="button" className="primary-button" onClick={share}>
              {copied ? "Copied!" : "Share"}
            </button>
          </div>
        )}
        {stats && <StatsPanel stats={stats} maxTries={manifest?.maxTries ?? 6} highlight={result?.outcome === "won" ? result.tries : undefined} />}
        {!isArchive && (
          <p className="next-puzzle">
            Next puzzle in <Countdown />
          </p>
        )}
      </Dialog>
    </main>
  );
}

function getResultStoreSafe(): PuzzleResult[] {
  return typeof window === "undefined" ? [] : getResultStore().all();
}

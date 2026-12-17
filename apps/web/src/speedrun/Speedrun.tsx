"use client";

import {
  alignRun,
  normalizedScore,
  type PlaytestCatalog,
  type PlaytestGame,
  type PlaytestManifest,
  scoreTier,
  type SpeedrunEntry,
  type SpeedrunPlay,
  type SpeedrunRun,
  speedrunReport,
  speedrunTally,
} from "@purrhaps/core";
import type { CompleteResult } from "@purrhaps/sdk";
import { celebrationFor, celebrationLine, pickLine } from "@purrhaps/theme";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { GameFrame, GameLoader } from "@/components/GameFrame";
import { Celebration } from "@/components/Celebration";
import { MewtexSays } from "@/components/MewtexSays";
import { ResultsSheet } from "@/components/ResultsSheet";
import { meterFillMs, ScoreMeter } from "@/components/ScoreMeter";
import { TIER_META } from "@/components/StatsPanel";
import { useCelebration } from "@/lib/celebration";
import { fetchPlaytestCatalog, fetchPlaytestManifest, gameUrl, prefetchGame } from "@/lib/cdn";
import { SITE_NAME } from "@/lib/config";
import { hostFonts } from "@/lib/fonts";
import { withoutEmoji } from "@/lib/format";
import { type Draft, draftFrom, draftSaysSomething, EMPTY_DRAFT, FeedbackForm, feedbackFrom, nextLabel, SkipSheet } from "./FeedbackStep";
import { RunList, sourceLabel } from "./RunList";
import { getSpeedrunStore, newRun } from "./store";
import { copyReport, findSpeedrunServer, sendRun, type SpeedrunServer } from "./sync";
import "./speedrun.css";

type CatalogLoad = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; catalog: PlaytestCatalog };

type LevelLoad =
  | { status: "loading"; levelId: string }
  | { status: "error"; levelId: string; message: string }
  | { status: "ready"; levelId: string; manifest: PlaytestManifest; savedState: unknown };

type View = "start" | "play" | "summary";

function entryOf(run: SpeedrunRun, game: PlaytestGame): SpeedrunEntry {
  const entry = run.entries[game.game.id];
  return entry
    ? { ...entry, gameVersion: game.game.version, title: game.title }
    : { gameId: game.game.id, gameVersion: game.game.version, title: game.title, plays: [] };
}

const refs = (catalog: PlaytestCatalog) => catalog.games.map((g) => ({ id: g.game.id, version: g.game.version, title: g.title }));

const withEntry = (run: SpeedrunRun, entry: SpeedrunEntry): SpeedrunRun => ({ ...run, entries: { ...run.entries, [entry.gameId]: entry } });

/** ".speedrun/feedback.json": the server's file, short enough for a phone. */
const shortPath = (file: string) => file.split(/[\\/]/).slice(-2).join("/");

function headline(play: SpeedrunPlay): string {
  if (play.tier === "purrfect") return "Purrfect!";
  if (play.tier === "missed") return "Knocked off the table";
  return "You landed it!";
}

const playLabel = (play: SpeedrunPlay) => play.scoreLabel || `${play.outcome === "won" ? play.tries : "X"}/${play.maxTries}`;

function tallyText(run: SpeedrunRun): string {
  const t = speedrunTally(run);
  return `${t.keep} keep · ${t.fix} fix · ${t.cut} cut · ${t.skipped} skipped · ${t.notReached} to go`;
}

/**
 * The local speedrun: every game back to back on fresh playtest levels, with
 * the real intro, results review and scoring, and a quick Keep-by-default
 * feedback step after each. Kept apart from the player's real history.
 */
export function Speedrun() {
  const [catalog, setCatalog] = useState<CatalogLoad>({ status: "loading" });
  const [run, setRun] = useState<SpeedrunRun | null>(null);
  const [view, setView] = useState<View>("start");
  const [server, setServer] = useState<SpeedrunServer | null | undefined>(undefined);
  const [saved, setSaved] = useState<"server" | "device" | null>(null);
  const [level, setLevel] = useState<LevelLoad | null>(null);
  const [restarts, setRestarts] = useState(0);
  const [skipping, setSkipping] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [offOpen, setOffOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetFocus, setSheetFocus] = useState(0);
  const [dialog, setDialog] = useState<"none" | "levels" | "menu">("none");
  const [confirmReset, setConfirmReset] = useState(false);
  const [copied, setCopied] = useState("");
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    void hostFonts();
    let cancelled = false;
    void findSpeedrunServer().then((s) => {
      if (!cancelled) setServer(s);
    });
    fetchPlaytestCatalog()
      .then((c) => {
        if (cancelled) return;
        setCatalog({ status: "ready", catalog: c });
        const stored = getSpeedrunStore().loadRun();
        if (!stored) return;
        const aligned = alignRun(stored, refs(c));
        setRun(aligned);
        setView(aligned.finishedAt ? "summary" : "play");
      })
      .catch((err: Error) => {
        if (!cancelled) setCatalog({ status: "error", message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const games = catalog.status === "ready" ? catalog.catalog.games : [];
  const index = run?.current ? games.findIndex((g) => g.game.id === run.current) : -1;
  const game = index >= 0 ? games[index]! : null;
  const entry = game && run ? run.entries[game.game.id] : undefined;
  const currentLevel = game ? (game.levels.find((l) => l.id === entry?.level) ?? game.levels[0]!) : null;
  const levelNumber = game && currentLevel ? game.levels.indexOf(currentLevel) + 1 : 0;
  const play = currentLevel ? (entry?.plays.find((p) => p.levelId === currentLevel.id) ?? null) : null;
  // A level plays like a lone puzzle: no clean sweep, but the rare Purrfect can turn up.
  const finishKind = play && currentLevel ? celebrationFor(play.tier, { puzzleNumber: currentLevel.puzzleNumber, slot: 1, dayTiers: [play.tier], puzzlesPerDay: 3 }) : null;
  const gameId = game?.game.id;
  const levelId = view === "play" ? currentLevel?.id : undefined;

  // A new game: its own feedback, collapsed unless it already says something's off.
  useEffect(() => {
    if (!gameId) return;
    const feedback = run?.entries[gameId]?.feedback;
    setDraft(draftFrom(feedback));
    setOffOpen(!!feedback && feedback.verdict !== "keep");
    setSkipping(false);
    const next = games[games.findIndex((g) => g.game.id === gameId) + 1];
    if (next) prefetchGame(next.game);
    // Only when the game changes: the draft is the tester's until they move on.
  }, [gameId]);

  useEffect(() => {
    if (!levelId || !currentLevel) return;
    let cancelled = false;
    setSheetOpen(false);
    setLevel({ status: "loading", levelId });
    fetchPlaytestManifest(currentLevel)
      .then((manifest) => {
        if (!cancelled) setLevel({ status: "ready", levelId, manifest, savedState: getSpeedrunStore().loadState(levelId) });
      })
      .catch((err: Error) => {
        if (!cancelled) setLevel({ status: "error", levelId, message: err.message });
      });
    return () => {
      cancelled = true;
    };
    // currentLevel follows levelId.
  }, [levelId, restarts]);

  const commit = (next: SpeedrunRun): SpeedrunRun => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    try {
      getSpeedrunStore().saveRun(stamped);
    } catch {
      setStorageError("Could not save the run in this browser. Copy the report before you leave.");
    }
    setRun(stamped);
    return stamped;
  };

  const save = async (kind: "response" | "report", r: SpeedrunRun, id?: string) => {
    const ok = server === null ? false : await sendRun(kind, r, id);
    setSaved(ok ? "server" : "device");
  };

  const start = () => {
    if (catalog.status !== "ready") return;
    commit(newRun(refs(catalog.catalog)));
    setSaved(null);
    setView("play");
  };

  const reset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    getSpeedrunStore().reset();
    setRun(null);
    setLevel(null);
    setSaved(null);
    setCopied("");
    setConfirmReset(false);
    setDialog("none");
    setView("start");
  };

  const showSummary = (r: SpeedrunRun) => {
    setDialog("none");
    setView("summary");
    void save("report", r);
  };

  const jumpTo = (id: string) => {
    if (!run) return;
    commit({ ...run, current: id });
    setDialog("none");
    setView("play");
  };

  const celebration = useCelebration();

  const onComplete = (r: CompleteResult) => {
    if (!run || !game || !currentLevel) return;
    const e = entryOf(run, game);
    if (e.plays.some((p) => p.levelId === currentLevel.id)) return;
    const facts = { outcome: r.outcome, tries: r.tries, maxTries: game.maxTries, score: r.score, perfect: r.perfect };
    const label = r.scoreLabel ? withoutEmoji(r.scoreLabel).trim() : "";
    const finished: SpeedrunPlay = {
      levelId: currentLevel.id,
      levelName: currentLevel.name,
      source: currentLevel.source,
      outcome: r.outcome,
      tries: r.tries,
      maxTries: game.maxTries,
      ...(label ? { scoreLabel: label } : {}),
      score: normalizedScore(facts),
      tier: scoreTier(facts),
      completedAt: new Date().toISOString(),
    };
    const { skipped: _skipped, ...rest } = e;
    commit(withEntry(run, { ...rest, plays: [...e.plays, finished] }));
    setSkipping(false);
    setSheetOpen(true);
    setSheetFocus((n) => n + 1);
    celebration.start();
  };

  /** Keep (or save what's off) and go to the next game, or to the summary after the last one. */
  const moveOn = () => {
    if (!run || !game) return;
    const { feedback: _feedback, skipped: _skipped, ...e } = entryOf(run, game);
    const said = draftSaysSomething(draft);
    const answered: SpeedrunEntry = {
      ...e,
      ...(said || e.plays.length ? { feedback: feedbackFrom(draft) } : {}),
      ...(e.plays.length ? {} : { skipped: true }),
    };
    const next = games[index + 1];
    const done = !next || !!run.finishedAt;
    const updated = commit({
      ...withEntry(run, answered),
      ...(done ? { finishedAt: run.finishedAt ?? new Date().toISOString() } : { current: next.game.id }),
    });
    setSkipping(false);
    void save("response", updated, game.game.id).then(() => {
      if (done) showSummary(updated);
    });
    if (done) setView("summary");
  };

  const pickLevel = (id: string) => {
    if (!run || !game) return;
    commit(withEntry(run, { ...entryOf(run, game), level: id }));
    setSkipping(false);
    setDialog("none");
  };

  const restartLevel = () => {
    if (!run || !game || !currentLevel) return;
    getSpeedrunStore().clearState(currentLevel.id);
    // No frame until the level reloads: the old board must not be handed out (and saved) again.
    setLevel({ status: "loading", levelId: currentLevel.id });
    const e = entryOf(run, game);
    commit(withEntry(run, { ...e, plays: e.plays.filter((p) => p.levelId !== currentLevel.id) }));
    setRestarts((n) => n + 1);
    setDialog("none");
  };

  const copy = async () => {
    if (!run) return;
    setCopied((await copyReport(run)) ? "Copied!" : "Copy failed: select the report below");
  };

  const status =
    saved === "server" && server
      ? `Saved to ${shortPath(server.file)}`
      : saved === "device"
        ? "Saved on this device. Copy the report at the end."
        : server
          ? `Feedback saves to ${shortPath(server.file)}`
          : server === null
            ? "Feedback stays on this device."
            : "";

  if (catalog.status !== "ready") {
    return (
      <main className="shell">
        <section className="stage">
          {catalog.status === "loading" ? (
            <div className="game-slot">
              <GameLoader label="Loading the speedrun…" />
            </div>
          ) : (
            <div className="notice notice-stack">
              <MewtexSays mood="error" line="No levels to race through yet." />
              <p className="error">{catalog.message}</p>
              <p>
                Run <code>pnpm speedrun</code> to build and serve them.
              </p>
            </div>
          )}
        </section>
      </main>
    );
  }

  const all = catalog.catalog;
  const fresh = all.games.filter((g) => g.levels[0]?.source === "fresh").length;

  if (view === "start" || !run) {
    return (
      <main className="page speedrun-page" data-speedrun-view="start">
        <header className="site-header">
          <Link href="/" className="wordmark home-link">
            {SITE_NAME}
          </Link>
        </header>
        <section className="speedrun-hero">
          <MewtexSays size="lg" mood="smug" line="Every game, back to back. Everything's a keep unless you tell me what's off." />
          <h1 className="speedrun-title">Speedrun</h1>
          <p className="speedrun-sub">
            {all.games.length} games · {fresh} with fresh levels · {all.games.length - fresh} on a daily you may have seen
          </p>
          <button type="button" className="primary-button" onClick={start}>
            Start speedrun
          </button>
          <p className="speedrun-status" role="status">
            {server ? `Feedback saves to ${server.file} on this computer.` : server === null ? "No speedrun server here: feedback stays on this device. Copy the report at the end." : ""}
          </p>
        </section>
        <RunList catalog={all} run={null} />
      </main>
    );
  }

  if (view === "summary") {
    return (
      <main className="page speedrun-page" data-speedrun-view="summary">
        <header className="site-header">
          <Link href="/" className="wordmark home-link">
            {SITE_NAME}
          </Link>
        </header>
        <section className="speedrun-hero">
          <MewtexSays mood={speedrunTally(run).cut ? "lost" : "smug"} line="That's the lot. Tap a game to play it again or change what you said." />
          <h1 className="speedrun-title">{run.finishedAt ? "Speedrun done" : "Speedrun so far"}</h1>
          <p className="speedrun-sub" data-testid="speedrun-tally">
            {tallyText(run)}
          </p>
          <div className="button-row">
            <button type="button" className="primary-button" onClick={copy}>
              {copied || "Copy report"}
            </button>
            {!run.finishedAt && (
              <button type="button" className="ghost-button" onClick={() => setView("play")}>
                Back to the run
              </button>
            )}
            <button type="button" className="ghost-button" onClick={reset}>
              {confirmReset ? "Tap again to reset" : "Reset run"}
            </button>
          </div>
          <p className="speedrun-status" role="status">
            {saved === "server" && server ? `Report saved to ${server.markdown}` : "Saved on this device: copy the report to share it."}
          </p>
        </section>
        <RunList catalog={all} run={run} onPick={jumpTo} />
        <details className="speedrun-report">
          <summary>Report</summary>
          <textarea readOnly aria-label="Report" value={speedrunReport(run)} rows={12} onFocus={(e) => e.currentTarget.select()} />
        </details>
      </main>
    );
  }

  if (!game || !currentLevel) return null;
  const sheet = play !== null || skipping;
  const last = index === games.length - 1 || !!run.finishedAt;

  return (
    <main className="shell speedrun-shell" data-speedrun-view="play" data-speedrun-game={game.game.id} data-speedrun-level={currentLevel.id}>
      <header className="topbar speedrun-topbar">
        <div className="speedrun-where">
          <span className="speedrun-progress" aria-label={`Game ${index + 1} of ${games.length}`}>
            {index + 1} / {games.length}
          </span>
          <span className="speedrun-names">
            <span className="speedrun-game-title">{game.title}</span>
            <span className="speedrun-level-name">
              {currentLevel.name} · {sourceLabel(currentLevel.source)}
            </span>
          </span>
        </div>
        <nav className="actions">
          <button
            type="button"
            className="icon-button"
            aria-label={`Level ${levelNumber} of ${game.levels.length}. Switch level`}
            onClick={() => setDialog("levels")}
          >
            Lv {levelNumber}/{game.levels.length}
          </button>
          {!sheet && (
            <button type="button" className="icon-button" onClick={() => setSkipping(true)}>
              Skip
            </button>
          )}
          <button type="button" className="icon-button" aria-label="Run menu" onClick={() => setDialog("menu")}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <rect x="1" y="2" width="14" height="2.4" rx="1.2" />
              <rect x="1" y="6.8" width="14" height="2.4" rx="1.2" />
              <rect x="1" y="11.6" width="14" height="2.4" rx="1.2" />
            </svg>
          </button>
        </nav>
      </header>

      {storageError && <p role="alert">{storageError}</p>}
      <div className={play ? "play-area has-results" : "play-area"}>
        <section className="stage">
          {(!level || level.levelId !== currentLevel.id || level.status === "loading") && (
            <div className="game-slot">
              <GameLoader label={`Loading ${game.title}…`} />
            </div>
          )}
          {level?.levelId === currentLevel.id && level.status === "error" && <p className="notice error">{level.message}</p>}
          {level?.levelId === currentLevel.id && level.status === "ready" && (
            <GameFrame
              key={`${currentLevel.id}:${restarts}`}
              src={gameUrl(level.manifest.puzzle.game)}
              loadingLabel={`Loading ${game.title}…`}
              puzzleNumber={level.manifest.level.puzzleNumber}
              maxTries={level.manifest.puzzle.maxTries}
              puzzle={level.manifest.puzzle.puzzle}
              savedState={level.savedState}
              focusOnReady={!play}
              onState={(s) => {
                try {
                  getSpeedrunStore().saveState(currentLevel.id, s);
                } catch {
                  setStorageError("Could not save the board in this browser.");
                }
              }}
              onComplete={onComplete}
              onError={(message) => setLevel({ status: "error", levelId: currentLevel.id, message })}
            />
          )}
        </section>
        {play && (
          <ResultsSheet
            tier={play.tier}
            tierLabel={`${TIER_META[play.tier].label} ${play.score}`}
            score={playLabel(play)}
            expanded={sheetOpen}
            onExpandedChange={setSheetOpen}
            focusRequest={sheetFocus}
            action={
              <button type="button" className="primary-button results-action" onClick={moveOn}>
                <span className="results-action-label">{nextLabel(draft, true, last)}</span>
              </button>
            }
          >
            <h2 className="results-headline" data-play={celebration.playing || undefined}>
              {headline(play)}
            </h2>
            <div
              className="result-summary"
              data-play={celebration.playing || undefined}
              style={{ "--stamp-at": `${meterFillMs(play.score)}ms` } as React.CSSProperties}
            >
              <MewtexSays
                mood={play.outcome}
                line={finishKind === "purrfect" || finishKind === "rare" ? celebrationLine(finishKind, currentLevel.puzzleNumber) : pickLine(play.outcome, currentLevel.puzzleNumber)}
                react={celebration.playing && finishKind ? finishKind : undefined}
              />
              <ScoreMeter score={play.score} tier={play.tier} play={celebration.playing} />
              <span className="tier-pill" data-tier={play.tier}>
                {TIER_META[play.tier].label} · {play.score}/100
              </span>
              <p className="speedrun-level-line">
                {game.title} · Level {levelNumber}: {currentLevel.name} · {sourceLabel(currentLevel.source)}
              </p>
            </div>
            <FeedbackForm title={game.title} draft={draft} onDraft={setDraft} open={offOpen} onToggle={() => setOffOpen((o) => !o)} />
            <p className="speedrun-status" role="status">
              {status}
            </p>
          </ResultsSheet>
        )}
        {play && finishKind && <Celebration kind={finishKind} run={celebration.run} delayMs={meterFillMs(play.score)} />}
        {skipping && !play && (
          <SkipSheet
            title={game.title}
            draft={draft}
            onDraft={setDraft}
            open={offOpen}
            onToggle={() => setOffOpen((o) => !o)}
            last={last}
            onNext={moveOn}
            onCancel={() => setSkipping(false)}
            status={status}
          />
        )}
      </div>

      <Dialog open={dialog === "levels"} title={`${game.title} levels`} onClose={() => setDialog("none")}>
        <p className="muted">Play it again on another level. Each level keeps its own board and score.</p>
        <ul className="speedrun-levels">
          {game.levels.map((l, i) => {
            const p = entry?.plays.find((x) => x.levelId === l.id);
            return (
              <li key={l.id}>
                <button
                  type="button"
                  className="speedrun-level"
                  aria-current={l.id === currentLevel.id ? "true" : undefined}
                  onClick={() => pickLevel(l.id)}
                >
                  <span className="speedrun-level-title">
                    Level {i + 1}: {l.name}
                  </span>
                  <span className="speedrun-level-meta">
                    <span>{sourceLabel(l.source)}</span>
                    {p ? (
                      <>
                        {" · "}
                        <span className="tier-pill" data-tier={p.tier}>
                          {TIER_META[p.tier].label} {p.score}
                        </span>
                        {" · "}
                        <span>{playLabel(p)}</span>
                      </>
                    ) : l.id === currentLevel.id ? (
                      " · Playing"
                    ) : (
                      ""
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="dialog-footer-link">
          <button type="button" className="text-button" onClick={restartLevel}>
            Restart this level from scratch
          </button>
        </p>
      </Dialog>

      <Dialog open={dialog === "menu"} title="Speedrun" onClose={() => { setDialog("none"); setConfirmReset(false); }}>
        <p className="muted">{tallyText(run)}</p>
        <RunList catalog={all} run={run} current={game.game.id} onPick={jumpTo} />
        <div className="button-row speedrun-menu-actions">
          <button type="button" className="ghost-button" onClick={() => showSummary(run)}>
            Summary
          </button>
          <button type="button" className="ghost-button" onClick={reset}>
            {confirmReset ? "Tap again to reset" : "Reset run"}
          </button>
        </div>
        <p className="dialog-footer-link">
          <Link href="/" className="text-button">
            Leave the speedrun
          </Link>
        </p>
      </Dialog>
    </main>
  );
}

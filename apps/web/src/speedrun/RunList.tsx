"use client";

import {
  entryStatus,
  feedbackSummary,
  type LevelSource,
  type PlaytestCatalog,
  type SpeedrunPlay,
  type SpeedrunRun,
  type SpeedrunStatus,
  TIER_LABELS,
} from "@purrhaps/core";

const STATUS_LABELS: Record<SpeedrunStatus, string> = {
  keep: "Keep",
  fix: "Fix",
  cut: "Cut",
  skipped: "Skipped",
  played: "Played",
  "not-reached": "Not yet",
};

export function sourceLabel(source: LevelSource): string {
  return source === "fresh" ? "Fresh" : "Daily (seen)";
}

function playScoreLabel(play: SpeedrunPlay): string {
  return play.scoreLabel || `${play.outcome === "won" ? play.tries : "X"}/${play.maxTries}`;
}

interface Props {
  catalog: PlaytestCatalog;
  /** Null before the run starts: every game is "Not yet". */
  run: SpeedrunRun | null;
  current?: string;
  /** Jump to a game. Without it the list is read-only. */
  onPick?(gameId: string): void;
}

/** Every game of the run with what happened to it so far. */
export function RunList({ catalog, run, current, onPick }: Props) {
  return (
    <ol className="speedrun-list">
      {catalog.games.map((g, i) => {
        const entry = run?.entries[g.game.id];
        const status = entryStatus(entry);
        const plays = entry?.plays ?? [];
        const first = g.levels[0]!;
        const levels = first.source === "fresh" ? `${g.levels.length} fresh levels` : sourceLabel(first.source);
        const said = entry?.feedback && entry.feedback.verdict !== "keep" ? feedbackSummary(entry.feedback) : "";
        const body = (
          <>
            <span className="speedrun-row-num">{i + 1}</span>
            <span className="speedrun-row-info">
              <span className="speedrun-row-title">{g.title}</span>
              {plays.length > 0 ? (
                <span className="speedrun-row-plays">
                  {plays.map((p) => (
                    <span key={p.levelId} className="speedrun-play-item">
                      <span className="tier-pill" data-tier={p.tier}>
                        {TIER_LABELS[p.tier]} {p.score}
                      </span>{" "}
                      <span className="speedrun-row-detail">{playScoreLabel(p)}</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="speedrun-row-detail">{levels}</span>
              )}
              {said && <span className="speedrun-row-detail">{said}</span>}
              {entry?.feedback?.note && <span className="speedrun-row-note">{entry.feedback.note}</span>}
            </span>
            <span className={`speedrun-pill speedrun-pill-${status}`}>{STATUS_LABELS[status]}</span>
          </>
        );
        return (
          <li key={g.game.id} className="speedrun-row" data-game={g.game.id} data-status={status}>
            {onPick ? (
              <button
                type="button"
                className="speedrun-row-body"
                aria-current={current === g.game.id ? "step" : undefined}
                onClick={() => onPick(g.game.id)}
              >
                {body}
              </button>
            ) : (
              <div className="speedrun-row-body">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

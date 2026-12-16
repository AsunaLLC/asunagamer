"use client";

import {
  entryStatus,
  feedbackSummary,
  type LevelSource,
  type PlaytestCatalog,
  playSummary,
  type SpeedrunRun,
  type SpeedrunStatus,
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
        const detail = plays.length ? plays.map(playSummary).join(" · ") : levels;
        const said = entry?.feedback && entry.feedback.verdict !== "keep" ? feedbackSummary(entry.feedback) : "";
        const body = (
          <>
            <span className="speedrun-row-num">{i + 1}</span>
            <span className="speedrun-row-info">
              <span className="speedrun-row-title">{g.title}</span>
              <span className="speedrun-row-detail">{detail}</span>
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

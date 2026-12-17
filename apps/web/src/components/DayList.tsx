import { formatResultScore, scoreTier } from "@purrhaps/core";
import { playHref, type SlotProgress } from "@/lib/progress";

function statusLabel(p: SlotProgress): string {
  if (p.result) return `${p.result.outcome === "won" ? "Won" : "Knocked off"} · ${formatResultScore(p.result)}`;
  if (p.locked) return "Locked";
  return p.status === "in-progress" ? "In progress" : "Up next";
}

function tone(p: SlotProgress): string {
  if (p.result) return p.result.outcome;
  return p.locked ? "locked" : p.status;
}

/**
 * The day's puzzles in play order with the player's progress. Finished and
 * unlocked puzzles link to their board; later ones stay locked until the one
 * before is done.
 */
export function DayList({
  progress,
  puzzleNumber,
  current,
  showTaglines = true,
  inResults = false,
}: {
  progress: readonly SlotProgress[];
  /** Omit for today, so links survive midnight. */
  puzzleNumber?: number;
  /** Highlight the slot being played. */
  current?: number;
  showTaglines?: boolean;
  /**
   * In the results sheet, whose bar already shows this puzzle's result and the
   * Next button: the current row drops its result and the next one "Up next".
   */
  inResults?: boolean;
}) {
  return (
    <ol className="day-list" aria-label="Today's puzzles">
      {progress.map((p) => {
        const { slot, title, tagline } = p.summary;
        const tier = p.result ? scoreTier(p.result) : undefined;
        const quiet = inResults && (slot === current || (!p.result && !p.locked && p.status !== "in-progress"));
        const label = quiet ? (slot === current ? "this puzzle" : "unlocked") : statusLabel(p);
        const body = (
          <>
            <span className="day-slot" aria-hidden="true">
              {slot}
            </span>
            <span className="day-info">
              <span className="day-title">{title}</span>
              {showTaglines && tagline && !p.result && <span className="day-tagline">{tagline}</span>}
              {!quiet && (
                <span className={`status-pill status-pill-${tone(p)}`} data-tier={tier}>
                  {statusLabel(p)}
                </span>
              )}
            </span>
          </>
        );
        const className = `day-row day-row-${tone(p)}${slot === current ? " is-current" : ""}`;
        return (
          <li key={slot} data-slot={slot} data-game-id={p.summary.game.id} data-status={tone(p)} data-tier={tier}>
            {p.locked ? (
              <span className={className} data-tier={tier} aria-disabled="true" aria-label={`Puzzle ${slot}: ${title}, locked`}>
                {body}
              </span>
            ) : (
              <a
                className={className}
                data-tier={tier}
                href={playHref(slot, puzzleNumber)}
                aria-current={slot === current ? "step" : undefined}
                aria-label={`Puzzle ${slot}: ${title}, ${label}`}
              >
                {body}
              </a>
            )}
          </li>
        );
      })}
    </ol>
  );
}

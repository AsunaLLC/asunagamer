import { scoreTier } from "@purrhaps/core";
import { tierLine } from "@/lib/format";
import { playHref, type SlotProgress } from "@/lib/progress";

/** A finished puzzle leads with its tier, so the pill's colour always has its name beside it. */
function statusLabel(p: SlotProgress): string {
  if (p.result) return tierLine(p.result);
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
  feature,
}: {
  progress: readonly SlotProgress[];
  /** Omit for today, so links survive midnight. */
  puzzleNumber?: number;
  /** Highlight the slot being played. */
  current?: number;
  showTaglines?: boolean;
  /**
   * The puzzle to play next, as the day's big card: title, tagline and a
   * full-width button with this label ("Play", "Continue"). Other rows stay
   * compact, without taglines.
   */
  feature?: { slot: number; label: string };
}) {
  return (
    <ol className="day-list" aria-label="Today's puzzles">
      {progress.map((p) => {
        const { slot, title, tagline } = p.summary;
        const tier = p.result ? scoreTier(p.result) : undefined;
        if (feature?.slot === slot) {
          return (
            <li key={slot} data-slot={slot} data-game-id={p.summary.game.id} data-status={tone(p)} data-featured="">
              <div className={`day-row day-row-${tone(p)} day-row-featured is-current`} aria-current="step">
                <span className="day-feature-copy">
                  <span className="day-feature-head">
                    <span className="day-slot" aria-hidden="true">
                      {slot}
                    </span>
                    <span className="day-title">{title}</span>
                  </span>
                  {tagline && <span className="day-tagline">{tagline}</span>}
                </span>
                <a className="primary-button day-play" href={playHref(slot, puzzleNumber)} aria-describedby={`day-feature-${slot}`}>
                  {feature.label}
                </a>
                <span id={`day-feature-${slot}`} className="visually-hidden">
                  Puzzle {slot}: {title}
                </span>
              </div>
            </li>
          );
        }
        const body = (
          <>
            <span className="day-slot" aria-hidden="true">
              {slot}
            </span>
            <span className="day-info">
              {/* The name is the visible text: voice control users say what they see. */}
              <span className="visually-hidden">Puzzle {slot}: </span>
              <span className="day-title">{title}</span>
              {showTaglines && !feature && tagline && !p.result && <span className="day-tagline">{tagline}</span>}
              <span className={`status-pill status-pill-${tone(p)}`} data-tier={tier}>
                {statusLabel(p)}
              </span>
            </span>
          </>
        );
        const className = `day-row day-row-${tone(p)}${slot === current ? " is-current" : ""}`;
        return (
          <li key={slot} data-slot={slot} data-game-id={p.summary.game.id} data-status={tone(p)} data-tier={tier}>
            {p.locked ? (
              <span className={className} data-tier={tier} aria-disabled="true">
                {body}
              </span>
            ) : (
              <a
                className={className}
                data-tier={tier}
                href={playHref(slot, puzzleNumber)}
                aria-current={slot === current ? "step" : undefined}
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

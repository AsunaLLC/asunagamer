import { normalizedScore, type PuzzleResult, type ScoreTier } from "@purrhaps/core";
import type { CSSProperties } from "react";

/** How long the bar takes to fill for a score: longer for better scores, for the suspense (ms). */
export function meterFillMs(score: number): number {
  return 700 + Math.max(0, Math.min(100, Math.round(score))) * 9;
}

/** Style for the result summary: the tier pill and Mewtex react when the bar is full. */
export function stampAt(result: PuzzleResult): CSSProperties {
  return { "--stamp-at": `${meterFillMs(normalizedScore(result))}ms` } as CSSProperties;
}

/**
 * The finished puzzle's score as a bar with the Good and Great lines marked.
 * On a fresh finish (`play`) it fills, slowing near the end, and each tier
 * line it passes pops; on reopen it is simply full.
 */
export function ScoreMeter({ score, tier, play }: { score: number; tier: ScoreTier; play: boolean }) {
  const pct = Math.max(0, Math.min(100, Math.round(score)));
  return (
    <div
      className="score-meter"
      data-tier={tier}
      data-play={play || undefined}
      style={{ "--score": `${Math.max(pct, 4)}%`, "--fill-ms": `${meterFillMs(pct)}ms` } as CSSProperties}
      role="img"
      aria-label={`Score ${pct} out of 100`}
    >
      <span className="score-meter-fill" />
      {[60, 80].map((line) => (
        <span
          key={line}
          className="score-meter-tick"
          data-hit={pct >= line || undefined}
          style={{ left: `${line}%`, "--at": `${Math.round(meterFillMs(pct) * fillTime(line / Math.max(pct, 1)))}ms` } as CSSProperties}
        />
      ))}
    </div>
  );
}

/** When an ease-out fill (cubic-bezier .2,.8,.3,1 approximated as 1-(1-t)^3) reaches fraction `f`. */
function fillTime(f: number): number {
  if (f >= 1) return 1;
  return 1 - Math.cbrt(1 - f);
}

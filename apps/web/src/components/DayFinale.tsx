"use client";

import { type DayMeter, dayVerdict, type DayVerdict, PUZZLES_PER_DAY, type PuzzleResult, scoreTier } from "@purrhaps/core";
import { type Celebration as Kind, type Mood, pickLine } from "@purrhaps/theme";
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { playHostSound } from "@/lib/audio";
import { displayScore } from "@/lib/format";
import { Celebration } from "./Celebration";
import { Countdown } from "./Countdown";
import { Mascot } from "./Mascot";
import { PurrMeter } from "./PurrMeter";
import { ShareStatus } from "./ShareStatus";
import { SpinBanner } from "./SpinBanner";
import { TIER_META } from "./StatsPanel";

/** When each beat of a fresh finale lands (ms): cards, then the meter, then the verdict. Keep in step with globals.css. */
export const FINALE_METER_MS = 900;
export const FINALE_STAMP_MS = 2100;
const FINALE_STREAK_MS = 2900;

const VERDICT: Record<DayVerdict, { stamp: string; mood: Mood; lines: "meterPurrfect" | "meterBeat" | "meterShort"; kind: Kind }> = {
  purrfect: { stamp: "Purrfect day", mood: "lost", lines: "meterPurrfect", kind: "sweep" },
  beat: { stamp: "You beat Mewtex", mood: "won", lines: "meterBeat", kind: "great" },
  // Mewtex's win: a smug wiggle and a small burst of its own.
  short: { stamp: "Mewtex wins", mood: "smug", lines: "meterShort", kind: "cleared" },
};

interface Props {
  open: boolean;
  /** A day just finished: play the sequence. Reopened later, it shows the end state. */
  fresh: boolean;
  onClose(): void;
  /** Back from the random game's dialog, which takes this one's place. */
  onReturn(): void;
  puzzleNumber: number;
  /** The day's finished puzzles, in slot order. */
  entries: readonly { title: string; result: PuzzleResult }[];
  meter: DayMeter;
  /** Today's streaks, or null for a past day (they don't move). */
  streaks: { days: number; mewtex: number } | null;
  onShare(): void;
  shareLabel: string;
}

/**
 * Mewtex's Verdict: the end of the day, over the whole screen. The day's three
 * results, the Purr Meter filling from zero, and a stamp saying who won, with
 * Mewtex reacting. A tap skips to the end; reduced motion shows the end state.
 * A native modal <dialog> (focus trap and Esc for free), so nothing on the
 * page underneath moves.
 */
export function DayFinale({ open, fresh, onClose, onReturn, puzzleNumber, entries, meter, streaks, onShare, shareLabel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const verdict = dayVerdict(meter);
  const look = VERDICT[verdict];
  const line = pickLine(look.lines, puzzleNumber);
  /** Bumped once per fresh open, for the particle layer and the meter fill. */
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    for (const other of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) {
      if (other !== dialog) other.close();
    }
    dialog.showModal();
    // Focus the finale itself (its name is the verdict), not the close button: no ring on open.
    dialog.focus();
    dialog.scrollTop = 0;
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open || !fresh) return;
    setRun((n) => n + 1);
    setPlaying(true);
    const done = setTimeout(() => setPlaying(false), FINALE_STREAK_MS + 600);
    return () => clearTimeout(done);
  }, [open, fresh]);

  // The streak chime once the verdict has landed.
  useEffect(() => {
    if (!run || !streaks || streaks.days < 1) return;
    const timer = setTimeout(() => playHostSound("streak"), FINALE_STREAK_MS);
    return () => clearTimeout(timer);
    // Once per fresh open.
  }, [run]);

  const fill = useMemo(
    () => (playing ? { slot: PUZZLES_PER_DAY, before: 0, crossed: meter.beat } : null),
    // A new fill per fresh open, not per render.
    [playing, meter.beat, run],
  );

  return (
    <dialog
      ref={ref}
      className="day-finale"
      data-verdict={verdict}
      data-play={playing || undefined}
      aria-labelledby="day-finale-title"
      tabIndex={-1}
      onClose={(e) => {
        if (open && e.target === ref.current && !e.currentTarget.open) onClose();
      }}
      onPointerDown={() => setPlaying(false)}
    >
      <div className="day-finale-body">
        <div className="day-finale-head">
          <span className="day-finale-kicker">
            #{puzzleNumber} · All {PUZZLES_PER_DAY} done
          </span>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="day-finale-hero">
          <Mascot mood={look.mood} className="day-finale-mewtex" />
          <h2 id="day-finale-title" className="day-finale-stamp" data-testid="day-verdict">
            {look.stamp}
          </h2>
          <p className="day-finale-line">“{line}”</p>
        </div>

        <ol className="day-finale-games" aria-label="Today's puzzles">
          {entries.map(({ title, result }, i) => {
            const tier = scoreTier(result);
            return (
              <li key={i} className="day-finale-game" style={{ "--i": i } as CSSProperties}>
                <span className="day-finale-game-slot">Puzzle {i + 1}</span>
                <span className="day-finale-game-title">{title}</span>
                <span className="tier-pill" data-tier={tier}>
                  {TIER_META[tier].label}
                </span>
                <span className="day-finale-game-score">{displayScore(result)}</span>
              </li>
            );
          })}
        </ol>

        <PurrMeter meter={meter} fill={fill} delayMs={FINALE_METER_MS} />

        {streaks && (
          <p className="day-finale-streaks" data-testid="day-finale-streaks">
            <strong>{streaks.days}-day streak</strong>
            {verdict !== "short" && streaks.mewtex >= 2 && (
              <>
                {" · "}beat Mewtex <strong>{streaks.mewtex} days running</strong>
              </>
            )}
          </p>
        )}

        <div className="day-finale-actions">
          <button type="button" className="primary-button" onClick={onShare}>
            {shareLabel || "Share day"}
          </button>
          <ShareStatus label={shareLabel} />
          <SpinBanner variant="finale" onReturn={onReturn} />
          <div className="day-finale-foot">
            <button type="button" className="text-button" onClick={onClose}>
              See puzzle {entries.length}
            </button>
            <span className="next-puzzle">
              <Countdown />
            </span>
          </div>
        </div>
      </div>
      <Celebration kind={look.kind} run={run} delayMs={FINALE_STAMP_MS} />
    </dialog>
  );
}

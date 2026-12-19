"use client";

import { type DayMeter } from "@purrhaps/core";
import { CHARACTER } from "@purrhaps/theme";
import { type CSSProperties, useEffect, useState } from "react";
import { playHostSound } from "@/lib/audio";
import { BASE_PATH } from "@/lib/config";
import { Mascot, PawIcon } from "./Mascot";

/** How long a fresh finish takes to fill the meter (ms); keep in step with `meter-grow` in globals.css. */
const FILL_MS = 900;

/** A fresh finish to animate: the slot that just finished and the total before it. */
export interface MeterFill {
  slot: number;
  before: number;
  crossed: boolean;
}

function statusOf(meter: DayMeter): string {
  if (meter.purrfect) return "A Purrfect day";
  if (meter.beat) return `You beat ${CHARACTER.name}`;
  const gap = meter.target - meter.total;
  if (meter.done) return `${gap} short of ${CHARACTER.name}`;
  return meter.segments.length ? `${gap} to beat ${CHARACTER.name}` : `Reach ${meter.target} to beat ${CHARACTER.name}`;
}

/**
 * A number counting up without moving anything: one place per digit of the
 * final value, kept as the same element for the whole count, with unused
 * leading places held by hidden zeros (Nunito's digits share one width). Each
 * digit changes in place, so no text moves, neither the number nor the "/300"
 * after it (layout shift counts text whose start moves).
 */
function Odometer({ value, digits }: { value: number; digits: number }) {
  const places = String(value).padStart(digits, " ").split("");
  return (
    <strong>
      {places.map((d, i) =>
        d === " " ? (
          <span key={i} className="purr-meter-pad" aria-hidden="true">
            0
          </span>
        ) : (
          <span key={i}>{d}</span>
        ),
      )}
    </strong>
  );
}

/**
 * The day's Purr Meter: one fill for the day's points in the colour of the
 * day's tier so far (never a stripe per puzzle, which read as the puzzles'
 * own colours), a tick halfway and Mewtex's line to beat. With `fill` it grows
 * from the total before the newest puzzle, ticks the total up and, if that
 * puzzle crossed the line, Mewtex leaps away. Reduced motion shows the end
 * state straight away.
 */
export function PurrMeter({ meter, fill, delayMs = 0, compact = false }: { meter: DayMeter; fill?: MeterFill | null; delayMs?: number; compact?: boolean }) {
  const [shown, setShown] = useState(fill ? fill.before : meter.total);
  const [landed, setLanded] = useState(!fill);

  useEffect(() => {
    if (!fill) {
      setShown(meter.total);
      setLanded(true);
      return;
    }
    const meterSound = fill.crossed ? setTimeout(() => playHostSound("meter"), delayMs + FILL_MS) : undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(meter.total);
      setLanded(true);
      return () => clearTimeout(meterSound);
    }
    setShown(fill.before);
    setLanded(false);
    let frame = 0;
    const from = fill.before;
    const to = meter.total;
    const start = setTimeout(() => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / FILL_MS);
        const eased = 1 - Math.pow(1 - k, 3);
        setShown(Math.round(from + (to - from) * eased));
        if (k < 1) frame = requestAnimationFrame(tick);
        else setLanded(true);
      };
      frame = requestAnimationFrame(tick);
    }, delayMs);
    return () => {
      clearTimeout(meterSound);
      clearTimeout(start);
      cancelAnimationFrame(frame);
    };
  }, [fill, meter.total, delayMs]);

  const pct = (n: number) => `${(n / meter.max) * 100}%`;
  const style = { "--meter-delay": `${delayMs}ms` } as CSSProperties;
  // The fill grows by scaling from where it stood, so nothing is laid out again.
  const grow = fill && meter.total > 0 ? ({ "--meter-from": Math.min(1, fill.before / meter.total) } as CSSProperties) : undefined;

  return (
    <div
      className={`purr-meter${compact ? " purr-meter-compact" : ""}`}
      style={style}
      data-testid="purr-meter"
      data-beat={(meter.beat && landed) || undefined}
      data-purrfect={meter.purrfect || undefined}
      data-crossed={(fill?.crossed && landed) || undefined}
      data-overflow={(fill && meter.purrfect && landed) || undefined}
    >
      <div className="purr-meter-head">
        <span className="purr-meter-title">Purr meter</span>
      </div>
      <div
        className="purr-meter-track"
        role="meter"
        aria-label={`Purr meter: ${meter.total} of ${meter.max}, ${statusOf(meter)}`}
        aria-valuemin={0}
        aria-valuemax={meter.max}
        aria-valuenow={meter.total}
      >
        <span className="purr-meter-fill">
          {meter.total > 0 && meter.tier && (
            <span
              className="purr-meter-bar"
              data-tier={meter.tier}
              data-growing={grow ? true : undefined}
              style={{ width: pct(meter.total), ...grow }}
            />
          )}
        </span>
        <span className="purr-meter-mark purr-meter-half" style={{ left: pct(meter.halfway) }} aria-hidden="true" />
        <span className="purr-meter-mark purr-meter-line" style={{ left: pct(meter.target) }} aria-hidden="true">
          <Mascot mood={meter.beat && landed ? "won" : "smug"} className="purr-meter-face" />
          {fill?.crossed && (
            <span className="purr-meter-leap" style={{ "--leap-art": `url("${BASE_PATH}/mewtex-leap.webp")` } as CSSProperties} />
          )}
          {fill?.crossed && (
            <span className="purr-meter-paws">
              {Array.from({ length: 8 }, (_, i) => (
                <span key={i} className="purr-meter-paw" style={{ "--a": `${i * 45 + 20}deg` } as CSSProperties}>
                  <PawIcon />
                </span>
              ))}
            </span>
          )}
        </span>
        {fill && meter.purrfect && <span className="purr-meter-yarn" aria-hidden="true" />}
      </div>
      <p className="purr-meter-status">
        {/* Named, and "of 300": a game's own line can read "200/300 points" right above it. */}
        <span className="purr-meter-total" data-testid="purr-meter-total">
          Day total <Odometer value={shown} digits={String(meter.total).length} /> of {meter.max}
        </span>
        <span data-testid="purr-meter-status">{statusOf(meter)}</span>
      </p>
    </div>
  );
}

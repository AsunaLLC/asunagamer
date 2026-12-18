"use client";

import {
  DAY_TARGET,
  meterTrend,
  personalBests,
  PUZZLE_POINTS,
  PUZZLES_PER_DAY,
  type PuzzleResult,
  TIER_LABELS,
  type ScoreTier,
} from "@purrhaps/core";
import { type RefObject, useEffect, useRef, useState } from "react";
import { formatPuzzleDate } from "@/lib/format";

function motionAllowed(): boolean {
  return typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window;
}

/** True once the element has been on screen (straight away under reduced motion). */
export function useSeen(ref: RefObject<Element | null>, enabled = true): boolean {
  const [seen, setSeen] = useState(() => !motionAllowed());
  useEffect(() => {
    const el = ref.current;
    if (seen || !enabled || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen, enabled]);
  return seen;
}

/**
 * A number that counts up from 0 once `run` turns true. The final value is
 * drawn invisibly underneath (`data-final`), so the width never changes.
 */
export function CountUp({ value, run, testId }: { value: number; run: boolean; testId?: string }) {
  const [shown, setShown] = useState(() => (motionAllowed() ? 0 : value));
  const done = useRef(!motionAllowed());
  useEffect(() => {
    if (done.current) {
      setShown(value);
      return;
    }
    if (!run) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      setShown(Math.round(value * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(step);
      else done.current = true;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [run, value]);
  return (
    <span className="count-up" data-final={value} data-testid={testId}>
      <span>{shown}</span>
    </span>
  );
}

const W = 320;
const H = 104;
const TOP = 8;
const BOTTOM = 16;
const MIN_SLOTS = 7;
const y = (v: number) => TOP + (1 - v / (PUZZLES_PER_DAY * PUZZLE_POINTS)) * (H - TOP - BOTTOM);

/** The Purr Meter for each of the last 30 days, against Mewtex's line. */
export function MeterTrend({ results, today, ready, seen }: { results: readonly PuzzleResult[]; today: number; ready: boolean; seen: boolean }) {
  const points = meterTrend(results, today);
  const slots = Math.max(MIN_SLOTS, points.length);
  const x = (i: number) => 8 + ((slots - points.length + i) / (slots - 1)) * (W - 16);
  const segments: { i: number; total: number }[][] = [];
  let run: { i: number; total: number }[] = [];
  points.forEach((p, i) => {
    if (p.total === null) {
      if (run.length) segments.push(run);
      run = [];
    } else run.push({ i, total: p.total });
  });
  if (run.length) segments.push(run);
  const full = points.filter((p) => p.done);
  const beat = full.filter((p) => (p.total ?? 0) >= DAY_TARGET).length;
  const average = full.length ? Math.round(full.reduce((sum, p) => sum + (p.total ?? 0), 0) / full.length) : null;
  const summary = full.length ? `${beat} of ${full.length} full days beat Mewtex` : "Finish all three in a day to beat Mewtex";
  const draw = !motionAllowed() ? "done" : seen && ready ? "go" : "waiting";
  return (
    <div className="stats-block trend" data-draw={draw} data-ready={ready}>
      <div className="trend-head">
        <h3>Purr Meter</h3>
        <span className="trend-key">
          <svg viewBox="0 0 24 4" aria-hidden="true">
            <line className="trend-target" x1="0" x2="24" y1="2" y2="2" />
          </svg>
          Mewtex {DAY_TARGET}
        </span>
      </div>
      <svg
        className="trend-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Purr Meter totals for the last ${points.length} ${points.length === 1 ? "day" : "days"}. ${summary}.`}
        data-testid="meter-trend"
      >
        <line className="trend-grid" x1="0" x2={W} y1={y(300)} y2={y(300)} />
        <line className="trend-grid" x1="0" x2={W} y1={y(100)} y2={y(100)} />
        <line className="trend-target" x1="0" x2={W} y1={y(DAY_TARGET)} y2={y(DAY_TARGET)} />
        {segments.map((seg) => (
          <path
            key={seg[0]!.i}
            className="trend-line"
            pathLength={1}
            d={seg.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)} ${y(p.total).toFixed(1)}`).join("")}
          />
        ))}
        {points.map((p, i) =>
          p.total === null ? (
            <circle key={p.puzzleNumber} className="trend-gap" cx={x(i)} cy={H - 4} r={2} />
          ) : (
            <circle
              key={p.puzzleNumber}
              className="trend-dot"
              data-tier={p.done ? (p.tier ?? undefined) : undefined}
              data-today={p.puzzleNumber === today || undefined}
              cx={x(i)}
              cy={y(p.total)}
              r={p.puzzleNumber === today ? 6 : 4.5}
            />
          ),
        )}
      </svg>
      <div className="trend-foot">
        <span>{points[0] ? formatPuzzleDate(points[0].puzzleNumber) : ""}</span>
        <span>Today</span>
      </div>
      <p className="trend-summary">
        {summary}
        {average !== null && ` · average ${average}`}
      </p>
    </div>
  );
}

function Cup({ tier, paw = false }: { tier: ScoreTier | null; paw?: boolean }) {
  return (
    <svg className="best-cup" viewBox="0 0 64 64" aria-hidden="true" data-tier={tier ?? undefined}>
      <path className="best-cup-body" d="M16 10h32v12c0 10-7 17-16 17S16 32 16 22Z" />
      <path className="best-cup-line" d="M16 14H8c0 9 4 13 10 14M48 14h8c0 9-4 13-10 14" />
      <path className="best-cup-body" d="M28 39h8v8h-8ZM20 47h24v8H20Z" />
      {paw && (
        <g className="best-cup-paw" transform="translate(23 12) scale(.75)">
          <ellipse cx="12" cy="16" rx="6" ry="5" />
          <circle cx="5" cy="10" r="2.6" />
          <circle cx="9.5" cy="5.5" r="2.6" />
          <circle cx="14.5" cy="5.5" r="2.6" />
          <circle cx="19" cy="10" r="2.6" />
        </g>
      )}
    </svg>
  );
}

/** Two trophies: the best Purr Meter day and the longest run of Purrfects. */
export function PersonalBests({ results, ready, seen }: { results: readonly PuzzleResult[]; ready: boolean; seen: boolean }) {
  const { bestDay, purrfectRun, currentPurrfectRun } = personalBests(results);
  const run = seen && ready;
  const runNote =
    currentPurrfectRun > 0 && currentPurrfectRun === purrfectRun
      ? "Still going"
      : currentPurrfectRun > 0
        ? `On ${currentPurrfectRun} now`
        : "Puzzles at 100, back to back";
  return (
    <div className="stats-block">
      <h3>Personal bests</h3>
      <div className="bests" data-ready={ready}>
        <div className="best-card" data-empty={!bestDay || undefined} data-testid="best-day">
          <Cup tier={bestDay?.tier ?? null} />
          <span className="best-label">Best day</span>
          {bestDay ? (
            <>
              <span className="best-value">
                <CountUp value={bestDay.total} run={run} />
                <small>/{PUZZLES_PER_DAY * PUZZLE_POINTS}</small>
              </span>
              <span className="best-meta">
                {formatPuzzleDate(bestDay.puzzleNumber)}{" "}
                <span className="tier-pill" data-tier={bestDay.tier}>
                  {TIER_LABELS[bestDay.tier]}
                </span>
              </span>
            </>
          ) : (
            <>
              <span className="best-value">Not yet</span>
              <span className="best-meta">Finish all three in a day</span>
            </>
          )}
        </div>
        <div className="best-card" data-empty={!purrfectRun || undefined} data-testid="best-run">
          <Cup tier={purrfectRun ? "purrfect" : null} paw={purrfectRun > 0} />
          <span className="best-label">Purrfect run</span>
          {purrfectRun ? (
            <>
              <span className="best-value">
                <CountUp value={purrfectRun} run={run} />
                <small> in a row</small>
              </span>
              <span className="best-meta">{runNote}</span>
            </>
          ) : (
            <>
              <span className="best-value">Not yet</span>
              <span className="best-meta">Score 100 to start one</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

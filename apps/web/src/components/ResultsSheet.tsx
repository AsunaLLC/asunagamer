"use client";

import type { ScoreTier } from "@purrhaps/core";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";

interface Props {
  tier: ScoreTier;
  tierLabel: string;
  /** The game's score line, e.g. "Solved in 2/6". */
  score: string;
  expanded: boolean;
  onExpandedChange(expanded: boolean): void;
  /** Bumping this moves focus into the sheet and scrolls it into view (on finish, reopen, or the Statistics button). */
  focusRequest: number;
  /** Always in the bar, so sharing never needs the sheet open. */
  action: ReactNode;
  /** True just after a fresh finish: the tier mark stamps on (globals.css). */
  play?: boolean;
  /**
   * The game above has its final height. Until then a reveal waits: scrolling
   * to the sheet first would let the game grow over it on screen (a layout shift).
   */
  settled?: boolean;
  children: ReactNode;
}

/** Matches the phone layout in globals.css: the sheet sits under the game, not beside it. */
const PHONE = "(max-width: 899px)";
/** After revealing the results, keep them in view this long while the game above settles its height. */
const PIN_MS = 2000;
/** The player taking over the scroll ends the pin. */
const TAKEOVER = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Phones: the sheet's top under the top bar. Wide screens: just enough to show it. */
/**
 * "9 jumps (Purrfect in 7)": the count and the note each stay whole, so a
 * second line reads "9 jumps" then "(Purrfect in 7)".
 */
function scoreParts(score: string) {
  const at = score.lastIndexOf(" (");
  if (at < 0 || !score.endsWith(")")) return score;
  return (
    <>
      <span className="results-bar-note">{score.slice(0, at)}</span> <span className="results-bar-note">{score.slice(at + 1)}</span>
    </>
  );
}

function bringIntoView(el: HTMLElement | null) {
  const behavior = reducedMotion() ? "auto" : "smooth";
  el?.scrollIntoView({ block: window.matchMedia(PHONE).matches ? "start" : "nearest", behavior });
}

/**
 * The finished puzzle's results, beside the game instead of over it, and part
 * of the page: it never scrolls on its own. Phones get it under the game, and
 * while the bar's own spot is below the screen the bar rides along at the
 * bottom of the screen, so the tier, score and next step stay in view as the
 * page scrolls under it. Wide screens get a column beside the game.
 */
export function ResultsSheet({ tier, tierLabel, score, expanded, onExpandedChange, focusRequest, action, play, settled = true, children }: Props) {
  const sheet = useRef<HTMLElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const bodyId = useId();
  const summaryId = useId();
  const [phone, setPhone] = useState(false);
  /** Phones: the bar's spot is below the screen, so the bar is pinned to the screen's bottom edge. */
  const [stuck, setStuck] = useState(false);
  const [reveal, setReveal] = useState(0);
  /** Until when a reveal keeps the results in view, unless the player scrolls first. */
  const pinUntil = useRef(0);
  /** The results are on screen (or, on wide screens, open). */
  const showing = expanded && !stuck;

  useEffect(() => {
    const media = window.matchMedia(PHONE);
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setPhone(media.matches);
        const box = slot.current?.getBoundingClientRect();
        setStuck(media.matches && !!box && box.bottom > window.innerHeight + 0.5);
      });
    };
    // The game above can grow just after it finishes (its review renders), pushing the results down.
    const relayout = () => {
      if (performance.now() < pinUntil.current) bringIntoView(sheet.current);
      sync();
    };
    const takeOver = () => {
      pinUntil.current = 0;
    };
    sync();
    const resize = new ResizeObserver(relayout);
    resize.observe(document.documentElement);
    media.addEventListener("change", sync);
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    for (const type of TAKEOVER) window.addEventListener(type, takeOver, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      media.removeEventListener("change", sync);
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      for (const type of TAKEOVER) window.removeEventListener(type, takeOver, { capture: true });
    };
  }, []);

  // Bring the results on screen once they have rendered and the game above has its height.
  const revealed = useRef(0);
  useEffect(() => {
    if (reveal === 0 || !settled || revealed.current === reveal) return;
    revealed.current = reveal;
    pinUntil.current = performance.now() + PIN_MS;
    bringIntoView(sheet.current);
  }, [reveal, settled]);

  useEffect(() => {
    if (focusRequest === 0) return;
    sheet.current?.focus({ preventScroll: true });
    setReveal((n) => n + 1);
  }, [focusRequest]);

  const show = useCallback(() => {
    onExpandedChange(true);
    setReveal((n) => n + 1);
  }, [onExpandedChange]);

  return (
    <div className="results-dock">
      <section
        ref={sheet}
        className="results-sheet"
        data-expanded={showing}
        data-tier={tier}
        aria-label="Results"
        // Focus lands here on a fresh finish: say the tier and score with it, not just "Results".
        aria-describedby={summaryId}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !expanded) return;
          e.preventDefault();
          onExpandedChange(false);
          toggle.current?.focus({ preventScroll: true });
        }}
      >
        {/* For heading navigation; the bar shows the same thing. */}
        <h2 className="visually-hidden">Results</h2>
        <div ref={slot} className="results-bar-slot">
          <div className="results-bar" data-stuck={stuck} data-screen-edge={phone ? "bottom" : undefined} data-play={play || undefined}>
            <button
              ref={toggle}
              type="button"
              className="results-toggle"
              aria-expanded={showing}
              aria-controls={bodyId}
              onPointerDown={(e) => {
                // Escape leaves keyboard focus (and its ring) here. Chromium keeps that ring through
                // clicks while focus stays put, so let the pointer focus the toggle afresh: no ring.
                if (document.activeElement === e.currentTarget) e.currentTarget.blur();
              }}
              onClick={() => (showing ? onExpandedChange(false) : show())}
            >
              <span className="visually-hidden">{showing ? "Hide results: " : "Show results: "}</span>
              <span id={summaryId} className="results-bar-text">
                <span className="results-tier" data-tier={tier}>
                  {tierLabel}
                </span>{" "}
                <span className="results-bar-score" title={score}>
                  {scoreParts(score)}
                </span>
              </span>
              <span className="results-chevron" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 12 12">
                  <path d="M2 4.5 6 8.5l4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
            {action}
          </div>
        </div>
        <div id={bodyId} className="results-body" hidden={!expanded}>
          {children}
        </div>
      </section>
    </div>
  );
}

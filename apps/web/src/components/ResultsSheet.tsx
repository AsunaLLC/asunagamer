"use client";

import type { ScoreTier } from "@purrhaps/core";
import { type ReactNode, useEffect, useId, useRef } from "react";

interface Props {
  tier: ScoreTier;
  tierLabel: string;
  /** The game's score line, e.g. "Solved in 2/6". */
  score: string;
  expanded: boolean;
  onExpandedChange(expanded: boolean): void;
  /** Bumping this moves focus into the sheet (on finish, reopen, or the Statistics button). */
  focusRequest: number;
  /** Always in the bar, so sharing never needs the sheet open. */
  action: ReactNode;
  children: ReactNode;
}

/**
 * The finished puzzle's results, docked beside the game instead of covering
 * it. Phones get a bottom sheet whose collapsed bar has its own row under the
 * game frame (so it never hides the game's review); wide screens get a column
 * beside the game. The bar keeps the tier, score and Share in view either way.
 */
export function ResultsSheet({ tier, tierLabel, score, expanded, onExpandedChange, focusRequest, action, children }: Props) {
  const sheet = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const bodyId = useId();

  useEffect(() => {
    if (focusRequest > 0) sheet.current?.focus({ preventScroll: true });
  }, [focusRequest]);

  return (
    <div className="results-dock">
      <section
        ref={sheet}
        className="results-sheet"
        data-expanded={expanded}
        data-tier={tier}
        aria-label="Results"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !expanded) return;
          e.preventDefault();
          onExpandedChange(false);
          toggle.current?.focus();
        }}
      >
        <div className="results-bar">
          <button
            ref={toggle}
            type="button"
            className="results-toggle"
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={() => onExpandedChange(!expanded)}
          >
            <span className="visually-hidden">{expanded ? "Hide results: " : "Show results: "}</span>
            <span className="results-bar-text">
              <span className="results-tier" data-tier={tier}>
                {tierLabel}
              </span>{" "}
              <span className="results-bar-score" title={score}>
                {score}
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
        <div id={bodyId} className="results-body" hidden={!expanded}>
          {children}
        </div>
      </section>
    </div>
  );
}

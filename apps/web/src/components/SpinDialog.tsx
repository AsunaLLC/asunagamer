"use client";

import { type LevelCatalog, type LevelManifest, pickSpin, type SpinPick } from "@purrhaps/core";
import { CHARACTER } from "@purrhaps/theme";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { playHostSound } from "@/lib/audio";
import { fetchLevelCatalog, fetchLevelManifest, fetchManifest, prefetchGame } from "@/lib/cdn";
import { BASE_PATH } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { getSpinStore, spinHref, type SpinOffer } from "@/lib/spin";
import { Dialog } from "./Dialog";
import { GameLoader } from "./GameFrame";
import { PremiumGate } from "./PremiumGate";

/** Reel frames before it stops, and how long the first and last ones show (ms). */
const FRAMES = 16;
const FIRST_MS = 55;
const LAST_MS = 320;
/** How long the pick shows before its game opens (ms). */
const LANDED_MS = 1000;
/** Still here this long after landing (navigation stalled): offer a quiet link (ms). */
const FALLBACK_MS = 3500;

type Phase =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "spinning"; pick: SpinPick; title: string; frame: number }
  | { status: "landed"; pick: SpinPick; href: string; stalled: boolean };

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Titles the reel shows, ending on the pick, never the same title twice in a row. */
function reelTitles(catalog: LevelCatalog, pick: SpinPick, rng: () => number): string[] {
  const titles = catalog.games.map((g) => g.title);
  const out: string[] = [];
  for (let i = 0; i < FRAMES - 1; i++) {
    const pool = titles.filter((t) => t !== out[i - 1] && (i < FRAMES - 2 || t !== pick.game.title));
    out.push(pool.length ? pool[Math.floor(rng() * pool.length)]! : titles[i % titles.length]!);
  }
  out.push(pick.game.title);
  return out;
}

/** Ease-out: quick at first, slowing to a stop on the pick. */
function frameDelay(frame: number): number {
  const t = frame / (FRAMES - 1);
  return Math.round(FIRST_MS + (LAST_MS - FIRST_MS) * t * t * t);
}

/** Where the dice land for a free player: the day's free game, whatever the reel shows on the way. */
function freePick(catalog: LevelCatalog, { level, puzzle }: LevelManifest): SpinPick {
  const entry = catalog.games.find((g) => g.game.id === puzzle.game.id);
  const levels = entry?.levels ?? [level];
  return {
    game: { game: puzzle.game, title: puzzle.title, maxTries: puzzle.maxTries, levels },
    level: level.id,
    levelNumber: Math.max(0, levels.findIndex((l) => l.id === level.id)) + 1,
  };
}

const reelStyle = {
  "--spin-duration": `${Array.from({ length: FRAMES }, (_, i) => frameDelay(i)).reduce((a, b) => a + b)}ms`,
  "--spin-walk": `url("${BASE_PATH}/mewtex-walk.webp")`,
} as CSSProperties;

/**
 * The random spin: a short reel of game names that slows and lands on a
 * random game and level (`pickSpin`), holds the pick for a moment and opens
 * it on the spin page by itself. It is the only dialog it shows; reduced
 * motion skips the reel and shows the pick straight away. Without Premium it
 * lands on the day's free game; once that's played, the dialog offers Premium
 * and a way back to it instead. `offer` comes from the button that opens it,
 * so it opens at its full height, already centered.
 */
export function SpinDialog({ open, offer, onClose }: { open: boolean; offer: SpinOffer; onClose(): void }) {
  const [phase, setPhase] = useState<Phase>({ status: "loading" });

  // The reel ticks past each game and lands with a little run.
  const reelTitle = phase.status === "spinning" ? phase.title : null;
  const landedOn = phase.status === "landed" && !phase.stalled ? phase.href : null;
  useEffect(() => {
    if (reelTitle !== null) playHostSound("spin-tick");
  }, [reelTitle]);
  useEffect(() => {
    if (landedOn) playHostSound("spin-land");
  }, [landedOn]);
  const [attempt, setAttempt] = useState(0);
  const free = offer.kind === "free" && !offer.played ? offer.level : null;
  const spins = offer.kind === "unlimited" || free !== null;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (!open || !spins) return;
    let cancelled = false;
    const clear = () => {
      for (const t of timers.current) clearTimeout(t);
      timers.current = [];
    };
    const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(() => !cancelled && fn(), ms));
    setPhase({ status: "loading" });
    const today = fetchManifest(currentPuzzleNumber())
      .then((m) => m.puzzles.map((p) => p.game.id))
      .catch(() => [] as string[]);
    Promise.all([fetchLevelCatalog(), today])
      .then(([catalog, todayGames]) => {
        if (cancelled) return;
        const store = getSpinStore();
        const pick = free ? freePick(catalog, free) : pickSpin(catalog, { todayGames, played: store.results().keys(), lastGame: store.lastGame() });
        if (!pick) {
          setPhase({ status: "error", message: `${CHARACTER.name} hasn't written any levels yet.` });
          return;
        }
        try {
          store.countSpin(currentPuzzleNumber(), pick.game.game.id);
        } catch {
          // Storage full or blocked: the spin still plays.
        }
        const href = spinHref(pick.game.game.id, pick.level);
        // Warm the game and its level while the reel turns.
        prefetchGame(pick.game.game, "high");
        if (!free) fetchLevelManifest(pick.game.game.id, pick.level).catch(() => {});
        const land = () => {
          setPhase({ status: "landed", pick, href, stalled: false });
          later(LANDED_MS, () => window.location.assign(href));
          later(FALLBACK_MS, () => setPhase({ status: "landed", pick, href, stalled: true }));
        };
        if (reducedMotion()) {
          land();
          return;
        }
        const titles = reelTitles(catalog, pick, Math.random);
        let at = 0;
        titles.forEach((title, frame) => {
          later(at, () => setPhase({ status: "spinning", pick, title, frame }));
          at += frameDelay(frame);
        });
        later(at, land);
      })
      .catch((err: Error) => {
        if (!cancelled) setPhase({ status: "error", message: err.message });
      });
    return () => {
      cancelled = true;
      clear();
    };
  }, [open, attempt, spins, free]);

  const landed = phase.status === "landed" ? phase : null;
  const reelText =
    phase.status === "spinning" ? phase.title : landed ? landed.pick.game.title : phase.status === "loading" ? "\u00a0" : "";
  if (!spins) {
    return (
      <Dialog open={open} title="Random game" onClose={onClose} centered>
        {offer.kind === "checking" ? (
          <GameLoader label="Getting the dice…" />
        ) : (
          <PremiumGate
            feature={offer.kind === "free" ? { kind: "spin-played", href: spinHref(offer.level.puzzle.game.id, offer.level.level.id) } : { kind: "spin" }}
            onDismiss={onClose}
          />
        )}
      </Dialog>
    );
  }
  return (
    <Dialog open={open} title="Random game" onClose={onClose} centered>
      <div className="spin" data-testid="spin-dialog" data-phase={phase.status}>
        <div className="spin-reel" aria-hidden={!landed} style={reelStyle}>
          <span className="spin-walker" aria-hidden="true" />
          <span
            key={phase.status === "spinning" ? phase.frame : phase.status}
            className="spin-reel-item"
            data-landed={landed ? true : undefined}
            data-testid="spin-reel"
          >
            {phase.status === "error" ? "" : reelText}
          </span>
        </div>
        <p className="spin-line" role="status" aria-live="polite">
          {phase.status === "error" ? (
            phase.message
          ) : landed ? (
            <>
              <span className="visually-hidden">{landed.pick.game.title}. </span>Opening it now…
            </>
          ) : (
            "Picking a game…"
          )}
        </p>
        {phase.status === "error" ? (
          <div className="button-row spin-actions">
            <button type="button" className="primary-button" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : (
          // Held in the layout, and shown only if the game hasn't opened after a few seconds.
          <p className="spin-fallback" style={landed?.stalled ? undefined : { visibility: "hidden" }} aria-hidden={!landed?.stalled}>
            <a className="text-button" href={landed?.href ?? "#"} tabIndex={landed?.stalled ? undefined : -1}>
              Not opening? Go to {landed?.pick.game.title ?? "the game"}
            </a>
          </p>
        )}
      </div>
    </Dialog>
  );
}

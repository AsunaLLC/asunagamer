"use client";

import { type Celebration as Kind, PAW_SVG, PALETTE } from "@purrhaps/theme";
import { useEffect, useRef } from "react";
import { playStinger } from "@/lib/audio";

/** A ball of yarn in the tier mint, for the Great and rarer reactions. Static markup. */
const YARN_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="17" fill="#5ac9a6" stroke="${PALETTE.ink}" stroke-width="3"/><path d="M8 14c8 2 16 8 22 18M6 22c8-2 18 0 26 6M14 5c2 8 8 16 20 20M24 4c-4 6-6 16-2 30" fill="none" stroke="${PALETTE.ink}" stroke-width="2"/></svg>`;

const PURRFECT_COLORS = ["var(--pp-purple-dark)", "var(--pp-purple)", "var(--pp-pink)", "var(--pp-tangerine)"];

/** How long each reaction may run before it is cleared (ms). */
const LENGTH: Record<Kind, number> = { missed: 900, cleared: 900, good: 1500, great: 1700, purrfect: 1700, rare: 2800, sweep: 2800 };

/**
 * The finish celebration: paw prints and yarn over the page, bursting from
 * the tier pill. Plays once per fresh finish (bump `run`), never on reopen;
 * a tap or key press clears it, and reduced motion skips it.
 */
export function Celebration({ kind, run, delayMs = 0 }: { kind: Kind; run: number; delayMs?: number }) {
  const layer = useRef<HTMLDivElement>(null);

  // The finish sound plays with or without the motion.
  useEffect(() => {
    if (!run) return;
    const timer = setTimeout(() => playStinger(kind), delayMs);
    return () => clearTimeout(timer);
  }, [kind, run, delayMs]);

  useEffect(() => {
    const el = layer.current;
    if (!run || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const clear = () => {
      alive = false;
      timers.forEach(clearTimeout);
      el.replaceChildren();
    };
    // Wait for the score bar to fill (the pill stamps then) before measuring the pill.
    const start = setTimeout(() => {
      if (!alive) return;
      play(el, kind, timers);
      timers.push(setTimeout(clear, LENGTH[kind]));
    }, delayMs);
    const skip = () => clear();
    window.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      clearTimeout(start);
      clear();
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, [kind, run, delayMs]);

  return <div ref={layer} className="celebration" aria-hidden="true" />;
}

function origin(): { x: number; y: number } {
  for (const sel of [".day-finale[open] .day-finale-stamp", ".result-summary .tier-pill", ".results-bar .results-tier"]) {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    if (r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

function piece(el: HTMLElement, cls: string, svg: string, color: string, vars: Record<string, string>): HTMLSpanElement {
  const s = document.createElement("span");
  s.className = cls;
  // Static SVG strings from @purrhaps/theme and this file: safe to insert.
  s.innerHTML = svg;
  s.style.color = color;
  for (const [k, v] of Object.entries(vars)) s.style.setProperty(k, v);
  el.appendChild(s);
  return s;
}

function burst(el: HTMLElement, n: number, spread: number, colors: string[], yarn = false) {
  const { x, y } = origin();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
    const d = spread * (0.45 + Math.random() * 0.55);
    piece(el, "celebrate-paw celebrate-burst", yarn && i % 5 === 0 ? YARN_SVG : PAW_SVG, colors[i % colors.length]!, {
      left: `${x - 11}px`,
      top: `${y - 11}px`,
      "--dx": `${Math.cos(a) * d}px`,
      "--dy": `${Math.sin(a) * d - 24}px`,
      "--spin": `${Math.round(Math.random() * 540 - 270)}deg`,
    });
  }
}

function rain(el: HTMLElement, n: number, colors: string[]) {
  const w = window.innerWidth;
  for (let i = 0; i < n; i++) {
    piece(el, "celebrate-paw celebrate-rain", i % 4 === 0 ? YARN_SVG : PAW_SVG, colors[i % colors.length]!, {
      left: `${Math.random() * (w - 24)}px`,
      "--fall": `${window.innerHeight + 60}px`,
      "--spin": `${Math.round(Math.random() * 540 - 270)}deg`,
      "--delay": `${Math.round(Math.random() * 700)}ms`,
      "--dur": `${1500 + Math.round(Math.random() * 600)}ms`,
    });
  }
}

function trail(el: HTMLElement, color: string, steps: number) {
  const w = window.innerWidth;
  const y = Math.min(window.innerHeight - 56, origin().y + 48);
  for (let i = 0; i < steps; i++) {
    piece(el, "celebrate-paw celebrate-step", PAW_SVG, color, {
      left: `${12 + (i * (w - 48)) / (steps - 1)}px`,
      top: `${y - (i % 2) * 14}px`,
      "--delay": `${i * 90}ms`,
    });
  }
}

function play(el: HTMLElement, kind: Kind, timers: ReturnType<typeof setTimeout>[]) {
  switch (kind) {
    case "missed":
      return;
    case "cleared":
      burst(el, 3, 40, ["var(--pp-ink)"]);
      return;
    case "good":
      trail(el, "var(--pp-tangerine)", 8);
      return;
    case "great": {
      const y = Math.min(window.innerHeight - 56, origin().y + 40);
      piece(el, "celebrate-yarn", YARN_SVG, "", { top: `${y}px`, "--roll": `${window.innerWidth + 80}px` });
      burst(el, 10, 90, ["var(--pp-tier-great)", "var(--pp-tangerine)"]);
      return;
    }
    case "purrfect":
      burst(el, 22, 170, PURRFECT_COLORS);
      return;
    case "rare":
    case "sweep":
      burst(el, 24, 190, PURRFECT_COLORS, true);
      timers.push(setTimeout(() => rain(el, kind === "sweep" ? 34 : 26, [...PURRFECT_COLORS, "var(--pp-tier-great)"]), 380));
      return;
  }
}

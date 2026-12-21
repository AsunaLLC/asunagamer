/**
 * The moment an answer lands. Shared so every game rewards a good answer the
 * same way: a miss thuds in lilac, a near miss wobbles in tangerine, a hit
 * drops in purple with a paw seal that grows with a streak of hits.
 *
 * Only classes and a decorative seal are added: colours, text and meaning
 * stay with the game (and its screen-reader text). Reduced motion keeps the
 * end state and skips the movement (kit.css).
 */
import { playSound, type SoundCue } from "@purrhaps/sdk/game";
import { PAW_SVG } from "@purrhaps/theme";
import { el } from "./dom";

export type Landing = "hit" | "near" | "miss";

const KINDS: readonly Landing[] = ["hit", "near", "miss"];
const SOUND: Record<Landing, SoundCue> = { hit: "correct", near: "close", miss: "wrong" };

/** Seal size in px for a streak: 26 for a lone hit, growing to 46. */
export function sealSize(streak: number): number {
  return 26 + Math.min(Math.max(streak, 1) - 1, 4) * 5;
}

/**
 * Land `target`. `streak` (hits in a row, this one included) sizes the seal;
 * `delayMs` staggers a reveal; `seal: false` lands a hit without a seal (for
 * small cells where it would cover the content). Each landing plays its sound
 * (correct, close or wrong) as it lands; `sound: false` keeps it quiet.
 */
export function land(target: HTMLElement, kind: Landing, opts: { streak?: number; delayMs?: number; seal?: boolean; sound?: boolean } = {}): void {
  for (const k of KINDS) target.classList.remove(`kit-land-${k}`);
  target.querySelector(":scope > .kit-seal")?.remove();
  target.style.setProperty("--kit-land-delay", `${opts.delayMs ?? 0}ms`);
  // Restart the animation even if the same kind landed here before.
  void target.offsetWidth;
  target.classList.add("kit-land", `kit-land-${kind}`);
  if (opts.sound !== false) {
    const delay = opts.delayMs ?? 0;
    if (delay > 0) setTimeout(() => playSound(SOUND[kind]), delay);
    else playSound(SOUND[kind]);
  }
  if (kind !== "hit" || opts.seal === false) return;
  const seal = el("span", "kit-seal");
  seal.setAttribute("aria-hidden", "true");
  // PAW_SVG is a static string from @purrhaps/theme.
  seal.innerHTML = PAW_SVG;
  const size = sealSize(opts.streak ?? 1);
  seal.style.width = seal.style.height = `${size}px`;
  if (getComputedStyle(target).position === "static") target.style.position = "relative";
  target.appendChild(seal);
}

/**
 * Land several targets one after another (a reveal), counting the streak of
 * hits as it goes. Resolves when the last one has landed.
 */
export function landInTurn(items: readonly { el: HTMLElement; kind: Landing; seal?: boolean }[], stepMs = 160): Promise<void> {
  let streak = 0;
  // Reduced motion: every target lands at once, in its final state, with no staggered reveal.
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  items.forEach((item, i) => {
    streak = item.kind === "hit" ? streak + 1 : 0;
    land(item.el, item.kind, { streak, delayMs: reduce ? 0 : i * stepMs, ...(item.seal === false ? { seal: false } : {}) });
  });
  return new Promise((resolve) => setTimeout(resolve, reduce ? 0 : items.length * stepMs + 350));
}

export interface Streak {
  readonly el: HTMLElement;
  /** Count a hit; returns the streak so far. */
  hit(): number;
  /** A miss or near miss ends the streak. */
  reset(): void;
  readonly count: number;
}

/** A "Streak 3" badge that stamps in from the second hit in a row. Decorative: announce in game text. */
export function createStreak(): Streak {
  const badge = el("span", "kit-streak");
  badge.setAttribute("aria-hidden", "true");
  let count = 0;
  const show = () => {
    badge.textContent = count > 1 ? `Streak ${count}` : "";
    badge.classList.toggle("kit-streak-on", count > 1);
    if (count > 1) {
      badge.classList.remove("kit-streak-pop");
      void badge.offsetWidth;
      badge.classList.add("kit-streak-pop");
    }
  };
  return {
    el: badge,
    get count() {
      return count;
    },
    hit() {
      count++;
      show();
      return count;
    },
    reset() {
      count = 0;
      show();
    },
  };
}

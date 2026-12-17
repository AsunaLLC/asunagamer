import { introButton as createIntroButton, type IntroOptions, showIntro } from "@purrhaps/game-kit";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { PAW_SVG } from "@purrhaps/theme";
import { contentSeed } from "./shuffle";

export type { IntroOptions };

export interface StartOptions {
  /** Animated how-to-play intro shown before a fresh puzzle (when `savedState === null`). */
  intro?: IntroOptions;
}

export interface PlayContext {
  /** Reopen control ("How to play") when `options.intro` was supplied, else null. */
  introButton: HTMLButtonElement | null;
  /**
   * A number derived from the puzzle's content, the same for every player:
   * use it for shuffles and `pickLine`, so they are stable across reloads.
   */
  seed: number;
}

/** Validates the manifest's puzzle payload. Throw (with a message) when it doesn't fit the game. */
export type ParsePuzzle<P> = (raw: unknown) => P;

export function lives(total: number, used: number) {
  const left = Math.max(0, total - used);
  const row = element("span", "", "lives");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", `${left} ${left === 1 ? "life" : "lives"} left`);
  for (let i = 0; i < total; i++) {
    const paw = element("span", "", i >= left ? "spent" : "");
    paw.innerHTML = PAW_SVG;
    row.append(paw);
  }
  return row;
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function start<P>(
  maxTries: number,
  parse: ParsePuzzle<P>,
  play: (puzzle: P, saved: unknown, client: GameClient<unknown>, context: PlayContext) => void,
  options: StartOptions = {},
) {
  void connectToHost().then(async ({ init, client }) => {
    const { puzzleNumber, savedState } = init;
    let puzzle: P;
    try {
      if (init.maxTries !== maxTries) throw new Error("wrong number of tries");
      puzzle = parse(init.puzzle);
    } catch {
      client.reportError("This puzzle does not match the game.");
      return;
    }
    try {
      let reopen: HTMLButtonElement | null = null;
      if (options.intro) {
        const introOpts: IntroOptions = { ...options.intro, puzzleNumber };
        if (savedState === null) await showIntro(introOpts);
        reopen = createIntroButton(introOpts);
      }
      play(puzzle, savedState, client, { introButton: reopen, seed: contentSeed(init.puzzle) });
      if (reopen && !reopen.isConnected) {
        document.querySelector("main")?.prepend(reopen);
      }
    } catch (err) {
      client.reportError(err instanceof Error ? err.message : "Game could not start.");
    }
  });
}

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

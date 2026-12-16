import { introButton as createIntroButton, type IntroOptions, showIntro } from "@purrhaps/game-kit";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { PAW_SVG } from "@purrhaps/theme";

export type { IntroOptions };

export interface StartOptions {
  /** Animated how-to-play intro shown before a fresh puzzle (when `savedState === null`). */
  intro?: IntroOptions;
}

export interface PlayContext {
  /** Reopen control ("▶ How to play") when `options.intro` was supplied, else null. */
  introButton: HTMLButtonElement | null;
}

export function lives(total: number, used: number) {
  const row = element("span", "", "lives");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", `${total - used} lives left`);
  for (let i = 0; i < total; i++) {
    const paw = element("span", "", i >= total - used ? "spent" : "");
    paw.innerHTML = PAW_SVG;
    row.append(paw);
  }
  return row;
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function start(
  maxTries: number,
  play: (seed: number, saved: unknown, client: GameClient<unknown>, context: PlayContext) => void,
  options: StartOptions = {},
) {
  void connectToHost().then(async ({ init, client }) => {
    const { puzzle, puzzleNumber, savedState } = init;
    // The seed lives in the puzzle file, not the day, so a game keeps its
    // content when the queue assigns it a different puzzle number.
    const seed = record(puzzle) ? puzzle.seed : undefined;
    if (typeof seed !== "number" || !Number.isSafeInteger(seed) || seed < 1 || init.maxTries !== maxTries) {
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
      play(seed, savedState, client, { introButton: reopen });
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

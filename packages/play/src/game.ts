import { connectToHost, type GameClient } from "@dg/sdk/game";

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function start(
  maxTries: number,
  play: (seed: number, saved: unknown, client: GameClient<unknown>) => void,
) {
  void connectToHost().then(({ init, client }) => {
    const { puzzle, puzzleNumber, savedState } = init;
    if (!record(puzzle) || puzzle.seed !== puzzleNumber || !Number.isSafeInteger(puzzleNumber)
      || puzzleNumber < 1 || init.maxTries !== maxTries) {
      client.reportError("This puzzle does not match the game.");
      return;
    }
    try {
      play(puzzleNumber, savedState, client);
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

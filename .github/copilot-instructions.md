# Copilot instructions

The canonical instructions for AI assistants in this repository are in
[`AGENTS.md`](../AGENTS.md) at the repo root. Follow them. Key points:

- pnpm monorepo: `apps/web` (Next.js static export host), `packages/core`,
  `packages/sdk`, `games/*` (sandboxed single-file game bundles).
- Run `pnpm check` (typecheck + tests + build) before finishing a change.
- The web app must stay a static export (GitHub Pages). No server features.
- Game iframes are `sandbox="allow-scripts"` only. Treat game messages and
  manifests as untrusted and validate them via `@dg/sdk/host` / `parseManifest`.
- One global puzzle day: Seattle midnight (`America/Los_Angeles`). Use
  `puzzleNumberAt()` / `currentPuzzleNumber()`, never the player's local date.
- Never change `EPOCH_DATE` or `PUZZLE_TIME_ZONE`.
- Every day is a brand-new game: `content/daily/<n>.json`, one game id per day,
  never reused. Missing days show "not ready yet". Never edit a published day.
  Bump a game's version when changing a live game.
- Time- and storage-dependent UI runs in `useEffect`, never during render
  (prerendered pages, hydration).

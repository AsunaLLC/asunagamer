# Copilot instructions

The canonical instructions for AI assistants in this repository are in
[`AGENTS.md`](../AGENTS.md) at the repo root. Follow them. Key points:

- pnpm monorepo: `apps/web` (Next.js static export host), `packages/core`,
  `packages/sdk`, `packages/theme` (Purrhaps brand kit), `games/*` (sandboxed
  single-file game bundles).
- Everything is cat-themed: host and games use `@purrhaps/theme` and follow the
  "Purrhaps style" rules in `docs/creating-a-game.md`.
- Run `pnpm check` (typecheck + tests + build) before finishing a change.
- The web app must stay a static export (Cloudflare Pages). The only server code
  on the site is the Premium lock's Pages Function (`docs/premium-lock.md`).
- With Premium on, puzzles are never public files, logs or artifacts: the
  Function serves them. Never commit `apps/web/edge/generated/` or `.wrangler/`.
- Game iframes are `sandbox="allow-scripts"` only. Treat game messages and
  manifests as untrusted and validate them via `@purrhaps/sdk/host` / `parseManifest`.
- One global puzzle day: Seattle midnight (`America/Los_Angeles`). Use
  `puzzleNumberAt()` / `currentPuzzleNumber()`, never the player's local date.
- Never change `EPOCH_DATE` (Day 1 = 2026-12-24) or `PUZZLE_TIME_ZONE`.
- Every day is three puzzles, played in order: add one
  `content/daily/<queued>.json` (`queued` UTC timestamp, `note`, three
  `puzzles`) and `assemble` gives it the next day. A game may return, but never
  with an answer or content it used before (`games/<id>/src/content.ts`,
  checked by `pnpm assemble` and `pnpm mewtex check`). Never hand-number days,
  change `queued` or edit a published day. Days past the queue show "not ready
  yet". Bump a game's version when changing a live game.
- `content/` (days and levels) is the private submodule
  AsunaLLC/purrhaps-content: commit and push there, then `pnpm content:bump`
  and commit the pointer. Never add puzzle files to this public repo.
- Check `docs/game-ledger.md` before pitching or building a game: never remake
  a cut or rejected game, apply its lessons, and add a ledger entry for every
  new game (`pnpm ledger`).
- Time- and storage-dependent UI runs in `useEffect`, never during render
  (prerendered pages, hydration).

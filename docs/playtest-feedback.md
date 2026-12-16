# Playtest feedback

The human feedback loop for deciding which games are fun. **Every game counts as a
keep unless someone flags it.** User, 2026-12-16: "ok for feedback, let's assume
keep and only provide feedback if it is at all negative". Testers only speak up
when something is off; those reports land as GitHub issues, and `pnpm feedback`
turns them into a per-game summary that the game ledger (and later an agent
reviewer) can use.

## Sending feedback (testers)

1. Finish any game, either today's puzzle or one from `/games/`.
2. If anything about it was off, press **Something off? Tell us** on the results
   screen (it stays collapsed otherwise). Pick what's wrong (Not fun, Confusing
   rules, Too easy, Too hard, Bugs or controls, Feels like a clone, Too long;
   any number), choose **Fix it** (the default) or **Cut the game**, and add a note
   if you like. Answers are saved on the device as you tap, so you can come back
   and change them.
3. Press **Send on GitHub**. A new tab opens a prefilled issue on
   `AsunaLLC/asunagamer` using the "Game feedback (playtest)" form. Sign in to
   GitHub if asked, then press **Create**. Issues are public, so keep notes
   spoiler-light.

Send needs at least one problem or a note. Changing an answer after sending shows
"Send again"; the summary counts only each tester's latest issue per game.

## Speedrun (every game in one sitting)

`pnpm speedrun` builds the site (or reuses the last build when HEAD hasn't
moved and nothing is uncommitted; `--build` forces one, `--reuse` skips it),
serves it like GitHub Pages on port 3200 (`--port` to change) on every network
interface, and prints the `/speedrun/` address for this computer and for a
phone on the same network.

- `/speedrun/` plays every game back to back in queue order on its first
  playtest level (`content/playtest/<game-id>.json`; see `content/README.md`),
  or its daily puzzle marked "Daily (seen)" when it has none, with the real
  intro, results review and scoring. "Lv" switches to another level, each with
  its own board and score; Skip moves on without finishing.
- After each game one tap on **Keep, next** keeps it. **Something off** opens
  the same problems, Fix or Cut and note as the results screen.
- The run lives in this browser under `purrhaps:speedrun:v1:*`, never the
  player's `dg:` keys, so it can't touch real results or streaks. The menu has
  **Reset run**.
- With `pnpm speedrun` serving, every answer and the final report are written
  to `.speedrun/feedback.json` (the latest run, a `responses` log and the
  report) and `.speedrun/feedback.md` (gitignored). Elsewhere, GitHub Pages
  included, the end screen's **Copy report** is the way out.

The route isn't linked from the site and asks search engines not to index it.

## What an issue carries

- The answers above: "What's off?" (comma-separated), "Fix or cut?" and the note.
- Context filled in by the site: game id, title and version, puzzle number, outcome,
  the game's own spoiler-free result line (`scoreLabel`), the 0–100 score, and the
  site commit (`GITHUB_SHA` at build time, via `NEXT_PUBLIC_SITE_COMMIT`).
- Title convention: `[feedback] <game-id> #<puzzle>: <Fix|Cut>: <problems>`.
- Labels: the form applies `feedback`; `.github/workflows/feedback-labels.yml` adds
  `game:<id>` from the "Game id" field when that id is a real game (`games/<id>/`
  exists, so nobody can mint arbitrary labels), replacing any older `game:` label.
- Long notes are trimmed to fit GitHub's URL limit (about 1000 ASCII characters,
  fewer for other scripts).

Nothing from the puzzle payload or the player's board is sent.

## Reading it back

```sh
pnpm feedback                   # flagged games, then the implicit keeps
pnpm feedback --markdown        # table + tester notes
pnpm feedback --json            # GameFeedbackSummary[] for every published game
pnpm feedback --ledger          # { "<game-id>": "Playtest: ..." } for flagged games only
pnpm ledger --sync-feedback     # write those lines into docs/game-ledger.json (statuses unchanged)
pnpm feedback --game time-warp  # one game
```

Needs the GitHub CLI (`gh auth login`). `--input <file>` reads saved
`gh issue list --json number,body,url,createdAt,author` output instead. The list
of published games comes from the live site's catalog (`--catalog <url|file>` to
override; it falls back to `content/daily/`), so a game nobody flagged shows up as
**implicitly kept**.

For each flagged game it reports: reports (one per tester, their latest), versions
reported on, how often each problem was picked, the Fix / Cut tally with the leaning
verdict (`Split` on a tie), issue numbers and every note. `--ledger` lists only
flagged games, so `pnpm ledger --sync-feedback` drops a game's old `Playtest:` line
once it is no longer flagged. Tester verdicts are input, not the decision: see
"Feedback loop" in [game-ledger.md](game-ledger.md) for how a summary becomes a
ledger change.

## Changing the form

The panel, the form and the parser share one contract: `FEEDBACK_FIELDS` and
`PROBLEM_LABELS` in `packages/core/src/feedback.ts` (field ids are the URL prefill
keys; labels are the `### ` headings in the issue body). Change
`.github/ISSUE_TEMPLATE/game-feedback.yml` and `FEEDBACK_FIELDS` together;
`feedback.test.ts` fails if they drift. The form uses text inputs rather than
dropdowns or checkboxes because GitHub only prefills text fields from the URL.

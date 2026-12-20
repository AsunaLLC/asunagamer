# Playtest feedback

The human feedback loop for deciding which games are fun. **Every game counts as a
keep unless someone flags it.** User, 2026-12-16: "ok for feedback, let's assume
keep and only provide feedback if it is at all negative". Testers only speak up
when something is off; those reports land as GitHub issues, and `pnpm feedback`
turns them into a per-game summary that the game ledger (and later an agent
reviewer) can use.

## Where it shows

Only on **staging** (https://asunallc.github.io/asunagamer/, built with
`NEXT_PUBLIC_SITE_ENV=staging`). Production (purrhaps.io) and local builds render
none of it: no control, no panel, no gap. Feedback still files public GitHub
issues, so it waits for a real feedback store before it goes to players. One
flag decides it: `FEEDBACK_ENABLED` in `apps/web/src/lib/config.ts`. To try the
panel locally, build or run the site with `NEXT_PUBLIC_SITE_ENV=staging`.

The e2e specs check whichever build is served: on a staging build the panel is
there and works, on any other build it is absent (`e2e/site.ts` tells them apart
by the Staging badge). CI builds without the staging setting, so the full
feedback flow runs only against a staging build.

## Sending feedback (testers)

1. On staging, finish any game: today's puzzle, one from `/games/`, or a random spin.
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

## What an issue carries

- The answers above: "What's off?" (comma-separated), "Fix or cut?" and the note.
- Context filled in by the site: game id, title and version, puzzle number (or,
  for a random spin, the level as `<game-id>/<level-id>` under "Random spin level"), outcome,
  the game's own spoiler-free result line (`scoreLabel`), the 0–100 score, and the
  site commit (`GITHUB_SHA` at build time, via `NEXT_PUBLIC_SITE_COMMIT`).
- Title convention: `[feedback] <game-id> #<puzzle>: <Fix|Cut>: <problems>`, or
  `[feedback] <game-id> spin <level-id>: ...` from a random spin.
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

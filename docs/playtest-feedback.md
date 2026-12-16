# Playtest feedback

The human feedback loop for deciding which games are fun. Testers rate each game
after finishing it; the ratings land as GitHub issues; `pnpm feedback` turns them
into a per-game summary that the game ledger (and later an agent reviewer) can use.

## Sending feedback (testers)

1. Finish any game, either today's puzzle or one from `/games/`.
2. The results screen shows a **Playtest feedback** band: fun (1–5), "Would you
   play this again tomorrow?", difficulty, whether the rules were clear, a
   Keep / Fix / Cut verdict and an optional note. Answers are saved on the device
   as you tap, so you can come back and change them.
3. Press **Send on GitHub**. A new tab opens a prefilled issue on
   `AsunaLLC/asunagamer` using the "Game feedback (playtest)" form. Sign in to
   GitHub if asked, then press **Create**. Issues are public, so keep notes
   spoiler-light.

Changing an answer after sending shows "Send again"; the summary counts only each
tester's latest issue per game.

## What an issue carries

- The answers above.
- Context filled in by the site: game id, title and version, puzzle number, outcome,
  the game's own spoiler-free result line (`scoreLabel`), the 0–100 score, and the
  site commit (`GITHUB_SHA` at build time, via `NEXT_PUBLIC_SITE_COMMIT`).
- Title convention: `[feedback] <game-id> #<puzzle>: <Verdict>, fun <n>/5`.
- Labels: the form applies `feedback`; `.github/workflows/feedback-labels.yml` adds
  `game:<id>` from the "Game id" field when that id has a `content/daily/<id>.json`
  queue file (so nobody can mint arbitrary labels), replacing any older `game:` label.
- Long notes are trimmed to fit GitHub's URL limit (about 1000 ASCII characters,
  fewer for other scripts).

Nothing from the puzzle payload or the player's board is sent.

## Reading it back

```sh
pnpm feedback                 # text summary per game
pnpm feedback --markdown      # table + tester notes, for the game ledger
pnpm feedback --json          # machine-readable GameFeedbackSummary[]
pnpm feedback --ledger        # { "<game-id>": "<one line>" } for game-ledger.json `feedback`
pnpm ledger --sync-feedback   # write those lines into docs/game-ledger.json (statuses unchanged)
pnpm feedback --game pounce   # one game
```

Needs the GitHub CLI (`gh auth login`). `--input <file>` reads saved
`gh issue list --json number,body,url,createdAt,author` output instead.

Per game it reports: responses (one per tester, their latest), versions rated,
average fun, play-again %, rules-clear %, difficulty tally (easy / right / hard),
Keep / Fix / Cut tally with the leaning verdict (`Split` on a tie), issue numbers
and every note. The tester verdicts are input, not the decision: see "Feedback loop"
in [game-ledger.md](game-ledger.md) for how a summary becomes a ledger change.

## Changing the form

The panel, the form and the parser share one contract: `FEEDBACK_FIELDS` in
`packages/core/src/feedback.ts` (field ids are the URL prefill keys; labels are the
`### ` headings in the issue body). Change `.github/ISSUE_TEMPLATE/game-feedback.yml`
and `FEEDBACK_FIELDS` together; `feedback.test.ts` fails if they drift. The form
uses text inputs rather than dropdowns because GitHub only prefills text fields
from the URL.

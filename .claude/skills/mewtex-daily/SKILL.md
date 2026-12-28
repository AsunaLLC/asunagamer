---
name: mewtex-daily
description: Write the next Purrhaps puzzle day as Mewtex - three puzzles from the existing games, each with new content and a new answer, plus Mewtex's note - then validate it. Run manually with /mewtex-daily [number of days].
disable-model-invocation: true
argument-hint: "[days to write, default 1]"
---

# Mewtex writes tomorrow

Every Purrhaps day is **three puzzles**, played in order, that Mewtex "came up
with". The games are the ones already built under `games/`. A game can come
back, but **never with the same answer or the same content**. This skill writes
one day file per run (or as many as `$ARGUMENTS` asks for), validates it, and
hands it to the user for review. Building a *new game* is a different job: that
is `purrhaps-game-generation`.

You are writing as Mewtex: a smug little computer-cat who wants the player to
lose. Puzzles must be **fair, correct and verifiable**, though. Mewtex cheats
in tone, never in content.

## 0. Set up

- Work in your own worktree, off the latest main:
  `git fetch && git worktree add ../asunagamer-day-<n> -b content/day-<n> origin/main`.
  Others work in the main checkout and can switch its branch under you.
- `pnpm install` (it also checks out `content/`), then read `docs/content.md`
  (the day file format and rules).
- **`content/` is its own private repo**, AsunaLLC/purrhaps-content, checked
  out here as a submodule: future answers never go in the public code repo.
  Before writing, put it on the latest content:
  `git -C content switch main && git -C content pull --ff-only`.

## 1. Survey

```sh
pnpm mewtex status
```

It prints the next day to write, the last five days with each game's mechanic
family, which games are **eligible** (`+`) for the next day, and **every answer
each game has already used**. Read all of it. Eligible means: the ledger
(`docs/game-ledger.json`) has the game as `testing`, `live` or `fix`, and it
didn't play in the last two days.

## 2. Pick three games and an order

- Three **eligible** games from **three different mechanic families**
  (ordering, estimation, physics, connections, word, deduction, …). `pnpm
  mewtex check` enforces both.
- Prefer games that haven't played for a while, and never repeat a trio
  from any earlier day. Writing several days? `pnpm plan --through <n>`
  plans them all at once: no repeated trio, the longest gaps between a
  game's plays, every game played about equally.
- **Order matters: the day is played 1 → 2 → 3.** Ramp it: a quick warm-up
  first, the meatiest puzzle last. A long or fiddly game (a physics table,
  Catwalk) usually belongs in slot 2 or 3.

## 3. Write each puzzle

Each game defines its payload in **`games/<id>/src/content.ts`**: its `Puzzle`
type, `parsePuzzle` (the validator, with the limits) and `contentKeys` (what
counts as its answer and its content). Read that file before writing for a
game, then write fresh content:

| Game | Payload | Make it good |
| --- | --- | --- |
| `common-thread` | `clues` ×4, `answer`, `links` ×4, optional `accept` | Each link is a real word or phrase containing its clue and the answer. Try hard to find a **second** word that fits all four clues: if you can, change a clue. Players start with only the **first two** clues, so put the hardest, least obvious pair first; the giveaway clue goes last. |
| `fat-cat` | `question`, `answer`, `unit`, `source` | One stable, sourced number (distances, dates, heights), not one that changes yearly. Cite the source in `source`. For a measurement, give `answer` in a metric unit code (`m`, `km`, `kg`...) and write `{unit}` where the question names it ("How tall is it, in {unit}?"): players outside metric see feet or miles. |
| `odd-one-out` | `rounds` ×6: `choices` ×4, `odd`, `connection`, `why` | Each round has exactly one misfit, and the connection is checkable. Watch for a second item that also breaks the connection. Mix the difficulty within the six, aiming for a typical player to get about 70% of rounds: give most rounds a red herring (an item that looks like the misfit at first glance but fits). |
| `price-check` | `market`, `source`, `items` ×5 (`name`, optional `size`, `unit`, `cents`) | Five prices from **one** cited source, the same market and date. Give a weight or volume as `size` in grams or litres (`{ "value": 454, "unit": "g" }` for 1 lb) and keep `unit` for the grade ("Fresh") or a count ("1 dozen · Grade A"). |
| `ranked` | `title`, `unit`, `source`, `entries` ×8 (`label`, `value`) | Entries in **answer order**, strictly increasing or decreasing. Include a couple of close calls. Measurements use a metric unit code (`km`, `m`, `km²`, `°C`...) so they show in each player's units. |
| `time-warp` | `entries` ×8 (`label`, `date`), earliest first | Exact, verifiable dates. Famous events an average player has heard of but can't date at once, spread over decades, a few years apart (one pair 1-3 years apart is fine). No obscure firsts or regional release dates. Labels say what happened, not when. |
| `sell-the-mews` | `company`, `months` (24–36), `close` (one per month), `chapters` ×3 of 3–5 `{ month, text, tone, source }`, `priceSource` | A real stock story that ends by March 2018 (the public-domain WIKI price data). Build it with the `story` script from candidate headlines; see `games/sell-the-mews/DATA.md`. `qualityProblems` rejects stories where holding or random moves do well. |
| `ricochet` | `start`, `prints` ×12 on a 300×480 table (numbered by array order: they light only in that order), `route` 1–4 shots `{ angle: degrees, power: 1–100 }`, optional `friction` (whole number 132–400, default 132) | Four shots, the ball stays where it stops, win at 7. Design the board around your own route (`route` must light all twelve: the quality gate replays it), with at least one wall bounce between prints in a shot. Must pass `src/difficulty.test.ts`: random ≤ 5%, naive ≤ 40%, no bank-free win, a planner bot wins ≥ 30% and clears all twelve ≤ 10%. 200–260 felt keeps shots short. See `games/ricochet/LEVELS.md`. |

Rules for all content:

- **New answer, new content.** Check `pnpm mewtex status` before you write,
  not after. Answers used by a game's levels (`content/levels/`) count too:
  a day may never reuse one. A game returning with a near-copy of an earlier puzzle (same
  answer, same options in a new order) is a repeat, even if the check
  passes: change it.
- **Measurements are canonical metric numbers with a unit code**, never
  formatted strings: games convert them for each player (see "Units of
  measure" in `docs/creating-a-game.md`). Citations in `source` stay as the
  source wrote them.
- **True and sourced.** Facts come from a source you can name. Prefer stable
  quantities. If you aren't sure a fact is right, pick a different fact.
- **No spoilers** in the note or taglines. **No emoji** anywhere in `content/`
  (`pnpm lint:emoji` fails).
- Puzzles don't have to be about cats. Never use other brands' cat characters.

## 4. Mewtex's note and taglines

- `note` (≤ 140 characters): Mewtex's dare for the day, shown on the landing
  page before the player starts. Smug, playful, spoiler-free, and it may hint
  at the day's theme. Example: `"Landmarks, a hidden word and a secret rule.
  Bet you crack two at most."`
- Optional per-puzzle `tagline` (≤ 140): replaces the game's generic tagline
  when the day's content deserves a better pitch ("Rank the eight planets by
  size…"). Spoiler-free.

## 5. Write the file

```sh
date -u +%Y-%m-%dT%H:%M:%SZ        # e.g. 2026-12-19T21:04:11Z
```

Save `content/daily/<that time with : replaced by ->.json`
(`2026-12-19T21-04-11Z.json`):

```json
{
  "queued": "2026-12-19T21:04:11Z",
  "note": "…",
  "puzzles": [
    { "game": "<slot 1 id>", "puzzle": { } },
    { "game": "<slot 2 id>", "tagline": "…", "puzzle": { } },
    { "game": "<slot 3 id>", "puzzle": { } }
  ]
}
```

The queue numbers days by `queued`, so the new day lands after every day
already queued. **Never** edit a published day, change a `queued` time, or
hand-number a file.

## 6. Verify

1. `pnpm free-games`, to choose the new day's free random game
   (`content/free.json`; it doesn't say which). Commit it with the day.
2. `pnpm mewtex check`: payloads, repeats, families, cooldown and the
   simulation quality gates. Fix every problem it reports.
3. `pnpm mewtex status` again: confirm the new day is last and its answers are
   listed.
4. `pnpm check`: the whole repo, including the build.
5. **Play it.** `pnpm build:all` (publishes every queued day), then serve `apps/web/out` and open
   `/play/?n=<n>&p=1`, solve it (the answers are in the file), then continue to
   2 and 3. At least make sure each puzzle loads past its intro without an
   error, at 390×780 and 320×560, and **look at** the screenshots: long labels,
   wrapping, anything off the edge.

## 7. Hand off

Report to the user:

- the day number and date, and the file path
- Mewtex's note
- for each slot: the game, why it sits in that slot, **the answer**, and the
  source for any fact
- the output of `pnpm mewtex check` and `pnpm check`
- anything borderline (a fact you couldn't fully verify, a second answer you
  ruled out, a hard physics layout)

Don't commit or push unless the user asks. When they do, one commit per day,
`Mewtex writes day #<n>`, in two places:

1. **The content repo** (the day itself), inside `content/`:
   `git -C content add daily/<file>.json`,
   `git -C content commit -m "Mewtex writes day #<n>"`,
   `git -C content push origin main` (on a rejected push,
   `git -C content pull --rebase` and re-run `pnpm mewtex check`: someone else
   queued a day first, so yours has a later number).
2. **The code repo** (the pointer), at the root: `pnpm content:bump`, then
   `pnpm check`, then commit `content` with the same message and push it.

Never commit a day file to the code repo. A day reaches staging and
purrhaps.io only once the pointer is on `main`.

## Red flags

| You notice… | Do this |
| --- | --- |
| You're tweaking an old puzzle to make it "new" | Write a new one. A reworded repeat is still a repeat. |
| You can't find a source for a fact | Use a different fact. |
| A word puzzle has a second answer that fits | Change a clue until only one fits. |
| Two of the three games feel alike (both "put things in order") | Swap one; the check catches families, not feel. |
| `mewtex check` fails on a quality gate | Redesign the layout; don't loosen the gate. |
| The queue is behind today (status warns) | Tell the user: players are seeing "not ready yet". Write today's day first. |
| You want to change a game's code to fit your content | Stop. That's a game change (version bump, tests); ask first. |

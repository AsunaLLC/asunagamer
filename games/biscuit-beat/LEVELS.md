# Biscuit Beat levels

Since 0.3.0 the game shows payload card C as a normal lap (tap the pad of the same colour) and F as a SWAP lap (tap the other pad).

These are the game's three levels for the level library (the random spin), in
[`content/levels/biscuit-beat.json`](../../content/levels/biscuit-beat.json),
easiest first: `l1` Slow Stretch, `l2` Afternoon Knead, `l3` Midnight Zoomies.
None of them is the queued daily, and none reuses a daily's ring or tempo. All
three pass `parsePuzzle` and the queue's `findRepeats` rule, so any of them
could later become a real day. `src/levels.test.ts` checks all of this and
reruns the numbers below.

| Level | Spread | Tempo, key | Patterns × laps | Beats | What makes it that hard |
| --- | --- | --- | --- | --- | --- |
| Slow Stretch | approachable | 84 BPM, G major | 4 × 4 | 48 | Prints mostly fall on the beat, 2-4 per ring. Flips mostly come late (CCFF, CCCF). |
| Afternoon Knead | typical | 96 BPM, A minor | 6 × 4 | 104 | Off-beat prints and one same-paw pair. The card alternates (CFCF, FCFC), and some patterns open on SWAP. |
| Midnight Zoomies | hard | 110 BPM, E minor | 7 × 4-5 | 192 | 5-7 prints per ring with runs of eighths and same-paw doubles. The card changes almost every lap. |

The songs last about 1:00, 1:18 and 1:27 respectively. Add about 45 s for the
intro and tuning.

## Bot simulation

Each row is 200 runs of one bot on one level, with seeded RNG. The table
shows win rate, median score and Purrfect rate.

Most rows use the human **load model**, defined as `player({ load: true })` in
`src/sim.ts`:

- Timing loosens on fast runs of notes, by up to 1.6x on eighth-note runs.
- It loosens 1.25x more on same-paw repeats, and 1.15x more on an off-beat
  print that follows a rest.
- Swaps slip twice as often on the first lap after the card changes, and more
  often on busier rings.
- A normal lap right after a SWAP lap sometimes forgets to switch back.

Without this model, tempo and density would make no difference to the bots.
The strong bot doesn't use it (machine timing, σ 12 ms).

| Player | Slow Stretch | Afternoon Knead | Midnight Zoomies | Queued daily (reference) |
| --- | --- | --- | --- | --- |
| Random taps | 0% · 0 | 0% · 0 | 0% · 0 | |
| Every beat, alternating paws | 0% · 14 | 0% · 7 | 0% · 5 | |
| Masher (both paws every eighth) | 0% · 0 | 0% · 3 | 0% · 16 | |
| Ignores SWAP (σ 20) | 0% · 46 | 0% · 29 | 0% · 20 | |
| Strong (σ 12, no slips) | 100% · 100 · 95% purrfect | 100% · 100 · 90.5% | 100% · 100 · 82.5% | |
| σ 20 ms, 2% slips | 100% · 98 · 7% purrfect | 100% · 92 | 100% · 88 | 100% · 92 |
| σ 30 ms, 4% slips | 100% · 89 | 100% · 81 | 100% · 74 | 100% · 80 |
| σ 45 ms, 7% slips | 100% · 77 | 83.5% · 63 | 2% · 52 | 79% · 63 |
| σ 60 ms, 10% slips | 78.5% · 66 | 1% · 48 | 0% · 35 | 1% · 47 |
| σ 80 ms, 15% slips | 4.5% · 48 | 0% · 28 | 0% · 15 | 0% · 27 |

How to read it:

- **Approachable:** a loose 45 ms player still clears Slow Stretch every time
  (median 77, Good to Great).
- **Typical:** Afternoon Knead plays almost exactly like the queued daily.
- **Hard:** Midnight Zoomies needs about 30 ms timing to clear. A 45 ms player
  is knocked off 98% of the time.
- **Purrfect:** it is reachable for machine timing on every level, but only
  for a human-like player on Slow Stretch (7% at σ 20).

## Gates (asserted per level)

Every level must meet all of these:

- Random taps win at most 10% of runs. Tapping every beat wins at most 40%,
  with a median under 60. Mashing wins at most 5%.
- SWAP is necessary: ignoring it is at least 25 points worse than the strong
  bot in both win rate and median score.
- It is fair: the strong bot wins at least 99% of runs, with a median of 95 or
  more and some Purrfects.
- Scores fall as timing loosens. No one at σ 30 gets a Purrfect, and the
  ladder spans at least three Score tiers.
- At σ 30, 45 and 60, the medians satisfy Slow Stretch > Afternoon Knead >
  Midnight Zoomies.

The numbers come from a model, not from people. Players' feedback should
recalibrate it, especially whether Midnight Zoomies is exciting or just
punishing. Last re-run on 2026-12-18 against the 0.3.3 rules: unchanged.

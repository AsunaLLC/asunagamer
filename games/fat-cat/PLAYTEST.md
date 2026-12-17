# Fat Cat playtest levels

Three fresh levels for the local speedrun, in `content/playtest/fat-cat.json`. None is in the
daily queue (the queue has the Moon, Everest and the Golden Gate), and each passes
`parsePuzzle` with a question and answer the queue hasn't used, so any of them could be
promoted to a real day later. `src/logic.test.ts` checks both.

| Level | Difficulty | Question | Answer | Source (checked 2026-12-16) |
| --- | --- | --- | --- | --- |
| Cat teeth | Approachable | How many permanent teeth does an adult cat have? | 30 teeth | MSD Veterinary Manual, *Dental Development of Cats*: "26 deciduous teeth and 30 permanent teeth" (dental formula 16 upper + 14 lower) |
| Lady Liberty | Typical | How tall is the Statue of Liberty from the ground to the tip of her torch, in metres? | 93 m | US National Park Service, *Statue Statistics*: ground to tip of torch 305 ft 1 in, 92.99 m |
| Trans-Siberian | Hard | How long is the Trans-Siberian Railway from Moscow to Vladivostok, in kilometres? | 9,288 km | Encyclopaedia Britannica: 5,771 mi (9,288 km); the km 9,288 marker at Vladivostok station agrees (timetables say 9,289) |

All three are stable facts: a skeleton, a monument and a finished railway. The 5% win band
is wider than any disagreement between sources. Lady Liberty's question says "from the
ground to the tip of her torch", so the 46 m statue on its own is a fair wrong answer rather
than an ambiguity.

## Bot simulations

`src/difficulty.test.ts` runs 2,000 games per bot per level against the real rules
(`judge`, `statusOf`, `resultOf`). It's committed, so a change to the rules or the levels
can't quietly break these targets.

In Fat Cat, how hard a level is depends on how far off a player's gut estimate is. Each level
has a **knowledge gap** σ, in powers of ten: 90% of first guesses land within 10^(1.645σ) of
the answer. These are judgement calls, not measurements, and the speedrun is the place to
check them.

| Level | σ | 90% of first guesses |
| --- | --- | --- |
| Cat teeth | 0.12 | 19 to 47 (humans have 32, so most people guess close) |
| Lady Liberty | 0.25 | 36 to 240 m |
| Trans-Siberian | 0.35 | 2,500 to 35,000 km |

The bots:

- **Random:** log-uniform guesses from 1 to 1 billion, ignoring all feedback.
- **Naive:** no knowledge (a belief spread over many powers of ten); bisects using the arrows only.
- **Skipper:** has the level's gut knowledge but ignores the arrows and colours, taking a fresh gut guess every time.
- **Typical:** a gut first guess, then bisects its belief using the arrows only, typing round numbers (2 significant figures).
- **Strong:** a gut first guess, then bisects its belief using the arrows and the 5% / 25% bands, with exact numbers.

"Bisects its belief" means each guess is the median of the bot's log-normal belief, cut down
to whatever the feedback still allows.

Win rates and tier shares are percentages. Mean score is on the 0–100 scale.

### Cat teeth (approachable)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 3.3 | 6 | 12 | 0.7 | 0.4 | 1.0 | 1.3 | 96.7 |
| naive | 22.0 | 6 | 33 | 0 | 0.5 | 4.2 | 17.3 | 78.1 |
| skipper | 59.5 | 5 | 58 | 14.4 | 11.3 | 19.7 | 14.2 | 40.6 |
| typical | 97.2 | 3 | 77 | 15.0 | 24.1 | 52.7 | 5.6 | 2.8 |
| strong | 100 | 2 | 83 | 14.5 | 38.7 | 45.4 | 1.4 | 0.1 |

### Lady Liberty (typical)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 2.7 | 6 | 12 | 0.4 | 0.6 | 0.9 | 0.9 | 97.4 |
| naive | 23.4 | 6 | 35 | 0 | 0.7 | 5.2 | 17.6 | 76.6 |
| skipper | 33.2 | 6 | 44 | 6.7 | 6.3 | 11.1 | 9.1 | 66.8 |
| typical | 95.5 | 4 | 66 | 6.2 | 11.1 | 50.7 | 27.5 | 4.5 |
| strong | 99.8 | 3 | 76 | 7.6 | 22.1 | 62.6 | 7.6 | 0.2 |

### Trans-Siberian (hard)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 2.7 | 6 | 12 | 0.5 | 0.3 | 1.0 | 0.9 | 97.4 |
| naive | 32.5 | 6 | 38 | 1.3 | 1.1 | 6.4 | 23.7 | 67.6 |
| skipper | 24.6 | 6 | 39 | 4.5 | 4.2 | 8.6 | 7.4 | 75.4 |
| typical | 94.8 | 5 | 61 | 5.7 | 5.8 | 38.1 | 45.3 | 5.3 |
| strong | 99.3 | 3 | 72 | 5.0 | 16.4 | 64.0 | 13.9 | 0.8 |

### Gates

| Gate | Cat teeth | Lady Liberty | Trans-Siberian |
| --- | --- | --- | --- |
| Random wins ≤ 5% | 3.3 pass | 2.7 pass | 2.7 pass |
| Naive wins ≤ 40% | 22.0 pass | 23.4 pass | 32.5 pass |
| Skipper ≥ 25 points below Strong | 40.5 pass | 66.6 pass | 74.7 pass |
| Strong wins ≥ 99%, ≥ 2 paws spare at the median, some Purrfect | pass | pass | pass |
| Typical results span ≥ 3 Score tiers | 4 pass | 4 pass | 4 pass |
| Harder in order (typical mean score) | 77 | 66 | 61 pass |

## Watch for in the speedrun

- **The win rate barely changes between levels.** A typical player wins about 95% of the time
  on all three. Difficulty shows up in the Score tiers (Purrfect / Great on Cat teeth, mostly
  Good / Cleared on Trans-Siberian), not in losses. This is the bisection issue from the
  skill's Fat Cat case study: once you know roughly where to aim, the arrows carry you in.
  Fixing it is a rules change (fewer paws, a tighter band, or scoring the first guess) for
  the next version.
- **Hard has a ceiling.** At σ = 0.4 (first guesses spread from 2,000 to 44,000 km) even the
  strong bot wins only 98.7%, under the fairness gate. Six paws can't fairly cover a question
  where people are usually off by more than about 2.5×.
- **Naive here isn't the case study's naive.** The case study's no-knowledge bisector won
  46.5% from a flat range of 1 thousand to 1 billion. This naive bot's blind range is centred
  anywhere from 100 to 10 million, so it starts further off on average.

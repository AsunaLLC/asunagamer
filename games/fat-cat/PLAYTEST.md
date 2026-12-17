# Fat Cat playtest notes

## 0.5.0: three questions, one pool of tries

Speedrun feedback (2026-12-17): Fix, "Too easy". "i think we should have 3 rounds of this instead
of just 1 round". The 0.4.0 notes below already found the cause: with six tries for one number,
halving the range wins once you're roughly close, so nearly everyone won.

What changed:

- A puzzle is three questions in a row (`{ questions: [3 × { question, answer, unit, source }] }`).
  Solve one (within 5%), see its answer and source, then press **Next question**.
- All three share **14 tries** (about 4.7 a question, against 6 before). A wasted guess on question
  one is a guess you don't have on question three.
- Scoring is still the attempts model. All three on the first guess (3 tries) is Purrfect (100),
  and each extra try steps the score down evenly to 40 at 14. Running out is Knocked off, with
  partial credit of at most 34: 35 × (questions solved + closeness on the open one) / 3.
- The finished review lists every question, including the ones you never reached, with its
  answer, source and your guesses.

### Choosing the pool

The sims (`src/difficulty.test.ts`, 2,000 games per bot) swept pools of 9 to 15 tries over the
three queued dailies and the playtest levels. At **13 or fewer**, the strong bot drops under the
99% fairness bar on puzzles with two questions people are usually way off on (two with a
knowledge gap of 0.3 or more). At **14**, every queued daily and playtest level passes. At **15**,
a typical player wins about 99% of dailies, which is the "too easy" we're fixing.

The pool limits the content: a puzzle should have **at most two questions** with a big knowledge
gap (σ ≥ 0.3). Three of them (σ total about 0.95) fails the fairness gate even with 14 tries.

### Questions

All 12 new questions were checked on 2026-12-17. NASA's Earth and Mars fact sheets, CTBUH (Burj
Khalifa), NIST CODATA (speed of light) and un.org (193 member states, counted from the list) were
read directly. The mile, the marathon and the astronomical unit are fixed by definition. The
Channel Tunnel (50.46 km), the Sydney Harbour Bridge (503 m), the piano (88 keys) and the skeleton
(206 bones) were checked against their cited Wikipedia articles because the official sites were
unreachable from here, so their source lines say so.

| Puzzle | Questions | σ each |
| --- | --- | --- |
| Daily (2026-12-16T00-03) | Moon distance 384,400 km · Burj Khalifa 828 m · piano 88 keys | 0.30 · 0.15 · 0.06 |
| Daily (2026-12-16T11-12) | Everest 8,849 m · Channel Tunnel 50.46 km · adult bones 206 | 0.08 · 0.25 · 0.12 |
| Daily (2026-12-16T14-09) | Golden Gate span 1,280 m · Mars year 687 days · marathon 42.195 km | 0.30 · 0.15 · 0.04 |
| Playtest: Cat teeth (approachable) | cat teeth 30 · metres in a mile 1,609.344 · UN members 193 | 0.12 · 0.06 · 0.08 |
| Playtest: Lady Liberty (typical) | Statue of Liberty 93 m · Sydney Harbour Bridge arch 503 m · Earth's tilt 23.44° | 0.25 · 0.30 · 0.08 |
| Playtest: Trans-Siberian (hard) | Trans-Siberian 9,288 km · Earth–Sun 149,597,871 km · speed of light 299,792.458 km/s | 0.35 · 0.30 · 0.12 |

σ is the knowledge gap in powers of ten: 90% of first guesses land within 10^(1.645σ) of the
answer. These are judgement calls, not measurements, so the speedrun is the place to check them.

### Bots

- **Random:** log-uniform guesses from 1 to 1 billion.
- **Naive:** no knowledge; bisects using the arrows only.
- **Skipper:** gut guesses that ignore all feedback.
- **Typical:** a gut first guess, then bisects its belief using the arrows, typing round numbers.
- **Strong:** the same, but also using the 5% / 25% bands, with exact numbers.

### Cat teeth: 30 teeth, 1609.344 m, 193 countries (14 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 0 | 14 | 6 | 0 | 0 | 0 | 0 | 100 |
| naive | 1 | 14 | 23 | 0 | 0 | 0 | 1 | 99 |
| skipper | 45 | 14 | 41 | 0.6 | 6.2 | 17.4 | 21 | 55 |
| typical | 98.9 | 8 | 73 | 0.7 | 24.8 | 61.6 | 11.8 | 1.2 |
| strong | 100 | 7 | 79 | 1.1 | 45 | 51.5 | 2.4 | 0 |

### Lady Liberty: 93 m, 503 m, 23.44 degrees (14 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 0 | 14 | 6 | 0 | 0 | 0 | 0 | 100 |
| naive | 1.3 | 14 | 23 | 0 | 0 | 0.1 | 1.2 | 98.8 |
| skipper | 11.2 | 14 | 22 | 0 | 1 | 3.6 | 6.7 | 88.8 |
| typical | 93.1 | 11 | 58 | 0 | 4.6 | 43.8 | 44.8 | 6.9 |
| strong | 99.7 | 8 | 70 | 0.2 | 13.3 | 73.2 | 13.1 | 0.3 |

### Trans-Siberian: 9288 km, 149597871 km, 299792.458 km/s (14 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 0 | 14 | 6 | 0 | 0 | 0 | 0 | 100 |
| naive | 0.9 | 14 | 23 | 0 | 0 | 0.1 | 0.9 | 99.1 |
| skipper | 4.5 | 14 | 18 | 0 | 0.2 | 1.7 | 2.6 | 95.6 |
| typical | 85.1 | 12 | 52 | 0 | 2.1 | 27 | 56.1 | 14.9 |
| strong | 99.4 | 9 | 67 | 0.1 | 7.8 | 72.3 | 19.2 | 0.7 |

### Daily 2026-12-16T00-03: 384400 km, 828 m, 88 keys (14 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 0 | 14 | 6 | 0 | 0 | 0 | 0 | 100 |
| naive | 1.6 | 14 | 24 | 0 | 0 | 0.2 | 1.4 | 98.4 |
| skipper | 21.2 | 14 | 26 | 0.2 | 2.8 | 7.8 | 10.5 | 78.8 |
| typical | 97.4 | 9 | 66 | 0.5 | 9.4 | 64.2 | 23.4 | 2.6 |
| strong | 100 | 8 | 73 | 0.2 | 21.6 | 70.1 | 8.1 | 0.1 |

### Daily 2026-12-16T11-12: 8849 m, 50.46 km, 206 bones (14 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 0 | 14 | 6 | 0 | 0 | 0 | 0 | 100 |
| naive | 0.9 | 14 | 24 | 0 | 0 | 0.1 | 0.8 | 99.1 |
| skipper | 25.2 | 14 | 33 | 0.1 | 3 | 9.9 | 12.2 | 74.9 |
| typical | 96.9 | 9 | 65 | 0.2 | 10.1 | 60.7 | 26 | 3.1 |
| strong | 100 | 8 | 74 | 0.2 | 22.7 | 70.5 | 6.8 | 0 |

### Daily 2026-12-16T14-09: 1280 m, 687 days, 42.195 km (14 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 0 | 14 | 6 | 0 | 0 | 0 | 0 | 100 |
| naive | 1.4 | 14 | 23 | 0 | 0 | 0.2 | 1.2 | 98.7 |
| skipper | 17.5 | 14 | 23 | 0.1 | 2.4 | 7.1 | 7.9 | 82.6 |
| typical | 95.8 | 10 | 63 | 0.1 | 8.6 | 57.9 | 29.3 | 4.3 |
| strong | 99.8 | 8 | 74 | 0.2 | 24.7 | 68.1 | 6.9 | 0.2 |

### Gates (all pass at 14 tries)

| Gate | Result |
| --- | --- |
| Random wins ≤ 5% | 0% everywhere |
| Naive wins ≤ 40% | 0.9–1.6% (was 22–33% with one question) |
| Skipper ≥ 25 points below Strong | 55–95 points |
| Strong wins ≥ 99%, ≥ 2 tries spare at the median, some Purrfect | 99.4–100%, median 7–9 tries |
| Typical spans ≥ 3 Score tiers | yes, mostly Good and Cleared |
| Levels harder in order (typical mean score) | 73 → 58 → 52 |

Compared with 0.4.0, a typical player on the hard level drops from a 95% to an 85% win rate,
and from a mean score of 61 to 52. The naive bisector, which used to win a third of the time,
now almost never wins. Purrfect (three first-guess solves) is rare, at 0.1–1%, as it should be.

## 0.4.0: one question (superseded)

The first playtest levels were single questions with six tries. A typical player won about 95%
of the time on every level, so difficulty showed only in the Score tiers. The fix was a rules
change, now made in 0.5.0.

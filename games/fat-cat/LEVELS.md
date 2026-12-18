# Fat Cat levels and difficulty notes

The random spin plays the three levels in `content/levels/fat-cat.json`, easiest first:

| Id | Name | Questions | Typical bot clears | Typical mean score |
| --- | --- | --- | --- | --- |
| l1 | Cat teeth | cat teeth 30 · metres in a mile 1,609.344 · UN members 193 | 99.9% | 72 |
| l2 | Lady Liberty | Statue of Liberty 93 m · Sydney Harbour Bridge arch 503 m · Earth's tilt 23.44° | 98.8% | 56 |
| l3 | Trans-Siberian | Trans-Siberian 9,288 km · Earth–Sun 149,597,871 km · speed of light 299,792.458 km/s | 95.1% | 49 |

These were re-checked against 0.7.1 (3 tries per question, regional units) on 2026-12-18:

- **Valid and unique:** each level passes `parsePuzzle`, shares no question with a daily puzzle or
  another level, and its sources are listed below.
- **Units:** questions that name a ratio unit ("in metres", "in kilometres") convert for imperial
  players: 305 ft, 1,650 ft, 5,770 mi, 93,000,000 mi, 186,300 mi/s. "How many metres are there in
  one mile?" isn't converted, so it stays the same question for everyone. Scoring is in canonical
  units either way.

## 0.7.0: three tries per question, score averaged

**Why (user, 2026-12-18):** "For games like fat cat, guesses should be per question, they shouldn't
be unable to get to the last question due to using all guesses on previous questions. score should
just be based on how well they do on each individual question". This is now the standard for every
multi-question game in `docs/creating-a-game.md`.

**Rules:**

- **Tries:** each of the three questions has its own **3 tries**. Running out ends that question
  (its answer is shown) and moves on, so every question is always reached.
- **Question score (0–100):** a catch is worth its tightness, **100 × (1 − log₁₀(To ÷ From))**,
  **less 20 for each earlier miss on that question**, never below 10. A question not caught in 3
  tries scores 0.
- **Overall score:** the **average** of the three, shown as points out of 300 ("151/300 points").
  Purrfect needs all three exact on the first try.
- **Cleared or Knocked off:** an average of **20** or more (60/300) clears it; less is Knocked off.
  Catching everything with the widest ranges scores only 10 per question, so it is Knocked off.
- **The live line** under the boxes shows what the range is worth right now, miss cost included.

### Choosing the numbers

- **Tries per question:** a sweep over 2, 3 and 4 tries a question, at 400 games per bot and a
  pass bar of 25.
  - At 2, the strong bot cleared only 75–82% of the two hard puzzles.
  - At 3 it cleared 94–100%, and 4 added almost nothing (95–100%).
- **Pass bar:** an average of 25 Knocked off about 5% of strong players on the two hard puzzles.
  At 20, the strong player clears every puzzle at 99.6% or more, while random and no-knowledge
  play still mostly fail.
- **Miss cost:** charging 20 points per miss removed 0.6's "boldness pays" problem. The
  overconfident typical bot now scores about the same as the careful strong one (49–72 against
  50–71), instead of clearly beating it.

### Bots (`src/difficulty.test.ts`)

Each question's knowledge gap σ is the same as before. Every question is played on its own 3 tries:

- **Random:** random ranges.
- **Naive:** no knowledge.
- **Skipper:** always the widest range.
- **Typical:** overconfident by 2× and types round numbers.
- **Strong:** knows its own uncertainty. It weighs the next try's chance against the miss cost, and
  plays safer on a question's last try.
- **Expert:** knows the answers almost exactly.

#### Cat teeth: 30 teeth, 1609.344 m, 193 countries (3 tries per question)

| Bot | Clear % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 4.7 | 9 | 4 | 0 | 0 | 0 | 4.7 | 95.3 |
| naive | 14.5 | 9 | 6 | 0 | 0 | 0 | 14.5 | 85.5 |
| skipper | 0 | 3 | 10 | 0 | 0 | 0 | 0 | 100 |
| typical | 99.9 | 4 | 72 | 0 | 36.4 | 43.1 | 20.4 | 0.1 |
| strong | 100 | 3 | 71 | 0 | 0 | 95.7 | 4.3 | 0 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Lady Liberty: 93 m, 503 m, 23.44 degrees (3 tries per question)

| Bot | Clear % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 4.5 | 9 | 4 | 0 | 0 | 0 | 4.5 | 95.5 |
| naive | 9.9 | 9 | 5 | 0 | 0 | 0 | 9.9 | 90.1 |
| skipper | 0 | 3 | 10 | 0 | 0 | 0 | 0 | 100 |
| typical | 98.8 | 5 | 56 | 0 | 0 | 48.7 | 50.1 | 1.2 |
| strong | 99.9 | 5 | 54 | 0 | 0 | 32.9 | 67 | 0.1 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Trans-Siberian: 9288 km, 149597871 km, 299792.458 km/s (3 tries per question)

| Bot | Clear % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 3.8 | 9 | 3 | 0 | 0 | 0 | 3.8 | 96.2 |
| naive | 15.1 | 9 | 6 | 0 | 0 | 0 | 15.1 | 84.9 |
| skipper | 0 | 3 | 10 | 0 | 0 | 0 | 0 | 100 |
| typical | 95.1 | 6 | 49 | 0 | 0 | 30.6 | 64.5 | 4.9 |
| strong | 99.6 | 5 | 50 | 0 | 0 | 24.2 | 75.4 | 0.4 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Daily 2026-12-16T00-03: 384400 km, 828 m, 88 keys (3 tries per question)

| Bot | Clear % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 4.4 | 9 | 4 | 0 | 0 | 0 | 4.4 | 95.6 |
| naive | 17.7 | 9 | 7 | 0 | 0 | 0 | 17.7 | 82.3 |
| skipper | 0 | 3 | 10 | 0 | 0 | 0 | 0 | 100 |
| typical | 99.2 | 5 | 61 | 0 | 5.1 | 47.4 | 46.7 | 0.8 |
| strong | 100 | 5 | 62 | 0 | 0 | 66.7 | 33.3 | 0 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Daily 2026-12-16T11-12: 8849 m, 50.46 km, 206 bones (3 tries per question)

| Bot | Clear % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 5 | 9 | 4 | 0 | 0 | 0 | 5 | 95 |
| naive | 16.7 | 9 | 7 | 0 | 0 | 0 | 16.7 | 83.3 |
| skipper | 0 | 3 | 10 | 0 | 0 | 0 | 0 | 100 |
| typical | 99.2 | 5 | 61 | 0 | 0 | 57.1 | 42.1 | 0.8 |
| strong | 100 | 4 | 62 | 0 | 0 | 61.8 | 38.2 | 0 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Daily 2026-12-16T14-09: 1280 m, 687 days, 42.195 km (3 tries per question)

| Bot | Clear % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 5.4 | 9 | 4 | 0 | 0 | 0 | 5.4 | 94.6 |
| naive | 16 | 9 | 6 | 0 | 0 | 0 | 16 | 84 |
| skipper | 0 | 3 | 10 | 0 | 0 | 0 | 0 | 100 |
| typical | 99.7 | 5 | 63 | 0 | 8.7 | 48.2 | 42.8 | 0.3 |
| strong | 100 | 5 | 63 | 0 | 0 | 68.8 | 31.2 | 0 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

### Gates (all pass)

| Gate | Result |
| --- | --- |
| Random clears ≤ 10% (points game) | 3.8–5.4% |
| Naive clears ≤ 40% | 9.9–17.7% |
| Skipping the risk is clearly worse | Skipper scores 10 and is always Knocked off, against strong's 50–71 |
| Strong clears ≥ 99%, ≥ 2 tries spare at the median | 99.6–100%, median 3–5 of 9 |
| Results cover ≥ 3 Score tiers | yes (Great, Good, Cleared, Knocked off) |
| Purrfect reachable | the expert scores 300/300 every time |
| Levels harder in order (typical mean score) | 72 → 56 → 49 |

## 0.6.0: catch each answer in a range (superseded: shared pool)

**Why:** the 2026-12-16 legal review found that Fat Cat's feedback copied Costcodle: higher/lower
arrows, "close" within 25% and a win within 5%. The user chose to "Rework the feedback into
something original (e.g. a number-line bracket or range guesses, no arrows or 5%/25% bands)".

**Prior art (2026-12-17):** "set a range; a range that catches the answer scores; narrower scores
more" is already a published loop:

- **RangeGuess** (rangeguess.online): two sliders on a log scale; tighter ranges score more and a
  miss scores nothing; seven questions.
- **Range Squeeze** (rangesqueeze.com): drag a range; seven questions a day.
- **Best Guess** (bestguess.it): the score depends on Max ÷ Min.
- Also **Interval** (interval.mateopaula.com), **Gatherilla's The Range** and **Jane Street's
  Estimathon**.

Two alternatives were tried:

- **Zooming number line:** pick one of several preset ranges, then zoom in. The research flagged it
  as the same loop.
- **Build the number digit by digit:** borderline, close to The Price Is Right's "Pathfinder". It
  was also a lottery in sims (the strong bot won 10–60%).

Shown these results, the user chose **"Ranges with our twists (accept prior-art risk)"**.

**Our twists, which those games don't have:**

- You type **From** and **To**; there are no sliders.
- A missed range is **crossed out** on a number line and you **try again**; it reveals nothing
  about direction.
- **Three questions** are played in order and **share 9 tries**.
- You must catch all three to win.

**Rules:**

- A range can be at most 10× wide (To ≤ 10 × From).
- A caught range is worth **100 × (1 − log₁₀(To ÷ From))** points, never below 10. That's about
  70 for a range 2× wide, 52 for 3×, and 100 for an exact (within about 1%) answer.
- The result line is the points out of 300, e.g. "251/300 points". Score = points ÷ 3. Purrfect
  needs 300.
- A range inside one already crossed out is refused for free.
- Running out of tries is Knocked off (Out of tries), scored on the points caught so far.

The questions (and their sources, checked for 0.5.0) are unchanged. Only the rules changed.

### Bots

Each question's knowledge gap σ is the same as in 0.5.0. Bots think on a log scale: a bot believes
log₁₀(answer) ~ N(gut, σ) minus every crossed-out range. It picks the width and place with the best
expected points, weighing the cost of a miss against the tries it still needs.

- **Random:** random ranges anywhere from 1 to 1 billion.
- **Naive:** no knowledge (a belief spread over many powers of ten), but plays the ranges well.
- **Skipper:** never takes a risk; always the widest range (10×) around its gut.
- **Typical:** knows as much as strong, but believes it is twice as sure as it is, and types
  round numbers.
- **Strong:** knows its own uncertainty and plays well.
- **Expert:** knows every answer almost exactly, as people do for some facts (88 piano keys).

#### Cat teeth: 30 teeth, 1609.344 m, 193 countries (9 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 1.7 | 9 | 7 | 0 | 0 | 0.1 | 1.6 | 98.3 |
| naive | 5.1 | 9 | 4 | 0 | 0 | 0 | 5.1 | 94.9 |
| skipper | 100 | 3 | 10 | 0 | 0 | 0 | 100 | 0 |
| typical | 99.7 | 3 | 75 | 0 | 11.3 | 88.1 | 0.3 | 0.3 |
| strong | 100 | 3 | 68 | 0 | 0 | 95.1 | 4.9 | 0 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Lady Liberty: 93 m, 503 m, 23.44 degrees (9 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 1.5 | 9 | 6 | 0 | 0 | 0.1 | 1.4 | 98.5 |
| naive | 2.8 | 9 | 6 | 0 | 0 | 0 | 2.8 | 97.2 |
| skipper | 100 | 3 | 10 | 0 | 0 | 0 | 100 | 0 |
| typical | 95.3 | 5 | 68 | 0 | 7.3 | 80.7 | 7.3 | 4.7 |
| strong | 99.9 | 4 | 62 | 0 | 0 | 53.5 | 46.4 | 0.1 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Trans-Siberian: 9288 km, 149597871 km, 299792.458 km/s (9 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 1.2 | 9 | 6 | 0 | 0 | 0 | 1.2 | 98.8 |
| naive | 5.2 | 9 | 8 | 0 | 0 | 0 | 5.2 | 94.8 |
| skipper | 100 | 3 | 10 | 0 | 0 | 0 | 100 | 0 |
| typical | 94 | 5 | 62 | 0 | 0.1 | 61.9 | 32 | 6 |
| strong | 99.8 | 5 | 59 | 0 | 0 | 33.1 | 66.7 | 0.2 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Daily 2026-12-16T00-03: 384400 km, 828 m, 88 keys (9 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 1.2 | 9 | 6 | 0 | 0 | 0 | 1.2 | 98.8 |
| naive | 11.9 | 9 | 10 | 0 | 0 | 0 | 11.9 | 88.1 |
| skipper | 100 | 3 | 10 | 0 | 0 | 0 | 100 | 0 |
| typical | 98.5 | 4 | 69 | 0 | 3.5 | 94 | 1 | 1.5 |
| strong | 100 | 3 | 61 | 0 | 0 | 46.8 | 53.2 | 0 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Daily 2026-12-16T11-12: 8849 m, 50.46 km, 206 bones (9 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 1.1 | 9 | 6 | 0 | 0 | 0.1 | 1 | 98.9 |
| naive | 6.9 | 9 | 9 | 0 | 0 | 0 | 6.9 | 93.1 |
| skipper | 100 | 3 | 10 | 0 | 0 | 0 | 100 | 0 |
| typical | 98 | 4 | 71 | 0 | 3.8 | 90.6 | 3.6 | 2 |
| strong | 100 | 4 | 64 | 0 | 0 | 79.4 | 20.6 | 0 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

#### Daily 2026-12-16T14-09: 1280 m, 687 days, 42.195 km (9 tries)

| Bot | Win % | Median tries | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 1.3 | 9 | 7 | 0 | 0 | 0.1 | 1.2 | 98.7 |
| naive | 7.1 | 9 | 9 | 0 | 0 | 0 | 7.1 | 92.9 |
| skipper | 100 | 3 | 10 | 0 | 0 | 0 | 100 | 0 |
| typical | 97.7 | 4 | 71 | 0 | 4.9 | 92.4 | 0.4 | 2.3 |
| strong | 99.9 | 4 | 65 | 0 | 0 | 97.4 | 2.5 | 0.1 |
| expert | 100 | 3 | 100 | 100 | 0 | 0 | 0 | 0 |

### Gates (`src/difficulty.test.ts`, 1,000 games per bot, all pass at 9 tries)

| Gate | Result |
| --- | --- |
| Random wins ≤ 10% (points game) | 1.1–1.7% |
| Naive wins ≤ 40% | 0.8–5.7% |
| Skipping the risk is clearly worse | Skipper always wins but scores 10, against strong's 59–68. This is the points-model version of "≥ 25 points lower win rate", which can't apply when the widest range never misses. |
| Strong wins ≥ 99%, ≥ 2 tries spare at the median | 99.8–100%, median 3–5 tries |
| Results cover ≥ 3 Score tiers | yes (Good, Cleared, Knocked off, and Great for typical) |
| Purrfect reachable | the expert scores 300/300 every time; nobody else does |
| Levels harder in order (typical mean score) | 75 → 68 → 62 |

9 tries is the smallest pool where the strong bot wins at least 99% of every puzzle. At 8, the
hard level drops to about 97%.

### Watch for in the speedrun

- **Boldness pays.** The overconfident typical bot outscores the careful strong bot (62–75 against
  59–68), because a miss costs only a try, not points. If that feels wrong, misses could also
  cost points.
- **Typing two numbers per try** on a phone: is it quick enough? Dragging ends on the number line
  would be faster but closer to RangeGuess's sliders.
- Most typical results land in **Good** (60–79). Great needs ranges under about 1.6×, and Purrfect
  needs exact answers.

## 0.5.0: three questions, one pool of tries (superseded)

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
three queued dailies and the levels. At **13 or fewer**, the strong bot drops under the
99% fairness bar on puzzles with two questions people are usually way off on (two with a
knowledge gap of 0.3 or more). At **14**, every queued daily and level passes. At **15**,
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
| Level: Cat teeth (approachable) | cat teeth 30 · metres in a mile 1,609.344 · UN members 193 | 0.12 · 0.06 · 0.08 |
| Level: Lady Liberty (typical) | Statue of Liberty 93 m · Sydney Harbour Bridge arch 503 m · Earth's tilt 23.44° | 0.25 · 0.30 · 0.08 |
| Level: Trans-Siberian (hard) | Trans-Siberian 9,288 km · Earth–Sun 149,597,871 km · speed of light 299,792.458 km/s | 0.35 · 0.30 · 0.12 |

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

The first levels were single questions with six tries. A typical player won about 95%
of the time on every level, so difficulty showed only in the Score tiers. The fix was a rules
change, now made in 0.5.0.

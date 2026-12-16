# Reel Prowl playtest levels

Three fresh levels for the local speedrun, in `content/playtest/six-degrees.json`.
Each `puzzle` is a normal daily payload (`start`, `goal`, `cast`), so it runs on the
live bundle unchanged and could later be promoted to a real day.
`src/playtest.test.ts` checks that every level passes `parsePuzzle`, repeats no
queued answer or cast list, and meets the difficulty gates below.

| Level | Trail to find | Shortest | Movies | Winning detours |
| --- | --- | --- | --- | --- |
| Approachable | Home Alone → Iron Man | 3: Beetlejuice (Catherine O'Hara) → Spider-Man: Homecoming (Michael Keaton) → Iron Man (Robert Downey Jr.) | 15 | via The Departed → Oppenheimer (Alec Baldwin, Matt Damon) |
| Typical | Mean Girls → The Dark Knight | 3: The Notebook (Rachel McAdams) → The Big Short (Ryan Gosling) → The Dark Knight (Christian Bale) | 16 | via Sherlock Holmes or Drive |
| Hard | The Lion King → Titanic | 4: Ghost (Whoopi Goldberg) → A Few Good Men (Demi Moore) → The Departed (Jack Nicholson) → Titanic (Leonardo DiCaprio) | 15 | via Footloose → Interstellar (Kevin Bacon, John Lithgow, Matt Damon) |

Every listed credit is a real featured role. Whenever two listed movies share
a notable actor in real life, the game links them, so a fan's plan never
relies on a link the game won't offer. Titanic is the only movie also in the
queued daily, as the hard level's goal.

## Bot simulations

Bots play the real rules (`src/sim.ts`). Every choice is enumerated with its
probability, so the numbers are exact, not sampled. All rates are percentages.

- **random**: any legal link.
- **naive**: takes the goal the moment it is offered, otherwise blind.
- **skipper**: knows the goal's cast but never plans a trail (goal, else a
  movie one link from it, else blind).
- **planner**: a film fan who sees two links ahead.
- **strong**: knows the whole cast list and follows a shortest trail.

| Level | random win | naive win | skipper win | planner win | strong win / Purrfect | Score tiers reached |
| --- | --- | --- | --- | --- | --- | --- |
| Approachable | 4.6 | 12.5 | 25.0 | 100 | 100 / 100 | Purrfect, Great, Good, Knocked off |
| Typical | 2.9 | 10.4 | 25.0 | 100 | 100 / 100 | Purrfect, Great, Good, Knocked off |
| Hard | 1.2 | 4.2 | 8.3 | 25.0 | 100 / 100 | Purrfect, Good, Knocked off |

All three levels pass every gate in the depth reference:

- Random play wins at most 5%.
- Naive play wins at most 40%, and its median is a loss.
- The skipper wins at least 25 points less often than the strong bot.
- The strong bot is always Purrfect with at least 2 spare links.
- Outcomes cover at least 3 Score tiers.

## Borderline

- **Decisions**: a three-link level is three picks, and the last one is just
  taking the goal. The difficulty comes from the dead ends around the first
  two picks.
- **The queued daily fails the gates.** Toy Story → Barbie has random play
  winning 55.6% and naive play 71.5%, because its 12 movies have few dead
  ends. The queue file is not changed here.

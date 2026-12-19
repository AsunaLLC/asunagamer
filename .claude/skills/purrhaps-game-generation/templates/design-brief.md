# Design brief: <Title> (`<id>`)

> Fill in one brief per candidate concept. Keep it to a page. Present two or
> three to the user and recommend one.

## Pitch

- **One line** (no "like X"):
- **Tagline** (≤ 140 chars, landing page):
- **Mechanic family:** deduction / ordering / estimation / word / spatial / physics / other
- **Closest recent Purrhaps game** and how many days ago it ran:

## The rules in three sentences

> Exactly as the intro will say them: about 40 words, plain words, no
> exceptions or invented terms. If this takes more, drop the concept.

1.
2.
3.

## Core loop

1. What the player sees at the start:
2. What one move is, and what it costs:
3. What feedback a move returns:
4. How the player wins; what "perfect" is:
5. Why the best next move depends on earlier feedback (the inference):

## Gates

### Originality (`references/originality-and-legal.md`)

| Question | Answer |
| --- | --- |
| 1. Does the name evoke an existing game? | |
| 2. Closest famous game, its signature, and which items we share (must be ≤ 1) | |
| 3. Identifiable from a screenshot with the title hidden? | |
| 4. Pitch without "like X"? | |
| 5. Every asset/data set licensed and noted? | |
| 6. No logos, characters, likenesses, copied content? | |
| 7. Prior-art search found no game with the same core loop? | |
| 8. Title clear (web search; trademark classes 9, 28, 41)? | |

#### Prior-art search

Core loop in one sentence (input, feedback, win condition):

| Search query | Mode |
| --- | --- |
| | |

| Closest existing game (link) | What it shares with ours | What differs |
| --- | --- | --- |
| | | |
| | | |
| | | |

#### Title clearance

| Title | Web search | Trademark search (9 / 28 / 41) | Verdict |
| --- | --- | --- | --- |
| | | | |

### Depth (`references/depth-and-difficulty.md`)

- Meaningful decisions per game (≥ 4):
- Expected session length (2–6 min):
- What a mechanic-skipping player would do, and why it fails:
- Planned bots (random / naive / skipper / strong):

### Interaction (`references/interaction.md`)

| Intent | Primary gesture | Fallback |
| --- | --- | --- |
| | | |

- Inputs per decision (≤ 2):
- Commit action and button label:

### Daily fit

- Puzzle payload shape (`src/content.ts` `Puzzle`; what `contentKeys` treats as the answer and the options):
- How a new puzzle is authored or generated, and how it's validated:
- Content sources (if factual):

### Scoring (`docs/creating-a-game.md`)

- Model: attempts / points / accuracy
- `maxTries`:
- Pass bar, `score` mapping, `perfect`:
- Example `scoreLabel`:
- Example `shareBody` (spoiler-free):

## Theme and Mewtex

- Where cat flavour lives (title, Mewtex lines, share card; keep buttons/rules/counters plain):
- Mewtex copy for refusals and status lines (2–3 examples):
- Demo steps (5–7, one idea each):
- Results review (what's shown against the truth):

## Risks

- Borderline gates:
- Content risks:
- Build risks (new shared helper needed?):

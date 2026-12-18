# Purrjury levels

The three levels in [`content/levels/purrjury.json`](../../content/levels/purrjury.json),
easiest first, for the random spin. Each has its own scene, so none shares an
answer or statement set with a daily case (`pnpm mewtex check`), and each
passes `parsePuzzle` (at least four answers open from the statements alone,
one answer with every clue sniffed, par leaves two clues unsniffed).

## Bots

The same bots as `src/difficulty.test.ts`, 400 runs per level:

| Bot | Plays like |
| --- | --- |
| Naive | Reasons perfectly from the statements, never sniffs |
| Hunch (typical) | Sniffs random clues until one answer fits or the sniffs run out |
| Strong | Sniffs the clue that splits the open answers best |

## Numbers

| | l1 Goldfish food in the sink | l2 The yarn basket | l3 The birthday cake |
| --- | --- | --- | --- |
| Cats, clues | 4, 4 | 5, 4 | 5, 5 |
| Answers open at the start | 4 | 4 | 4 |
| Par (sniffs) | 2 | 2 | 3 |
| Naive wins | 27% | 25% | 27% |
| **Hunch wins (typical)** | **86%** | **76%** | **69%** |
| Hunch Purrfect | 51% | 17% | 9% |
| Strong Purrfect | 100% | 100% | 100% |

The ramp: four suspects first, then five, then five suspects with a fifth
clue that no cat mentions, so a random sniff is more often wasted. Cases were
made with a variant of `src/generate.ts` (custom cats, clues and scene, a
cat's two statements on different topics) and picked by the numbers above.

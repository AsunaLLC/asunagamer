# Originality and legal clearance

**Policy:** we don't ship a game that a reasonable player would recognize as a
specific existing game. This is a product rule and deliberately stricter than
the minimum the law requires. It is not legal advice. When a concept is
borderline, **stop and ask the maintainers**. Don't decide it yourself, and
don't ship it "for now".

Why it matters: a daily game that looks and plays like a famous one invites
takedowns and claims (copyright in the presentation and content, trademark in
the name and branding, trade dress in the look), and it makes Purrhaps look
like a clone site. Game *mechanics* in general are not ownable, and that's why
genres are fine, but "the mechanic" is never the whole story: the name, the
layout, the colours, the exact numbers, the content lists and the feedback
format together make a game recognizable.

## Case study: Pounce should have been blocked

Pounce (`word-hunt`, the original puzzle #1, since dropped): guess a hidden **five-letter word** in **six
tries**, each guess shown as a **row of tiles** that turn **right-spot /
wrong-spot / absent** colours, with an **on-screen keyboard** that colours
used letters, and an **emoji grid** to share. Changing green/yellow to
purple/orange and calling guesses "pounces" changes the paint, not the game.
Every element of Wordle's signature is present. It should have failed the
gate at the brief stage.

What would have passed: a word game whose *core loop* differs (e.g. Common
Thread: one hidden word linked to clue words, hints instead of positional
letter feedback).

## The clearance test

Answer all six in the design brief. Any "yes" on 1–3 or "no" on 4–6 fails the
gate; rework the concept or escalate.

1. **Name.** Does the title, or a near variant, evoke an existing game?
   Includes "-le"/"-dle" suffixes, puns on famous titles, and generic words
   that are another game's trademark (Boggle, Scrabble, Mastermind, Codenames,
   Taboo, Tetris, Sudoku-branded variants).
2. **Signature.** List the three or four elements that make the closest famous
   game recognizable (see the table). Does our design match **two or more**?
3. **Screenshot.** Would someone who plays that game identify ours from a
   screenshot with the title covered?
4. **Pitch.** Can the one-line pitch be written *without* "like X" or "X but"?
5. **Assets and data.** Does every asset and data set have a known, compatible
   licence (record it)? Fonts: only the theme's Nunito (OFL). Word lists,
   dictionaries, map shapes: permissive or public domain, with the licence
   noted next to the file. No content copied from another game or quiz site.
6. **Brands and people.** Is the content free of logos, characters, artwork,
   audio, screenshots or likenesses we don't own? Facts *about* things (a
   film's release year, a landmark's height) are fine; their images, clips and
   marks are not. No existing cat characters from other brands.

## Signatures to avoid

Genres in the left column are fine. The right column is the combination that
makes the specific game recognizable: don't match two or more of its items.

| Game (owner) | Recognizable signature |
| --- | --- |
| Wordle (NYT) | 5-letter hidden word · 6 guesses · per-letter right-spot / wrong-spot / absent tiles in a grid · coloured keyboard · emoji grid share |
| Connections (NYT) | 16 words · sort into 4 groups of 4 · difficulty-coloured groups · 4 mistakes allowed |
| Strands (NYT) | letter grid · find theme words by tracing · one "spangram" across the board |
| Spelling Bee (NYT) | 7 letters in a honeycomb · centre letter required · rank ladder (Genius, Queen Bee) |
| Letter Boxed (NYT) | letters on the sides of a square · words chain end-to-start · no consecutive letters from one side |
| The Mini (NYT) | 5×5 themed mini crossword with a speed timer |
| Waffle | waffle-shaped word grid solved by swapping letters, fixed swap budget |
| Quordle / Octordle | several Wordle boards solved simultaneously |
| Worldle / Globle | country silhouette or globe · guess countries · distance + direction or hot/cold colouring |
| GeoGuessr | street-level imagery · drop a pin on a map · distance score |
| Heardle / Bandle | song intro clips that lengthen each miss |
| Framed | film stills revealed one per miss |
| Immaculate Grid | 3×3 grid with category rows and columns, rarity score |
| Contexto / Semantle | guess a word, ranked by semantic similarity |
| Nerdle | Wordle mechanics on an equation |
| 2048 / Threes | sliding numbered tiles that merge on a 4×4 board |
| Tetris | falling tetromino pieces, line clears |
| Mastermind (board game) | coloured code pegs · black/white peg feedback · the name |
| Zendo (Looney Labs) | the name · pyramid pieces · "koan" vocabulary and the "master" marking white/black stones |
| The Price Is Right (TV format) | "closest without going over" · named pricing games · showcase |

Generic genres we can use freely with our own name and look: crosswords (not
the Mini format), word searches, sudoku-style Latin squares (don't use the
name "Sudoku" in the title), nonograms, logic grids, sliding puzzles, maze,
estimation, ordering/ranking, inductive rule-finding, balance/weighing
puzzles, remote-associates word links, physics putting.

### Borderline calls we've made, and why

- **Rule Breaker** (inductive rule-finding): the genre goes back to Eleusis
  (1956) and psychology experiments; we use our own tiles, vocabulary
  ("follows / breaks", "test a tile") and no Zendo pieces or terms. OK.
- **Price Check** (estimate grocery prices): estimation is a genre; we don't
  use "closest without going over", named pricing games or a showcase. OK,
  and the prices must come from a cited source.
- **Common Thread** (remote associates): a public psychology test format. Our
  presentation and hint ladder are our own. OK.

## Content and data rules

- **Facts are fine, expression isn't.** Write your own clue text, item labels
  and explanations. Don't copy question wording from quiz sites or trivia
  books.
- **Cite sources** for factual answers in the payload (`source` field shown at
  the end), and prefer authoritative ones (NASA, national statistics offices,
  official landmark sites).
- **Real people and brands:** neutral facts only. No mockery, no implied
  endorsement, no logos or product photos, no likeness or voice.
- **Data files** you add (word lists, shapes) need a licence note in the same
  folder (`LICENSE` or a header comment) and must be inlined in the bundle.

## Escalation

Write in the brief: the closest existing game, its signature list, and which
items we share. If two or more are shared, or the answer to any clearance
question is uncertain, stop and ask the user before building.

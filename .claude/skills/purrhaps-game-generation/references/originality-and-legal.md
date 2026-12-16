# Originality and legal clearance

**Policy:** we don't ship a game that a reasonable player would recognize as a
specific existing game. This is a product rule and deliberately stricter than
the minimum the law requires. It is not legal advice. When a concept is
borderline, **stop and ask the maintainers**. Don't decide it yourself, and
don't ship it "for now".

Why it matters: the user's first concern is **not getting sued**. A daily
game that looks and plays like an existing one invites takedowns and claims,
and it makes Purrhaps look like a clone site. Game *mechanics* in general are
not ownable, and that's why genres are fine, but "the mechanic" is never the
whole story: the name, the layout, the colours, the exact numbers, the content
lists and the feedback format together make a game recognizable.

**Memory is not a search.** The 2026-12-16 review found five clones that had
passed this gate (Fat Cat, Deep Scratch, Scratch Off, Six Degrees, Curiosity)
and one near-copy built *with* this skill (Catwalk). In every case one web
search would have found the existing game. The famous-games table below is a
starting point; the **prior-art search** and **title clearance** sections are
required for every game.

## Where the legal risk actually is

| Kind | What it protects | Risk for us | What to do |
| --- | --- | --- | --- |
| **Trademark** | Names, logos, branding. Owners enforce these most (the NYT protects Wordle through its trademark and opposed "Worldle"). | **Highest**: a title that matches a registered mark or famous phrase. | Title clearance (below) for every game, before building. |
| **Demand letters** | Not a law, but how most disputes start: the owner of a game we copied writes, and we take ours down. Likeliest from small commercial games with paid tiers. | **Real** for any game whose core loop matches a specific existing game. | Prior-art search (below). A matching core loop means rework or drop. |
| **Copyright** | Expression: art, text, look and feel, content lists. Not rules ("Wordle copied Lingo" was fine). Clones lost when they copied the look (Tetris v. Xio, 2012; Spry Fox v. 6waves, 2012). | Low while every game uses our own theme, art and words, and credits licensed content (Wikipedia is CC BY-SA: credit it). | Own art and wording; licence notes; no copied question text. |
| **Patents** | Inventions. US courts usually treat game rules as an abstract idea that can't be patented on its own (*Alice*, *In re Smith*, 2016). | Low. No live patent covered any of our games in the 2026-12-16 review. | Search Google Patents for the core loop when a game has a physical, hardware or novel technical element. US applications stay secret for 18 months, so a brand-new competitor's patent can't be ruled out. |

This is product policy, not legal advice. **Before a public launch** (and
before monetizing), an IP lawyer should run trademark clearance on all titles
and review the closest-match list.

## Prior-art search (required)

Do it in Phase 1, for every candidate concept, before the brief goes to the
user. It takes ten minutes.

1. Describe the core loop in one sentence: the input, the feedback and the
   win condition ("guess a number; higher/lower plus closeness; win within
   5%").
2. Run **at least four** web searches: the loop sentence + "daily game"; the
   loop + "wordle-like"; the subject + "guessing game" (for example "Wikipedia
   article guessing game"); and "game like <the closest game you know>". Use
   extended search if the standard one comes back thin.
3. Open the rules page of every close match. Compare: input, feedback,
   numbers (tries, thresholds, grid size), win condition, scoring, name.
4. Record the **three closest games with links** and what each shares in the
   brief's prior-art table.
5. **If one existing game shares the core loop** (same input, same feedback
   and same win condition, even on a different subject), the concept fails:
   rework the loop or drop the idea. A new theme, subject, colours or a
   restyle doesn't change that (Scratch Off was restyled from black bars to
   paw stickers and was still Redactle).
6. Never copy another game's **exact numbers** (Fat Cat had Costcodle's six
   tries, 25% "close" and 5% win) or its name pattern ("-dle", "-le").

## Title clearance (required)

The title is the easiest thing to get sued over and the cheapest to change, so
clear it before building.

1. Web search the exact title with "game", "app" and "trademark".
2. Search a trademark database (USPTO Trademark Search; Justia mirrors it) for
   the exact title in the classes that cover us: **9** (software, apps),
   **28** (games and toys, *including pet toys*) and **41** (online games).
   "Scent Trail" was rejected because a pet-toy company filed it in class 28.
3. Reject titles that:
   - match a registered or pending mark in those classes, or a published
     game's title ("Pecking Order" is a Winning Moves board-game mark);
   - contain a big company's mark, even as part of a phrase ("Costar Crawl"
     contains CoStar Group's COSTAR, a famously litigated mark);
   - are a famous phrase tied to a product or person ("Six Degrees": a
     registered SIX DEGREES mark, the Six Degrees of Kevin Bacon board game);
   - are a famous name someone else defends ("Curiosity": NASA made 22cans
     rename its game).
4. Prefer **coined cat puns** (Purrecedence, Purrsona): they are the
   clearest and strongest titles. Plain words can work if the searches are
   clean (Catwalk, Common Thread).
5. Record the searches and results in the brief. If anything is unclear,
   ask the user before building.

## Case study: the 2026-12-16 clone and legal review

| Game | Closest existing game | Verdict |
| --- | --- | --- |
| Fat Cat | Costcodle (exact rules: 6 tries, higher/lower, "close" ≤ 25%, win ≤ 5%) and HowMany (trivia numbers) | Rework the core loop |
| Deep Scratch | Krillion and BBC Pointless (name answers; rarer answers score more) | Rework the core loop |
| Scratch Off | Redactle (redacted Wikipedia article; reveal words; name it) | **Cut** |
| Six Degrees | Typecasted "Make the Cut", Hollywoodle; SIX DEGREES mark | Renamed Reel Prowl |
| Pecking Order | RUNDLE, Rough Draft; "Pecking Order" board-game mark | Renamed Purrecedence |
| Curiosity | Whokipedia; NASA's rover | Renamed Purrsona |
| Catwalk | Mazele (guess a hidden left-to-right grid path; feedback per guess) | Same premise, different feedback; built with this skill before the search step existed |

Genre-level overlaps judged acceptable: Time Warp and Ranked (timeline and
ranking games), Common Thread (remote-associates puzzles), Cat Scan
(yes/no elimination), Rule Breaker (inductive rule-finding), Price Check
(price estimation without Costcodle's rules).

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

Answer all eight in the design brief. Any "yes" on 1–3 or "no" on 4–8 fails
the gate; rework the concept or escalate.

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
7. **Prior art.** Did the prior-art search (four or more searches, links
   recorded) find **no** existing game with the same core loop?
8. **Title clearance.** Did the title searches (web and trademark classes 9,
   28 and 41) come back clean?

## Signatures to avoid

A starting point, not a substitute for the prior-art search. Genres in the left column are fine. The right column is the combination that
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
| Costcodle | one product price · 6 guesses · higher/lower arrows · "close" within 25% · win within 5% |
| HowMany / Fermi-question dailies | one trivia number · 6 guesses · higher/lower · win within a percentage band |
| Krillion; Pointless (BBC) | name valid answers to a prompt · rarer answers score more · rarity tiers |
| Anything Grid | category grid answers scored by how niche they are |
| Redactle | a whole Wikipedia article redacted · reveal words · name the article |
| Whokipedia; Peopledle | a Wikipedia-style page about a mystery person · unlock parts or sentences · name them |
| Catfishing | name Wikipedia articles from their categories |
| Hollywoodle; Typecasted "Make the Cut" | connect two actors or two films through shared credits · fewest links |
| Mazele | guess a hidden path across a grid, left to right · feedback per guess |
| Guess the Timeline (Bored Panda); Wikitrivia; Timeline (Asmodee) | sort events oldest to newest · place cards on a timeline |
| RUNDLE; Rough Draft | rank five or six items by a statistic · several attempts or one lock-in |
| SEEKING; Chainle | the one word that links clue words (compound or meaning) |
| Guess Who? (Hasbro); Spotle | eliminate candidates on a board by yes/no attributes |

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
  presentation and hint ladder are our own. OK, though SEEKING and Chainle
  are close dailies: don't add their two-clue "bridge" layout.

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

Write in the brief: the three closest existing games with links, what each
shares with ours, and the title-clearance results. If any game shares the core
loop, two or more signature items are shared, or any clearance answer is
uncertain, stop and ask the user before building. When reviewing *existing*
games, report the matches and let the user decide keep, rework, rename or cut:
the ledger records their verdict, never ours.

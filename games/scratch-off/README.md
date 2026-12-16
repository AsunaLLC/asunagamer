# Scratch Off

Mewtex hides the key words of a real Wikipedia intro under pink paw stickers.
The player taps a sticker to choose it and scratches it off to reveal the word, then names the
article ("pounces"). Every scratch and every pounce costs a paw (5 in total),
and the last paw can only pounce. Purple stickers hide the article's own name and
stay locked until the game ends.

Scoring uses the attempts model from the Purrhaps Game Standard. A correct
pounce before any scratch scores 100 (purrfect), and the score steps down
linearly to 40 on the fifth paw. Missing it scores 0. Any correct pounce
counts as a win.

## Puzzle payload

```json
{
  "text": "The {{platypus}} is a {semiaquatic} {mammal} ...",
  "answer": "Platypus",
  "aliases": ["duck-billed platypus"],
  "source": {
    "title": "Platypus",
    "url": "https://en.wikipedia.org/w/index.php?title=Platypus&oldid=1385840908",
    "revisionId": 1385840908,
    "revisionDate": "2026-11-15",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "changes": "First three sentences of the lead; key words covered with stickers for the game."
  }
}
```

- `{word}` is a paw sticker the player can scratch off. It may cover a phrase.
- `{{word}}` is a mention of the answer (or one of its other names). It stays
  locked and is revealed in purple at the end.
- With the braces removed, `text` must match the Wikipedia revision word for
  word. Pin the revision by its `oldid`.
- Guesses are matched against `answer` and `aliases`. Matching ignores case,
  accents, punctuation, spacing, a leading "the" and a trailing plural s. It
  also forgives one typo from six letters and two from twelve. Don't add an
  alias that a scratchable sticker reveals (the content test checks this).

Pick stickers so that reasoning decides the score: cover the words that
identify the article, and also some that the grammar gives away ("the ▮ record").
Careful readers skip those, and careless scratching wastes paws.
`src/difficulty.test.ts` checks this with bots that share a knowledge model of the
puzzle. Update its `POOL` and `WORDS` when the content changes.

The paragraph is baked into the puzzle payload at build time. The game makes
no network requests.

## Originality

The closest existing game is Redactle. It redacts a whole article, and you type
words to reveal every occurrence, with unlimited guesses. Scratch Off uses one
short lead. You pick specific stickers to scratch off for a paw each (five paws),
and the title stays locked. At the user's request, the hidden words are paw
stickers rather than black bars, so the game doesn't look like Redactle.

## Source and license

The current puzzle (`content/daily/scratch-off.json`) uses the first three
sentences of the English Wikipedia article
[Platypus](https://en.wikipedia.org/w/index.php?title=Platypus&oldid=1385840908),
revision 1385840908 of 15 November 2026, by Wikipedia contributors. That text
is licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and the
redacted adaptation in the payload is shared under the same license. The
results review credits the article, revision, date, license and changes.

The how-to-play demo text about catnip was written for the game. It is not
from Wikipedia.

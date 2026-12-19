# Odd One Out levels

The random spin plays these three levels from
[`content/levels/odd-one-out.json`](../../content/levels/odd-one-out.json),
easiest first: `l1` Approachable, `l2` Typical, `l3` Hard. Each uses the same
payload shape as a daily puzzle. They share no answer or item with any queued
daily (#2, #6) or with each other. `src/logic.test.ts` runs every level
through `parsePuzzle` and the repeat check, and `pnpm assemble` / `pnpm mewtex check` do the same.

**Spoilers:** the answers are at the bottom.

## Simulation

`src/difficulty.test.ts` plays each level, and the queued dailies for
reference, 20,000 times per bot with the real scoring from `logic.ts`. Run it with
`pnpm --filter @purrhaps/game-odd-one-out exec vitest run src/difficulty.test.ts --disableConsoleIntercept`.

Objective bots:

- **random** taps any item.
- **surface** picks the item whose spelling stands out (length, word count, first
  or last letters, doubled letters). It checks that spelling doesn't give the misfits away.
- **strong** knows every connection. It checks that every round has exactly one fair answer.

Modelled players: every round carries an authored difficulty (1 everyday,
2 general knowledge, 3 specialist) and a **lure**, the item a first glance
suggests. A player knows a round with the chance below; otherwise they take
the lure half the time and tap one of the other three at random.

| Player | Knows a difficulty 1 / 2 / 3 round |
| --- | --- |
| casual | 85% / 45% / 15% |
| typical | 95% / 70% / 35% |
| keen | 99% / 90% / 65% |

**firstGlance** knows the everyday rounds like a casual player and takes the
lure everywhere else. The ratings and lures are judgement calls. They sit next
to each round in `ANNOTATIONS` so they can be argued with.

Win = at least 4 of 6. Purrfect = 6 of 6.

| Bot | l1 Approachable win / Purrfect | l2 Typical win / Purrfect | l3 Hard win / Purrfect | Daily #2 (reference) | Daily #6 (reference) |
| --- | --- | --- | --- | --- | --- |
| random | 3.6% / 0% | 3.9% / 0% | 3.7% / 0% | 3.8% / 0% | 3.8% / 0% |
| surface (rounds caught) | 1 of 6, loses | 1 of 6, loses | 1 of 6, loses | 2 of 6, loses | 1 of 6, loses |
| firstGlance | 0% / 0% | 0% / 0% | 0% / 0% | 0% / 0% | 0% / 0% |
| casual | 77.4% / 10.7% | 35.5% / 1.2% | 13.6% / 0.1% | 56.8% / 3.6% | 34.6% / 1.4% |
| typical | 96.5% / 37.4% | 73.7% / 8.5% | 45.4% / 2.5% | 88.3% / 18.4% | 75.7% / 10.9% |
| keen | 99.9% / 74.8% | 97.1% / 38.4% | 88.2% / 21.5% | 99.3% / 53.6% | 98.0% / 45.9% |
| strong | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% |

Median rounds caught by casual / typical / keen: Approachable 4 / 5 / 6,
Typical 3 / 4 / 5, Hard 2 / 3 / 5.

Gates the test enforces on every level:

- random wins no more than 5% (the exact binomial is 3.76%);
- surface catches no more than 2 of 6;
- firstGlance wins no more than 10%;
- strong always gets a Purrfect;
- the modelled players spread across at least three Score tiers.

Across the levels it also checks the ramp:

- Approachable: casual wins at least 50%, typical at least 85%.
- Typical: typical wins 50 to 80%, casual at most 45%, keen at least 85%.
- Hard: keen wins at least 60%, typical at most 50%, casual at most 20%.
- Every player catches fewer misfits on each harder level.

The first Hard draft failed the surface gate: Strawberry, Greenland and Alphabet
were the longest or the only 8-letter word in their rounds. Grape, Malta and
Alchemy were swapped for Blueberry, Sri Lanka and Algorithm.

When the levels moved to `content/levels/`, two Approachable rounds had a
second defensible answer, so they were changed. Othello was the only title
character who isn't royalty, so King Lear replaced it. The saxophone, which was
also the lure, was the only instrument that isn't standard in an orchestra, so
Flute replaced it. That kept the "made of metal, still a woodwind" trap.

## How each round was checked

- Exactly one misfit: `parsePuzzle` requires four distinct choices with the
  misfit among them. For each of the other three items, I also tried to find a
  natural shared property of the remaining three that the item lacks, which
  would make it a second valid answer. Rounds that had one were rewritten.
  Examples: Seal (the only one that comes ashore), Brazil (the only republic),
  Bat (the only non-sea creature). Several rounds keep 2-2 splits on purpose as
  red herrings, for example night versus flower paintings, Nordic versus Baltic
  countries, and "berry" in the name.
- Facts are stable classifications, not numbers that change. The word and prime
  rounds are checked in code.

## Answers and sources (spoilers)

| Level | Connection | Misfit | Lure | Source for the facts |
| --- | --- | --- | --- | --- |
| Approachable | Cat breeds | Pekingese | Balinese | Breed registries (CFA, AKC): Siamese, Burmese and Balinese are cat breeds, the Pekingese is a toy dog |
| Approachable | Landlocked countries | Chile | Bolivia | CIA World Factbook: Bolivia, Switzerland and Mongolia have no coastline; Chile has a long Pacific coastline |
| Approachable | Pixar films | Shrek | Up | Studio filmographies: Up (2009), Coco (2017) and Cars (2006) are Pixar; Shrek (2001) is DreamWorks |
| Approachable | Shakespeare tragedies | Henry V | Macbeth | First Folio (1623): Hamlet, Macbeth and King Lear are listed under Tragedies, Henry V under Histories |
| Approachable | Woodwind instruments | Trumpet | Flute | Orchestral convention: clarinet, oboe and flute (even when made of metal) are woodwinds; the trumpet is brass, played by buzzing the lips |
| Approachable | Botanically fruits | Carrot | Tomato | Botany: fruits develop from the flower's ovary and hold seeds; a carrot is a taproot |
| Typical | Amphibians | Lizard | Newt | Zoology: frogs, toads and newts are amphibians; lizards are reptiles |
| Typical | Hide the word CAT | Tactic | Vacation | Checked in `logic.test.ts` |
| Typical | Legumes | Cashew | Peanut | Botany: peanut, lentil and chickpea are in Fabaceae; the cashew is the seed of a drupe (Anacardiaceae) |
| Typical | Countries that use the euro | Denmark | Finland | European Central Bank: euro adopted by Finland (1999), Estonia (2011) and Latvia (2014); Denmark has an opt-out and uses the krone |
| Typical | Paintings by Van Gogh | Water Lilies | The Night Café | Museum catalogues: Sunflowers (1888), The Night Café (1888) and The Starry Night (1889) are Van Gogh; Water Lilies is Monet's series |
| Typical | Prime numbers | 87 | 61 | Checked in `logic.test.ts` (87 = 3 × 29) |
| Hard | Botanical berries | Strawberry | Banana | Botany: banana, kiwifruit and blueberry are true berries; the strawberry is an aggregate accessory fruit |
| Hard | Words from Arabic | Alphabet | Algorithm | Merriam-Webster / Etymonline: alcohol (al-kuḥl), algebra (al-jabr), algorithm (al-Khwārizmī); alphabet from Greek alpha + beta |
| Hard | Bones | Cornea | Stapes | Anatomy: the femur, patella and stapes are bones; the cornea is the transparent front of the eye |
| Hard | Wild cats of the Americas | Caracal | Margay | IUCN Red List ranges: margay, bobcat and puma are American; the caracal ranges over Africa and Asia |
| Hard | Tennis Grand Slam venues | Augusta | Flushing Meadows | ITF Grand Slams: Wimbledon, Roland Garros and the US Open at Flushing Meadows; Augusta National hosts the Masters (golf) |
| Hard | Independent island nations | Greenland | Iceland | UN membership: Sri Lanka, Iceland and Cyprus are sovereign; Greenland is self-governing within the Kingdom of Denmark |

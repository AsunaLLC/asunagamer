# Littermates: sources

Every round is four species whose family tree has the shape
`(((kin, kin), next), outsider)`, so exactly one pair are each other's closest
living relatives. Rounds only use relationships that are uncontested in current
phylogenetics. The rounds are the day's payload in
its day in `content/daily/` (the host hands it to the sandboxed game; the
game itself makes no network requests). The intro demo is in `src/demo-round.ts`.

## How it was checked

1. **Open Tree of Life** synthetic tree (the induced subtree of each round's
   four species, via the public v3 API). `pnpm --filter @purrhaps/game-littermates verify:phylogeny`
   re-runs this check against the shipped data and fails on any other shape.
2. **Wikipedia** taxonomy and clade articles, as a second, readable source.
3. **Peer-reviewed** studies that established each grouping.

A balanced tree `((A,B),(C,D))` has two right answers, so it is never used.
(For example hyena, cat, dog, bear fails: dog and bear are also sisters.)

## Rounds

| # | Level | Littermates | Next | Outsider | Clade |
| - | ----- | ----------- | ---- | -------- | ----- |
| 1 | Warm-up | Human *Homo sapiens* (ott770315) + Chimpanzee *Pan troglodytes* (ott417950) | Gorilla *Gorilla gorilla* (ott417965) | Orangutan *Pongo pygmaeus* (ott770302) | Hominini |
| 2 | Easy | Spotted hyena *Crocuta crocuta* (ott397157) + House cat *Felis catus* (ott563166) | Gray wolf *Canis lupus* (ott247341) | Horse *Equus caballus* (ott1068218) | Feliformia |
| 3 | Tricky | Hippopotamus *Hippopotamus amphibius* (ott510762) + Humpback whale *Megaptera novaeangliae* (ott226198) | Pig *Sus scrofa* (ott730013) | White rhinoceros *Ceratotherium simum* (ott1034198) | Whippomorpha |
| 4 | Hard | Red panda *Ailurus fulgens* (ott872562) + Raccoon *Procyon lotor* (ott348040) | Giant panda *Ailuropoda melanoleuca* (ott872573) | Red fox *Vulpes vulpes* (ott821964) | Musteloidea |
| 5 | Deep cut | Peregrine falcon *Falco peregrinus* (ott786435) + Scarlet macaw *Ara macao* (ott851014) | Golden eagle *Aquila chrysaetos* (ott263127) | Chicken *Gallus gallus* (ott153563) | Australaves |
| 6 | Brutal | Greater flamingo *Phoenicopterus roseus* (ott595567) + Great crested grebe *Podiceps cristatus* (ott92263) | Roseate spoonbill *Platalea ajaja* (ott951123) | Mallard *Anas platyrhynchos* (ott765167) | Mirandornithes |
| Demo | | Bottlenose dolphin *Tursiops truncatus* (ott124230) + Orca *Orcinus orca* (ott124215) | Blue whale *Balaenoptera musculus* (ott226190) | Great white shark *Carcharodon carcharias* (ott554297) | Delphinidae |

Open Tree induced subtrees (checked 2026-12-16):

```
1  (((Human, Chimpanzee), Gorilla), Orangutan)
2  (((Spotted hyena, House cat), Gray wolf), Horse)
3  (((Humpback whale, Hippopotamus), Pig), White rhinoceros)
4  (((Raccoon, Red panda), Giant panda), Red fox)
5  (((Scarlet macaw, Peregrine falcon), Golden eagle), Chicken)
6  (((Great crested grebe, Greater flamingo), Roseate spoonbill), Mallard)
D  (((Bottlenose dolphin, Orca), Blue whale), Great white shark)
```

## Difficulty curve

Each round's decoy is the species that *looks* or *sounds* closest, and the
real relationship gets less well known as the rounds go on:

1. Human and chimp is common knowledge; the gorilla is the lookalike.
2. "Hyenas are closer to cats than dogs" is a popular fact, but the wolf looks right.
3. Whales from hippos is widely taught, but the pig and rhino look like hippo kin.
4. The red panda's name points to the giant panda and its colour to the fox.
5. Falcons and eagles look and hunt alike; their split is a 2008 genomics surprise.
6. Flamingos and spoonbills are both pink long-legged waders, and grebes look like ducks.

## Measured difficulty

`src/difficulty.test.ts` plays the bots in `src/sim.ts` against the real rules
(3 tries per round, 3/2/1 points for a find on try 1/2/3, a win at a score of
60, i.e. 11 of 18 points; a miss says only "not the pair"; today's payload
plus 60 generated puzzles, 20 runs each):

| Bot | Plays like | Win rate | Median score |
| --- | --- | --- | --- |
| random | any untried pair | 5.9% | 33 |
| naive | no biology, the lookalike first | 0.3% | 22 |
| hunches | sure of one littermate every round | 50% | 56 |
| typical | knowledge by round label (see `FAMILIARITY`) | 63% | 61 |
| keen | knows every pair but the last | 100% | 94 |
| strong | knows every tree | 100% (all Purrfect) | 100 |

Every round is played whatever happened before, so the score is the average
of six per-round scores (100, 67, 33 or 0). Knowing the species is the core
mechanic: no biology almost never clears, and being sure of one littermate
per round is worth about 50 points of win rate. Random play clears 5.9% of
the time, inside the 10% the depth bar allows a points game's pass mark.

## References

Open Tree of Life

- Open Tree of Life synthetic tree and taxonomy, API v3: https://api.opentreeoflife.org/v3 (tnrs/match_names, tree_of_life/induced_subtree).
- Hinchliff, C. E. et al. (2015). Synthesis of phylogeny and taxonomy into a comprehensive tree of life. *PNAS* 112(41): 12764–12769.

Wikipedia (English)

- https://en.wikipedia.org/wiki/Hominini
- https://en.wikipedia.org/wiki/Feliformia and https://en.wikipedia.org/wiki/Hyena
- https://en.wikipedia.org/wiki/Whippomorpha
- https://en.wikipedia.org/wiki/Musteloidea and https://en.wikipedia.org/wiki/Red_panda
- https://en.wikipedia.org/wiki/Australaves and https://en.wikipedia.org/wiki/Falconidae
- https://en.wikipedia.org/wiki/Mirandornithes and https://en.wikipedia.org/wiki/Spoonbill
- https://en.wikipedia.org/wiki/Oceanic_dolphin (demo)

Peer-reviewed

- Chimpanzee Sequencing and Analysis Consortium (2005). Initial sequence of the chimpanzee genome and comparison with the human genome. *Nature* 437: 69–87.
- Eizirik, E. et al. (2010). Pattern and timing of diversification of the mammalian order Carnivora inferred from multiple nuclear gene sequences. *Molecular Phylogenetics and Evolution* 56: 49–63.
- Nikaido, M., Rooney, A. P. & Okada, N. (1999). Phylogenetic relationships among cetartiodactyls based on insertions of short and long interspersed elements: hippopotamuses are the closest extant relatives of whales. *PNAS* 96(18): 10261–10266.
- Flynn, J. J. et al. (2000). Whence the red panda? *Molecular Phylogenetics and Evolution* 17(2): 190–199.
- Hackett, S. J. et al. (2008). A phylogenomic study of birds reveals their evolutionary history. *Science* 320: 1763–1768.
- Jarvis, E. D. et al. (2014). Whole-genome analyses resolve early branches in the tree of life of modern birds. *Science* 346: 1320–1331.
- Prum, R. O. et al. (2015). A comprehensive phylogeny of birds (Aves) using targeted next-generation DNA sequencing. *Nature* 526: 569–573.
- Mayr, G. (2004). Morphological evidence for sister group relationship between flamingos (Aves: Phoenicopteridae) and grebes (Podicipedidae). *Zoological Journal of the Linnean Society* 140: 157–169.

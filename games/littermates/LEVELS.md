# Littermates levels

Three levels for the random spin, in `content/levels/littermates.json` (ids `l1`, `l2`, `l3`, easiest first),
played with the current rules: a miss says only "not the pair", every round
has its own 3 tries (3, 2 or 1 points for a find on try 1, 2 or 3), and a
score of 60 (11 of 18 points) wins. None is in the daily queue: they use no daily or demo species, and the
queue's own repeat rule (`findRepeats` on `contentKeys`) finds no reused answer
or line-up, so any of them could be promoted to a real day. `src/levels.test.ts`
checks this, runs `parsePuzzle` on every level, and runs the per-level sims below.

| Level | Spread | Rounds (littermates, then the decoy players reach for) |
| --- | --- | --- |
| Zoo day | Approachable | brown + polar bear (black bear) · zebra + donkey (llama) · rabbit + pika (mouse) · koala + wombat (Tasmanian devil) · manatee + elephant (walrus) · pangolin + meerkat (armadillo) |
| Field trip | Typical | sea otter + badger (seal) · hummingbird + swift (swallow) · crocodile + pigeon (Komodo dragon) · tarsier + macaque (lemur) · horseshoe crab + spider (blue crab) · sea urchin + zebrafish (jellyfish) |
| Deep dig | Hard | mole + hedgehog (golden mole) · kiwi + emu (ostrich) · flying fox + cheetah (flying squirrel) · penguin + albatross (puffin) · sacred lotus + sycamore (water lily) · mushroom + honey bee (oak) |

## Bot simulations

`src/levels.test.ts` plays each level 2,000 times per bot with the real rules
(`progressOf`, `resultOf`) and the bots in `src/sim.ts`. It's committed, so a
change to the rules or the levels can't quietly break these targets.

A miss rules out only its own pair, so a round is won by knowing species. Each
bot knows a round's pair, is sure of one littermate, or knows nothing, decided
before its first pounce. The **typical** bot's knowledge comes from the round's
difficulty label (`FAMILIARITY` in `src/sim.ts`):

| Label | Knows the pair | Sure of one littermate |
| --- | --- | --- |
| Warm-up | 90% | 10% |
| Easy | 70% | 20% |
| Tricky | 40% | 35% |
| Hard | 25% | 35% |
| Deep cut | 10% | 35% |
| Brutal | 5% | 30% |

These are judgement calls, not measurements; playing the levels is the place to
check them.

Win rate (median score), 3 tries per round:

| Bot | Zoo day | Field trip | Deep dig | Daily (for comparison) |
| --- | --- | --- | --- | --- |
| random: any untried pair | 6.5% (33) | 6.6% (33) | 7.4% (33) | 5.9% (33) |
| naive: no biology, the decoy first | 0.1% (22) | 0.1% (22) | 0.1% (22) | 0.3% (22) |
| hunches: sure of one littermate every round | 48% (56) | 49% (56) | 48% (56) | 50% (56) |
| typical: knowledge by label | **95% (83)** | **48% (56)** | **23% (44)** | 63% (61) |
| keen: every pair but the last | 100% (94) | 100% (94) | 100% (94) | 100% (94) |
| strong: knows every tree | 100%, all Purrfect | 100%, all Purrfect | 100%, all Purrfect | 100%, all Purrfect |

Typical player's tiers (Purrfect / Great / Good / Cleared / Knocked off, % of runs):
Zoo day 7 / 44 / 44 / 0 / 5, Field trip 0 / 5 / 43 / 0 / 52, Deep dig 0 / 2 / 22 / 0 / 77.
(Cleared never shows: a win needs a score of 60, which is already Good.)

Every level passes the daily depth gates: random ≤ 10% (the points-game pass
bar), naive ≤ 40% with a median under 60, no biology at least 25 points
below strong, a one-littermate hunch worth at least 25 points, strong always
Purrfect with two tries to spare in every round, and at least three Score
tiers between the bots. The levels also get harder in order for the typical
bot (by more than 15 points each).

## Sources

Every round is a four-species tree of the shape `(((kin, kin), next), outsider)`,
so exactly one pair is right, and only uses uncontested relationships (for
example, the sea urchin round relies on Bilateria, not on the debated
monophyly of deuterostomes). `pnpm --filter @purrhaps/game-littermates verify:phylogeny`
checks every level against the Open Tree of Life synthetic tree (checked
2026-12-16, all 18 rounds OK). Open Tree ids, in tree order:

| Round | Clade | Species (ott id) |
| --- | --- | --- |
| Zoo day 1 | Brown bear lineage | *Ursus arctos* 872567, *U. maritimus* 10732, *U. americanus* 872577, *Gulo gulo* 178247 |
| Zoo day 2 | Equus | *Equus quagga* 124776, *E. asinus* 1068202, *Tapirus indicus* 93318, *Lama glama* 986973 |
| Zoo day 3 | Lagomorpha | *Oryctolagus cuniculus* 864596, *Ochotona princeps* 644261, *Mus musculus* 542509, *Cervus elaphus* 936014 |
| Zoo day 4 | Vombatiformes | *Phascolarctos cinereus* 327624, *Vombatus ursinus* 835328, *Macropus giganteus* 597239, *Sarcophilus harrisii* 948469 |
| Zoo day 5 | Paenungulata | *Trichechus manatus* 226178, *Loxodonta africana* 541936, *Odobenus rosmarus* 749644, *Didelphis virginiana* 919171 |
| Zoo day 6 | Ferae | *Manis pentadactyla* 588292, *Suricata suricatta* 803645, *Dasypus novemcinctus* 796672, *Tachyglossus aculeatus* 16038 |
| Field trip 1 | Mustelidae | *Enhydra lutris* 949676, *Meles meles* 923113, *Phoca vitulina* 698422, *Sciurus carolinensis* 410925 |
| Field trip 2 | Apodiformes | *Archilochus colubris* 759410, *Apus apus* 609788, *Hirundo rustica* 1040135, *Meleagris gallopavo* 446482 |
| Field trip 3 | Archosauria | *Crocodylus niloticus* 35864, *Columba livia* 938416, *Varanus komodoensis* 1091028, *Lithobates catesbeianus* 14688 |
| Field trip 4 | Haplorhini | *Carlito syrichta* 339031, *Macaca mulatta* 689650, *Lemur catta* 913930, *Rattus norvegicus* 271555 |
| Field trip 5 | Chelicerata | *Limulus polyphemus* 511973, *Araneus diadematus* 725241, *Callinectes sapidus* 182906, *Helix pomatia* 349693 |
| Field trip 6 | Bilateria | *Strongylocentrotus purpuratus* 564702, *Danio rerio* 1005914, *Aurelia aurita* 404481, *Euplectella aspergillum* 164229 |
| Deep dig 1 | Eulipotyphla | *Talpa europaea* 222362, *Erinaceus europaeus* 796660, *Chrysochloris asiatica* 1094517, *Notoryctes typhlops* 306795 |
| Deep dig 2 | Novaeratitae | *Apteryx mantelli* 748998, *Dromaius novaehollandiae* 829513, *Struthio camelus* 647692, *Bubo scandiacus* 514178 |
| Deep dig 3 | Laurasiatheria | *Pteropus vampyrus* 448935, *Acinonyx jubatus* 752759, *Glaucomys volans* 659102, *Petaurus breviceps* 423936 |
| Deep dig 4 | Austrodyptornithes | *Aptenodytes forsteri* 494370, *Diomedea exulans* 71459, *Gavia immer* 1057518, *Fratercula arctica* 864865 |
| Deep dig 5 | Proteales | *Nelumbo nucifera* 532288, *Platanus occidentalis* 62543, *Nymphaea alba* 1081719, *Pinus sylvestris* 568619 |
| Deep dig 6 | Opisthokonta | *Agaricus bisporus* 564405, *Apis mellifera* 461645, *Quercus robur* 239659, *Bacillus subtilis* 1084928 |

Two swaps came out of the check: the barn owl (*Tyto alba*) is a broken taxon
in the synthetic tree, so Field trip 3 uses the rock pigeon. And *Escherichia
coli* has the same problem, so Deep dig 6 uses *Bacillus subtilis*.

Wikipedia (English), as a second, readable source: Polar bear, Equus (genus),
Pika, Vombatiformes, Paenungulata, Ferae, Sea otter, Apodiformes, Archosaur,
Tarsier, Horseshoe crab, Bilateria, Eulipotyphla, Golden mole, Marsupial mole,
Palaeognathae, Laurasiatheria, Austrodyptornithes, Nelumbo nucifera,
Opisthokont.

Peer-reviewed, for the less familiar rounds:

- Liu, S. et al. (2014). Population genomics reveal recent speciation and rapid evolutionary adaptation in polar bears. *Cell* 157: 785–794.
- Murphy, W. J. et al. (2001). Resolution of the early placental mammal radiation using Bayesian phylogenetics. *Science* 294: 2348–2351 (Afrotheria, Laurasiatheria, Glires).
- Meredith, R. W. et al. (2011). Impacts of the Cretaceous Terrestrial Revolution and KPg extinction on mammal diversification. *Science* 334: 521–524 (Ferae, Paenungulata, Eulipotyphla).
- Springer, M. S. et al. (1997). Endemic African mammals shake the phylogenetic tree. *Nature* 388: 61–64 (golden moles in Afrotheria).
- Mitchell, K. J. et al. (2014). Ancient DNA reveals elephant birds and kiwi are sister taxa and clarifies ratite bird evolution. *Science* 344: 898–900; Yonezawa, T. et al. (2017). Phylogenomics and morphology of extinct paleognaths. *Current Biology* 27: 68–77 (Novaeratitae).
- Jarvis, E. D. et al. (2014). Whole-genome analyses resolve early branches in the tree of life of modern birds. *Science* 346: 1320–1331 (Austrodyptornithes, Apodiformes).
- Green, R. E. et al. (2014). Three crocodilian genomes reveal ancestral patterns of evolution among archosaurs. *Science* 346: 1254449.
- Angiosperm Phylogeny Group (2016). APG IV. *Botanical Journal of the Linnean Society* 181: 1–20 (Proteales: *Nelumbo* with *Platanus*).
- Baldauf, S. L. & Palmer, J. D. (1993). Animals and fungi are each other's closest relatives. *PNAS* 90: 11558–11562 (Opisthokonta).

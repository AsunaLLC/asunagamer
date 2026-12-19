/**
 * Mewphabet puzzle generator: a helper for writing payloads, not part of the game.
 *
 *   pnpm --filter @purrhaps/game-mewphabet generate -- --enable enable1.txt --common common.txt [--count 60] [--seed 1] [--top 6000]
 *
 * `--letters abcdefg` fixes the letter set (the order is still random).
 * `--enable` is the ENABLE word list (public domain) and `--common` any frequency-ordered English word list,
 * used only to prefer familiar words. Neither file is part of the repo: every word a puzzle uses is written into
 * its payload. Prints one JSON puzzle per line that pass `puzzleProblem` and the difficulty filters below, with their bot
 * numbers, so a writer can pick from them (and check every word by eye: the lists contain odd words).
 */
import fs from "node:fs";
import { boundaryChains, compareIn, directPairs, NEW_WORDS, type Puzzle, puzzleProblem, relation } from "../src/logic";
import { abcBot, atLeast, meanRight, naiveBot, rate, rng, tally, typicalBot } from "../src/sim";

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i === -1 ? fallback : process.argv[i + 1];
  if (v === undefined) throw new Error(`missing --${name}`);
  return v;
}

const enable = new Set(fs.readFileSync(arg("enable"), "utf8").split(/\s+/).filter(Boolean));
const top = Number(arg("top", "6000"));
/** Abbreviations, names and oddities that pass ENABLE but read badly on a page of "real words". */
const BLOCK = new Set(
  "psi dui pac tel mas dis ala rep eau cos jesse jill cole ruth tee ted tim tom tin sen ser lat lev mil nos pes ins ids ads abs eds els ems ens ers ess hes mus nus pis sis tis uts ute oes ons ors pas pis bis dah dal dei del dev dex dib dif dit dol dom dor dos dui ecu edh eme emu ern eta fas gal gan gid gie gin goa gor hao het hic hin hon ido iso kat kea kep kin kir kis lac lar lea lei leu lez lis loo lun mae mel mho mig mim mir mis moc mol mos mot nae nag nim nom nth oca ode ods oke ola oot ope ora ort ova pec ped pht pia pic pir poi pol pom pom pst rad ras reb rec reg rei rem res ret rho ria rin roc rom sab sal sei sel sha sib sim soc sol som sou suq tad tae tao tas tav tec tet tho tod tor tsk ulu uni uns upo urb uta vas vav vin wat wis xis yag yah yar yen yeh yod yon zas"
    .split(" "),
);
const names = new Set(
  (() => {
    try {
      return fs.readFileSync("/usr/share/dict/propernames", "utf8").toLowerCase().split(/\s+/);
    } catch {
      return [];
    }
  })(),
);
const common = fs
  .readFileSync(arg("common"), "utf8")
  .split(/\s+/)
  .filter((w) => /^[a-z]{3,7}$/.test(w) && enable.has(w) && !BLOCK.has(w) && !names.has(w))
  .slice(0, top);
const count = Number(arg("count", "60"));
const maxTypical = Number(arg("max-typical", "0.7"));
const r = rng(Number(arg("seed", "1")));
const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Letter sets: the distinct letters of a familiar 6-7 letter word, topped up to 7-9 with common letters. */
const fixedLetters = process.argv.includes("--letters") ? arg("letters") : null;
function letterSet(): string {
  if (fixedLetters) return shuffle([...fixedLetters]).join("");
  const seedWord = pick(common.filter((w) => w.length >= 6 && new Set(w).size >= 6));
  const set = new Set(seedWord);
  const extra = "etaoinsrhldcump";
  const size = 7 + Math.floor(r() * 3);
  while (set.size < size) set.add(pick([...extra]));
  return shuffle([...set]).join("");
}

/** How many letter pairs disagree with A to Z: Mewtex's alphabet should scramble most of them. */
function abcAgreement(letters: string): number {
  let agree = 0;
  let all = 0;
  for (let i = 0; i < letters.length; i++)
    for (let j = i + 1; j < letters.length; j++) {
      all++;
      if (letters[i]! < letters[j]!) agree++;
    }
  return agree / all;
}

const out: { puzzle: Puzzle; stats: Record<string, number> }[] = [];
const seen = new Set<string>();
let attempts = 0;
while (out.length < count && attempts < 400000) {
  attempts++;
  const letters = letterSet();
  if (abcAgreement(letters) > 0.45) continue;
  const pool = shuffle(common.filter((w) => [...w].every((c) => letters.includes(c))));
  if (pool.length < 20) continue;
  const size = 9 + Math.floor(r() * 3);
  const dict: string[] = [];
  for (const w of pool) {
    if (dict.length === size) break;
    if (dict.some((d) => d.startsWith(w) || w.startsWith(d))) continue;
    dict.push(w);
  }
  if (dict.length < size) continue;
  dict.sort((a, b) => compareIn(letters, a, b));
  const pairs = directPairs(dict);
  // Candidates: words the page fully decides, grouped by gap.
  const byGap = new Map<number, string[]>();
  for (const w of pool) {
    if (dict.includes(w) || dict.some((d) => d.startsWith(w) || w.startsWith(d))) continue;
    if (dict.some((d) => relation(pairs, w, d).rel === "unknown")) continue;
    const g = dict.filter((d) => compareIn(letters, d, w) < 0).length;
    byGap.set(g, [...(byGap.get(g) ?? []), w]);
  }
  if (byGap.size < NEW_WORDS) continue;
  // Prefer words whose gap needs the longest chains, so the puzzle isn't read straight off neighbouring rows.
  const probe: Puzzle = { letters, dictionary: dict, newWords: [] };
  const need = (w: string) => boundaryChains(probe, w).reduce((s, c) => s + (c >= 2 ? c : 0), 0) + r();
  const best = [...byGap.entries()].map(([g, ws]) => {
    const w = ws.reduce((x, y) => (need(y) > need(x) ? y : x));
    return { g, w, need: need(w) };
  });
  best.sort((x, y) => y.need - x.need);
  const newWords = shuffle(best.slice(0, NEW_WORDS + Math.floor(r() * 2))).slice(0, NEW_WORDS).map((x) => x.w);
  if (newWords.some((a) => newWords.some((b) => a !== b && b.startsWith(a)))) continue;
  const puzzle: Puzzle = { letters, dictionary: dict, newWords };
  if (puzzleProblem(puzzle) !== null) continue;
  const key = [...newWords].sort().join();
  if (seen.has(key)) continue;
  const chains = newWords.map((w) => Math.max(...boundaryChains(puzzle, w)));
  const chained = chains.filter((c) => c >= 2).length;
  if (chained < 3) continue;
  const naive = tally(naiveBot, [puzzle], 200, attempts);
  const typical = tally(typicalBot, [puzzle], 300, attempts + 1);
  const abc = tally(abcBot, [puzzle], 100, attempts + 2);
  const stats = {
    /** Three or more filed right (the old pass line, still the content bar). */
    naiveThree: atLeast(naive, 3),
    typicalThree: atLeast(typical, 3),
    typicalPerfect: rate(typical.perfect, typical.runs),
    abcMeanRight: meanRight(abc),
    chained,
  };
  if (stats.abcMeanRight > 1.5 || stats.naiveThree > 0.35 || stats.typicalThree < 0.3 || stats.typicalThree > maxTypical) continue;
  seen.add(key);
  out.push({ puzzle, stats });
  process.stdout.write(JSON.stringify({ puzzle, stats }) + "\n");
}
process.stderr.write(`${out.length} puzzles from ${attempts} attempts\n`);

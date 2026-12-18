/**
 * Build Deep Scratch's three levels (random spin) from data/levels-snapshot.json
 * (see fetch-levels.ts) and data/snapshot.json (the daily's country list),
 * and write content/levels/deep-scratch.json:
 *
 *   1. Approachable: Shakespeare's plays. Everyone knows a few; the histories
 *      and late collaborations are the deep cuts.
 *   2. Typical: landlocked countries. Easy to name some, with real traps
 *      (Bosnia, DR Congo and Jordan all touch the sea).
 *   3. Hard: countries bordering China by land. Only 14 answers, and the
 *      tempting wrong ones (Thailand, Bangladesh, Uzbekistan) cost paws.
 *
 * Ids are stable (content/README.md): a rewritten level needs a new id.
 *
 * Usage: pnpm --filter @purrhaps/game-deep-scratch build-levels
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isValidPuzzle, pointsTable, type Puzzle } from "../src/logic";
import { keyOf } from "../src/match";
import { countryEntries, displayName, type Entry, keepAlias, periodOf, resolveEntries } from "./entries";
import type { Snapshot } from "./fetch-snapshot";
import type { LevelsSnapshot, Work } from "./fetch-levels";

const here = dirname(fileURLToPath(import.meta.url));
const PICKS = 5;

/** Short forms players type for each play. */
const PLAY_EXTRA: Record<string, string[]> = {
  Macbeth: ["The Scottish Play"],
  "A Midsummer Night's Dream": ["Midsummer Night's Dream", "Midsummer"],
  "King Lear": ["Lear"],
  "Twelfth Night": ["12th Night", "What You Will"],
  "Much Ado About Nothing": ["Much Ado"],
  "Richard III": ["Richard 3", "Richard the Third"],
  "Richard II": ["Richard 2", "Richard the Second"],
  "Henry V": ["Henry 5", "Henry the Fifth"],
  "Henry IV, Part 1": ["1 Henry IV", "Henry 4 Part 1", "Henry IV Part One", "Henry the Fourth Part 1"],
  "Henry IV, Part 2": ["2 Henry IV", "Henry 4 Part 2", "Henry IV Part Two", "Henry the Fourth Part 2"],
  "Henry VI, Part 1": ["1 Henry VI", "Henry 6 Part 1", "Henry VI Part One", "Henry the Sixth Part 1"],
  "Henry VI, Part 2": ["2 Henry VI", "Henry 6 Part 2", "Henry VI Part Two", "Henry the Sixth Part 2"],
  "Henry VI, Part 3": ["3 Henry VI", "Henry 6 Part 3", "Henry VI Part Three", "Henry the Sixth Part 3"],
  "Henry VIII": ["Henry 8", "Henry the Eighth", "All Is True"],
  "Titus Andronicus": ["Titus"],
  "Timon of Athens": ["Timon"],
  "Troilus and Cressida": ["Troilus"],
  "Pericles, Prince of Tyre": ["Pericles"],
  "The Two Gentlemen of Verona": ["Two Gentlemen"],
  "Love's Labour's Lost": ["Love's Labor's Lost"],
  "All's Well That Ends Well": ["All's Well"],
  "The Merry Wives of Windsor": ["Merry Wives"],
};

const TRAP_EXTRA: Record<string, string[]> = {
  "The Tragical History of Doctor Faustus": ["Doctor Faustus", "Dr Faustus", "Faustus"],
  Tamburlaine: ["Tamburlaine the Great"],
  Faust: ["Goethe's Faust"],
};

/** Names that need a nudge rather than a paw. */
const POINTERS: Entry[] = [
  { name: "Henry IV", aliases: ["Henry 4", "Henry the Fourth"], rank: 2, note: "comes in two parts: name Part 1 or Part 2" },
  { name: "Henry VI", aliases: ["Henry 6", "Henry the Sixth"], rank: 2, note: "comes in three parts: name Part 1, 2 or 3" },
];

function workEntry(w: Work, rank: Entry["rank"], extra: Record<string, string[]>, fields: Partial<Entry>): Entry {
  return { name: w.label, aliases: [...w.aliases.filter(keepAlias), ...(extra[w.label] ?? [])], rank, ...fields };
}

/** One entry per title: "Electra is by Sophocles, and another by Euripides". */
function mergeSameTitles(works: Work[]): Work[] {
  const byKey = new Map<string, Work>();
  for (const w of works) {
    const held = byKey.get(keyOf(w.label));
    if (!held) byKey.set(keyOf(w.label), { ...w });
    else {
      held.aliases = [...new Set([...held.aliases, ...w.aliases])].sort();
      held.note = `${held.note}, and another ${w.note!.replace(/^is /, "")}`;
    }
  }
  return [...byKey.values()];
}

function shakespeare(pt: LevelsSnapshot): Puzzle {
  const pointerKeys = new Set(POINTERS.flatMap((p) => [p.name, ...p.aliases].map(keyOf)));
  const entries: Entry[] = [
    ...pt.plays.map((w) => workEntry(w, 0, PLAY_EXTRA, { views: w.views! })),
    ...mergeSameTitles(pt.traps).map((w) => workEntry(w, 1, TRAP_EXTRA, { note: w.note! })),
    ...pt.poems.map((w) => workEntry(w, 2, { "Shakespeare's sonnets": ["Sonnets"] }, { note: "is a Shakespeare poem, not a play" })),
    ...pt.apocrypha.map((w) => workEntry(w, 2, {}, { note: "isn't one of the usual 38 plays" })),
    ...POINTERS,
  ];
  for (const name of [...Object.keys(PLAY_EXTRA), ...Object.keys(TRAP_EXTRA)]) {
    if (!entries.some((e) => e.name === name)) throw new Error(`Extra aliases for unknown work "${name}"`);
  }
  // A pointer must never be shadowed by a wrong answer of the same name.
  for (const e of entries) if (e.rank === 1) e.aliases = e.aliases.filter((a) => !pointerKeys.has(keyOf(a)));
  return level(entries, {
    prompt: "Plays by William Shakespeare",
    detail: "The usual canon of 38",
    deepCuts: 10,
    source: "List: the 38-play canon, with titles from Wikidata.",
  }, pt);
}

function countries(
  pt: LevelsSnapshot,
  snapshot: Snapshot,
  names: string[],
  opts: Pick<Puzzle, "prompt" | "detail" | "deepCuts" | "source"> & {
    wrong: (name: string) => { note: string; costly: boolean };
    other: (name: string) => string;
    /** Names to take away from their place and turn into free nudges instead. */
    nudges?: Entry[];
  },
): Puzzle {
  const keys = new Set(names.map(keyOf));
  const views = new Map<string, number>();
  for (const m of snapshot.members) {
    if (![displayName(m), m.label, ...m.aliases].some((t) => keys.has(keyOf(t)))) continue;
    const monthly = pt.countryViews[m.article];
    if (!monthly) throw new Error(`${m.label}: missing pageviews`);
    views.set(displayName(m), monthly.reduce((a, b) => a + b, 0));
  }
  const entries = countryEntries(snapshot, {
    views,
    wrongNote: opts.wrong,
    otherNote: (o) => opts.other(displayName(o)),
  });
  const nudgeKeys = new Set((opts.nudges ?? []).flatMap((n) => [n.name, ...n.aliases].map(keyOf)));
  for (const e of entries) e.aliases = e.aliases.filter((a) => !nudgeKeys.has(keyOf(a)));
  return level([...entries, ...(opts.nudges ?? [])], opts, pt);
}

function level(entries: Entry[], meta: Pick<Puzzle, "prompt" | "detail" | "deepCuts" | "source">, pt: LevelsSnapshot): Puzzle {
  const { answers, others, keys, clashes } = resolveEntries(entries);
  const puzzle: Puzzle = { ...meta, picks: PICKS, period: periodOf(pt.window), answers, others };
  if (!isValidPuzzle(puzzle)) throw new Error(`${meta.prompt}: invalid puzzle`);
  const points = pointsTable(puzzle);
  console.log(`\n${meta.prompt}: ${answers.length} answers, ${others.length} others, ${keys} keys`);
  const rows = answers.map((a, n) => ({ a, p: points[n]! })).sort((x, y) => y.a.views - x.a.views);
  for (const { a, p } of rows) console.log(`${String(p).padStart(3)}  ${String(a.views).padStart(9)}  ${a.name}`);
  if (clashes.length) console.log(`Shared names resolved:\n  ${clashes.join("\n  ")}`);
  return puzzle;
}

function main() {
  const pt = JSON.parse(readFileSync(join(here, "../data/levels-snapshot.json"), "utf8")) as LevelsSnapshot;
  const snapshot = JSON.parse(readFileSync(join(here, "../data/snapshot.json"), "utf8")) as Snapshot;

  const landlockedOthers = new Set(pt.landlocked.names.map(keyOf));
  const landlocked = countries(pt, snapshot, pt.landlocked.names, {
    prompt: "Landlocked countries",
    detail: "UN member states; the Caspian counts as a lake",
    deepCuts: 8,
    source: "List from Wikipedia's Landlocked country article.",
    wrong: () => ({ note: "reaches the sea", costly: true }),
    other: (name) =>
      landlockedOthers.has(keyOf(name)) || name === "Vatican City" ? "is landlocked, but isn't a UN member state" : "isn't a UN member state",
  });

  const SEA_ONLY = new Set(["Japan", "South Korea"]);
  const china = countries(pt, snapshot, pt.chinaBorders.names, {
    prompt: "Countries that border China",
    detail: "Land borders, UN member states only",
    deepCuts: 5,
    source: "List from Wikipedia's Borders of China article.",
    wrong: (name) =>
      name === "China"
        ? { note: "is China itself", costly: false }
        : { note: SEA_ONLY.has(name) ? "only shares a sea border with China" : "doesn't border China by land", costly: true },
    other: (name) => (name === "Hong Kong" || name === "Macau" ? "is part of China" : "isn't a UN member state"),
    nudges: [{ name: "Korea", aliases: [], rank: 2, note: "is two countries: name North or South" }],
  });

  const levels = [
    { id: "l1", name: "Approachable: Shakespeare's plays", puzzle: shakespeare(pt) },
    { id: "l2", name: "Typical: Landlocked countries", puzzle: landlocked },
    { id: "l3", name: "Hard: Countries that border China", puzzle: china },
  ];
  const file = join(here, "../../../content/levels/deep-scratch.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ game: "deep-scratch", levels }, null, 2) + "\n");
  console.log(`\nWrote ${file}`);
}

main();

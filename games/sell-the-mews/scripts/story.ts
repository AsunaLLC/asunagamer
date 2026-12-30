/**
 * Authoring tool: turn a Quandl WIKI Prices CSV and a list of candidate
 * headlines into a Sell the Mews puzzle that passes the quality gate.
 *
 *   pnpm --filter @purrhaps/game-sell-the-mews story --csv WIKI-AAPL.csv --company Apple \
 *     --from 2007-01 --months 36 --headlines candidates.json [--shortlist 40] [--out puzzle.json]
 *
 * The CSV is WIKI's per-ticker file (Date, Close, Split Ratio, ...). Prices are
 * month-end closes, split-adjusted to the story's last month, in cents.
 * `candidates.json` is `{ "chapters": [[{ month, text, tone, source, keep? }]] }`
 * with up to eight candidates a chapter (several may share a month; a selection
 * takes at most one per month); `keep: true` forces one in. The tool
 * tries chapter selections of five, keeps those that pass `qualityProblems`,
 * then plays the typical-player bot on the lowest-chance ones and prints the
 * selection it clears most often (ties: lower chance line).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { typicalBot, winRate } from "../src/bots";
import { qualityProblems } from "../src/content";
import { analyse, type Headline, MAX_HEADLINES, puzzleProblem, type Puzzle } from "../src/logic";
import { seeded } from "@purrhaps/play/shuffle";

const { values } = parseArgs({
  options: {
    csv: { type: "string" },
    company: { type: "string" },
    from: { type: "string" },
    months: { type: "string", default: "36" },
    headlines: { type: "string" },
    shortlist: { type: "string", default: "40" },
    "per-chapter": { type: "string", default: "3-4" },
    out: { type: "string" },
    source: { type: "string", default: "Month-end closing prices from US fund holdings reports (SEC Form N-PORT)" },
  },
});
if (!values.csv || !values.company || !values.from || !values.headlines) {
  throw new Error("usage: story --csv FILE --company NAME --from YYYY-MM --months N --headlines FILE");
}

const lines = readFileSync(values.csv, "utf8").trim().split("\n");
const head = lines[0]!.split(",");
const col = (name: string) => head.indexOf(name);
const rows = lines
  .slice(1)
  .map((l) => l.split(","))
  .map((c) => ({ date: c[col("Date")]!, close: Number(c[col("Close")]), split: Number(c[col("Split Ratio")] ?? 1) }))
  .sort((a, b) => a.date.localeCompare(b.date));

const count = Number(values.months);
const monthEnd = new Map<string, number>();
for (const r of rows) monthEnd.set(r.date.slice(0, 7), r.close);
const months: string[] = [];
for (let [y, m] = values.from.split("-").map(Number) as [number, number]; months.length < count; m === 12 ? (y++, (m = 1)) : m++) {
  months.push(`${y}-${String(m).padStart(2, "0")}`);
}
const last = months.at(-1)!;
const close = months.map((m) => {
  const raw = monthEnd.get(m);
  if (raw === undefined) throw new Error(`no price for ${m}`);
  // Divide by every split after this month, up to the story's end.
  const later = rows.filter((r) => r.split !== 1 && r.date.slice(0, 7) > m && r.date.slice(0, 7) <= last);
  return Math.round((raw / later.reduce((n, r) => n * r.split, 1)) * 100) / 100;
});

type Candidate = Headline & { keep?: boolean; famous?: boolean };
const candidates = (JSON.parse(readFileSync(values.headlines, "utf8")) as { chapters: Candidate[][] }).chapters;

function choose<T>(xs: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (xs.length < k) return [];
  const [first, ...rest] = xs as [T, ...T[]];
  return [...choose(rest, k - 1).map((s) => [first, ...s]), ...choose(rest, k)];
}

const [fewest, most] = values["per-chapter"].split("-").map(Number) as [number, number?];
const options = candidates.map((list) => {
  const keep = list.filter((h) => h.keep);
  const rest = list.filter((h) => !h.keep);
  const sizes: number[] = [];
  for (let n = fewest; n <= (most ?? fewest); n++) if (n <= MAX_HEADLINES && n <= list.length) sizes.push(n - keep.length);
  return sizes.flatMap((k) =>
    choose(rest, k)
      .filter((s) => new Set([...keep, ...s].map((h) => h.month)).size === keep.length + s.length)
      .map((s) =>
      [...keep, ...s]
        .sort((a, b) => a.month.localeCompare(b.month))
        .map((h) => ({ month: h.month, text: h.text, tone: h.tone, source: h.source, ...(h.date ? { date: h.date } : {}), ...(h.famous ? { famous: true } : {}) })),
    ),
  );
});

const passing: { puzzle: Puzzle; chance: number }[] = [];
for (const a of options[0]!)
  for (const b of options[1]!)
    for (const c of options[2]!) {
      const puzzle: Puzzle = { company: values.company, months, close, chapters: [a, b, c], priceSource: values.source, rules: 2 };
      const problem = puzzleProblem(puzzle);
      if (problem) throw new Error(problem);
      if (qualityProblems(puzzle).length === 0) passing.push({ puzzle, chance: analyse(puzzle).chancePercent });
    }

const total = options.reduce((n, o) => n * o.length, 1);
console.error(`${passing.length} of ${total} selections pass the quality gate`);
if (passing.length === 0) {
  // Show the nearest misses: the selections with the fewest problems.
  const near: { problems: string[]; chapters: string }[] = [];
  for (const a of options[0]!)
    for (const b of options[1]!)
      for (const c of options[2]!) {
        const puzzle: Puzzle = { company: values.company, months, close, chapters: [a, b, c], priceSource: values.source, rules: 2 };
        near.push({ problems: qualityProblems(puzzle), chapters: [a, b, c].map((ch) => ch.map((h) => h.month.slice(2)).join(" ")).join(" | ") });
      }
  near.sort((x, y) => x.problems.length - y.problems.length);
  for (const n of near.slice(0, 5)) console.error(`${n.chapters}\n  ${n.problems.join("\n  ")}`);
  process.exit(1);
}
// Most well-remembered headlines first (candidates marked "famous"), then the lowest chance line.
const famous = (p: Puzzle) => p.chapters.flat().filter((h) => (h as Candidate).famous).length;
passing.sort((a, b) => famous(b.puzzle) - famous(a.puzzle) || a.chance - b.chance);
const shortlist = passing.slice(0, Number(values.shortlist)).map((x) => ({ ...x, typical: winRate(x.puzzle, typicalBot, 200, seeded(5)) }));
shortlist.sort((a, b) => famous(b.puzzle) - famous(a.puzzle) || b.typical - a.typical || a.chance - b.chance);
const chosen = shortlist[0]!;
console.error(`typical player clears ${Math.round(chosen.typical * 100)}% of runs; ${famous(chosen.puzzle)} well-remembered headline(s)`);
const a = analyse(chosen.puzzle);
console.error(`chance ${a.chancePercent}% · good ${a.goodPercent}% · hold ${a.holdPercent}% · best x${(a.best / 100).toFixed(2)} at ${a.bestPlan.map((m) => months[m]).join(", ")}`);
for (const h of chosen.puzzle.chapters.flat()) delete (h as Candidate).famous;
const json = JSON.stringify(chosen.puzzle, null, 2);
if (values.out) writeFileSync(values.out, `${json}\n`);
else console.log(json);

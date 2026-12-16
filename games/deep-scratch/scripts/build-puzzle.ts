/**
 * Build today's Deep Scratch payload from data/snapshot.json (see
 * fetch-snapshot.ts) plus the small curation below. Writes data/puzzle.json
 * and the queue entry content/daily/deep-scratch.json, keeping its `queued`
 * timestamp once set (it decides the game's day; see content/README.md).
 * Never rebuild after the day has been published.
 *
 * Usage: pnpm --filter @purrhaps/game-deep-scratch build-puzzle
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Answer, type Other, type Puzzle, isValidPuzzle, pointsTable } from "../src/logic";
import { keyOf } from "../src/match";
import type { Snapshot, SnapshotPlace } from "./fetch-snapshot";

const here = dirname(fileURLToPath(import.meta.url));

const PROMPT = "Countries that drive on the left";
const DETAIL = "UN member states only";
const PICKS = 5;
const DEEP_CUTS = 10;

/** Wikidata items that would shadow a member (the island of Cyprus, Denmark proper). */
const SKIP = new Set(["Q644636", "Q35"]);

/** Friendlier names than the Wikidata labels. */
const DISPLAY: Record<string, string> = {
  "Kingdom of Denmark": "Denmark",
  "Kingdom of the Netherlands": "Netherlands",
  "People's Republic of China": "China",
  "Federated States of Micronesia": "Micronesia",
  "Saint-Martin": "Saint Martin (French part)",
};

/** Common names, short forms, old names and parts players will type. */
const EXTRA: Record<string, string[]> = {
  "United Kingdom": ["UK", "U.K.", "Britain", "GB", "England", "Scotland", "Wales", "Northern Ireland"],
  Ireland: ["Eire", "Éire"],
  Eswatini: ["Swaziland"],
  "Sri Lanka": ["Ceylon"],
  Thailand: ["Siam"],
  "Trinidad and Tobago": ["Trinidad", "Tobago"],
  "Antigua and Barbuda": ["Antigua", "Barbuda"],
  "Saint Kitts and Nevis": ["Saint Kitts", "Nevis", "Saint Christopher"],
  "Saint Vincent and the Grenadines": ["Saint Vincent", "SVG", "Grenadines"],
  "Papua New Guinea": ["PNG", "New Guinea", "Papua"],
  "Timor-Leste": ["Timor"],
  Samoa: ["Western Samoa"],
  "Solomon Islands": ["Solomons"],
  Brunei: ["Brunei Darussalam"],
  Suriname: ["Surinam", "Dutch Guiana"],
  Guyana: ["British Guiana"],
  "New Zealand": ["NZ", "Aotearoa"],
  India: ["Bharat"],
  Japan: ["Nippon", "Nihon"],
  "South Africa": ["RSA"],
  Tuvalu: ["Ellice Islands"],
  "United States": ["USA", "US", "America"],
  Myanmar: ["Burma"],
  Netherlands: ["Holland"],
  Turkey: ["Türkiye"],
  Micronesia: ["FSM"],
  "Republic of the Congo": ["Congo", "Congo-Brazzaville"],
  "Democratic Republic of the Congo": ["Congo-Kinshasa", "Zaire"],
  "South Korea": ["Korea"],
  "Czech Republic": ["Czechia"],
  "North Macedonia": ["Macedonia"],
  "Cape Verde": ["Cabo Verde"],
  "São Tomé and Príncipe": ["Sao Tome"],
  Iran: ["Persia"],
  "Bosnia and Herzegovina": ["Bosnia"],
  "Saudi Arabia": ["Saudi"],
  "United Arab Emirates": ["UAE", "Emirates"],
  Vietnam: ["Viet Nam"],
  "Vatican City": ["Vatican"],
  Macau: ["Macao"],
};

const LATIN = /^[\p{Script=Latin}\s.'’&(),-]+$/u;

/** Drop Wikidata aliases nobody types: short codes, other scripts, flags, IDs, long official forms. */
function keepAlias(alias: string): boolean {
  return LATIN.test(alias) && !/ISO|\//.test(alias) && keyOf(alias).length > 3 && alias.length <= 45;
}

interface Entry {
  name: string;
  aliases: string[];
  /** 0 answers, 1 wrong answers, 2 recognized but not counted: lower wins a shared key. */
  rank: 0 | 1 | 2;
  views?: number;
  note?: string;
}

function entryFor(place: SnapshotPlace, rank: Entry["rank"], extra: Partial<Entry> = {}): Entry {
  const name = DISPLAY[place.label] ?? place.label;
  const aliases = [place.label, ...place.aliases.filter(keepAlias), ...(EXTRA[name] ?? [])];
  return { name, aliases, rank, ...extra };
}

function main() {
  const snapshot = JSON.parse(readFileSync(join(here, "../data/snapshot.json"), "utf8")) as Snapshot;

  const entries: Entry[] = [];
  for (const m of snapshot.members) {
    if (m.side === "left") {
      if (m.views === undefined) throw new Error(`${m.label}: missing pageviews`);
      entries.push(entryFor(m, 0, { views: m.views }));
    } else {
      entries.push(entryFor(m, 1, { note: "drives on the right" }));
    }
  }
  const seenOthers = new Set<string>();
  for (const o of snapshot.others) {
    if (SKIP.has(o.qid) || seenOthers.has(o.qid)) continue;
    seenOthers.add(o.qid);
    const note = o.side === "left" ? "drives on the left, but isn't a UN member state" : "isn't a UN member state";
    entries.push(entryFor(o, 2, { note }));
  }
  for (const name of Object.keys(EXTRA)) {
    if (!entries.some((e) => e.name === name)) throw new Error(`EXTRA names unknown place "${name}"`);
  }

  // Every key belongs to exactly one place. Answers outrank wrong answers,
  // which outrank non-members; equal ranks keep the place whose own name it is.
  const owner = new Map<string, Entry>();
  const clashes: string[] = [];
  for (const e of [...entries].sort((a, b) => a.rank - b.rank)) {
    for (const text of [e.name, ...e.aliases]) {
      const key = keyOf(text);
      const held = owner.get(key);
      if (!held) owner.set(key, e);
      else if (held !== e) {
        if (held.rank === e.rank && keyOf(e.name) === key) owner.set(key, e);
        clashes.push(`"${text}": ${owner.get(key)!.name} (not ${owner.get(key) === e ? held.name : e.name})`);
      }
    }
  }
  const aliasesOf = (e: Entry) => {
    const own = keyOf(e.name);
    const keys = new Set<string>([own]);
    const out: string[] = [];
    for (const a of e.aliases) {
      const k = keyOf(a);
      if (owner.get(k) === e && !keys.has(k)) {
        keys.add(k);
        out.push(a);
      }
    }
    if (owner.get(own) !== e) throw new Error(`${e.name} lost its own name`);
    return out.sort((a, b) => a.localeCompare(b));
  };

  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const answers: Answer[] = entries
    .filter((e) => e.rank === 0)
    .map((e) => ({ name: e.name, views: e.views!, aliases: aliasesOf(e) }))
    .sort(byName);
  const others: Other[] = entries
    .filter((e) => e.rank !== 0)
    .map((e) => ({ name: e.name, aliases: aliasesOf(e), note: e.note!, costly: e.rank === 1 }))
    .sort(byName);

  const month = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const puzzle: Puzzle = {
    prompt: PROMPT,
    detail: DETAIL,
    picks: PICKS,
    deepCuts: DEEP_CUTS,
    period: `${month(snapshot.window.start)} to ${month(snapshot.window.end)}`,
    answers,
    others,
  };
  if (!isValidPuzzle(puzzle)) throw new Error("Built an invalid puzzle");

  writeFileSync(join(here, "../data/puzzle.json"), JSON.stringify(puzzle, null, 2) + "\n");
  const contentFile = join(here, "../../../content/daily/deep-scratch.json");
  const queued: unknown = existsSync(contentFile) ? JSON.parse(readFileSync(contentFile, "utf8")).queued : undefined;
  const entry = {
    game: "deep-scratch",
    queued: typeof queued === "string" ? queued : new Date().toISOString().replace(/\.\d+Z$/, "Z"),
    puzzle,
  };
  writeFileSync(contentFile, JSON.stringify(entry, null, 2) + "\n");
  console.log(`Wrote ${contentFile} (queued ${entry.queued})`);

  const points = pointsTable(puzzle);
  const rows = answers.map((a, n) => ({ a, p: points[n]! })).sort((x, y) => y.a.views - x.a.views);
  for (const { a, p } of rows) console.log(`${String(p).padStart(3)}  ${String(a.views).padStart(9)}  ${a.name}`);
  console.log(`${answers.length} answers, ${others.length} other places, ${owner.size} keys`);
  if (clashes.length) console.log(`Shared names resolved:\n  ${[...new Set(clashes)].join("\n  ")}`);
}

main();

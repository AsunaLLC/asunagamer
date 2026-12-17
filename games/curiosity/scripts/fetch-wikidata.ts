/**
 * Build-time content for Purrsona. Run it by hand, review the output and
 * commit it. Never at runtime: the game runs offline in a sandboxed iframe.
 *
 *   pnpm --filter @purrhaps/game-curiosity content
 *
 * It writes:
 *   src/candidates.json           names offered by the guess autocomplete
 *   src/sim-pool.json             facts about well-known musicians, for the
 *                                 difficulty simulation only (not bundled)
 *   data/puzzle.json              the fact file: a payload the mewtex-daily skill
 *                                 puts into a day in content/daily/.
 *
 * Every fact shown in the file is checked against a claim on Wikidata (CC0),
 * and the payload records the item, its revision and the claims each row came
 * from, so the facts can be audited later. Wikidata now keeps many labels
 * under the language-neutral `mul` code, so labels fall back en → mul.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalize } from "../src/match";

const GAME_ID = "curiosity";
const SUBJECT = "Q15869";
/** Spellings players commonly use that Wikidata doesn't list. */
const EXTRA_ACCEPT: string[] = [];
export const USER_AGENT = "PurrhapsBuild/0.1 (https://github.com/AsunaLLC/asunagamer)";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export interface Snak {
  datavalue?: { value: unknown };
}
export interface Claim {
  rank: "preferred" | "normal" | "deprecated";
  mainsnak: Snak;
  qualifiers?: Record<string, Snak[]>;
}
export interface Entity {
  id: string;
  lastrevid: number;
  labels?: Record<string, { value: string }>;
  descriptions?: Record<string, { value: string }>;
  aliases?: Record<string, { value: string }[]>;
  claims?: Record<string, Claim[]>;
}

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (res.ok) return res.json();
    if (attempt >= 6 || (res.status !== 429 && res.status < 500)) throw new Error(`${res.status} for ${url}`);
    const wait = Number(res.headers.get("retry-after")) || 15 * (attempt + 1);
    console.error(`${res.status}, retrying in ${wait}s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

const entities = new Map<string, Entity>();

export async function entity(id: string): Promise<Entity> {
  const cached = entities.get(id);
  if (cached) return cached;
  const url = `https://www.wikidata.org/wiki/Special:EntityData/${id}.json`;
  const data = (await getJson(url)) as { entities: Record<string, Entity> };
  const e = data.entities[id];
  if (!e) throw new Error(`${id}: not found`);
  entities.set(id, e);
  return e;
}

export function label(e: Entity): string {
  const l = e.labels?.en?.value ?? e.labels?.mul?.value;
  if (!l) throw new Error(`${e.id}: no en/mul label`);
  return l;
}

export function claims(e: Entity, p: string): Claim[] {
  return (e.claims?.[p] ?? []).filter((c) => c.rank !== "deprecated");
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

interface Day {
  y: number;
  m: number;
  d: number;
}

/** A day-precision date claim (Gregorian), e.g. P569. Several claims must agree (preferred rank wins). */
function dayOf(e: Entity, p: string): Day {
  const all = claims(e, p);
  const best = all.some((c) => c.rank === "preferred") ? all.filter((c) => c.rank === "preferred") : all;
  const values = best.map((c) => c.mainsnak.datavalue?.value as { time: string; precision: number; calendarmodel: string });
  if (values.length === 0 || new Set(values.map((v) => v.time)).size !== 1) {
    throw new Error(`${e.id} ${p}: expected one date, got ${values.map((v) => v.time).join(", ") || "none"}`);
  }
  const v = values.find((x) => x.precision === 11 && x.calendarmodel.endsWith("Q1985727"));
  if (!v) throw new Error(`${e.id} ${p}: not a day-precision Gregorian date`);
  const m = /^\+(\d{4})-(\d{2})-(\d{2})T/.exec(v.time);
  if (!m) throw new Error(`${e.id} ${p}: bad time ${v.time}`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

const showDay = (t: Day) => `${t.d} ${MONTHS[t.m - 1]} ${t.y}`;

/** Collects the facts a row is built from, checking each against Wikidata. */
export class Row {
  readonly sources: string[] = [];
  constructor(private readonly subject: Entity) {}

  date(p: string): string {
    this.sources.push(p);
    return showDay(dayOf(this.subject, p));
  }

  ageAtDeath(): number {
    const b = dayOf(this.subject, "P569");
    const d = dayOf(this.subject, "P570");
    return d.y - b.y - (d.m < b.m || (d.m === b.m && d.d < b.d) ? 1 : 0);
  }

  /**
   * The label of item `q`, which must be a value of `p` on the subject (or on
   * `of`). `shown` replaces the label in the file but must appear inside it.
   */
  async item(p: string, q: string, opts: { of?: string; shown?: string } = {}): Promise<string> {
    const owner = opts.of ? await entity(opts.of) : this.subject;
    const ok = claims(owner, p).some((c) => (c.mainsnak.datavalue?.value as { id?: string } | undefined)?.id === q);
    if (!ok) throw new Error(`${owner.id} has no ${p} = ${q}`);
    const l = label(await entity(q));
    const shown = opts.shown ?? l;
    if (!l.toLowerCase().includes(shown.toLowerCase())) throw new Error(`"${shown}" is not part of ${q}'s label "${l}"`);
    this.sources.push(`${opts.of ? `${opts.of}/` : ""}${p}:${q}`);
    return shown;
  }

  /** A string qualifier on the subject's only `p` claim, e.g. a transliteration. */
  qualifier(p: string, qualifier: string): string {
    const all = claims(this.subject, p);
    const v = all[0]?.qualifiers?.[qualifier]?.[0]?.datavalue?.value;
    if (all.length !== 1 || typeof v !== "string") throw new Error(`${this.subject.id} ${p}: no single ${qualifier}`);
    this.sources.push(`${p}/${qualifier}`);
    return v;
  }
}

/**
 * The fact file: musical career first, then personal details. The vaguer rows
 * sit on top, so reading the file top to bottom is a poor strategy and
 * choosing which row to peek matters (see src/difficulty.test.ts).
 */
const FIELDS: { label: string; value: (r: Row) => Promise<string> | string }[] = [
  {
    label: "Occupation",
    value: async (r) =>
      [
        await r.item("P106", "Q488205"),
        await r.item("P106", "Q486748"),
        await r.item("P106", "Q183945"),
        await r.item("P106", "Q627325"),
      ].join(", "),
  },
  {
    label: "Instruments",
    value: async (r) =>
      [await r.item("P1303", "Q17172850"), await r.item("P1303", "Q5994"), await r.item("P1303", "Q6607")].join(", "),
  },
  {
    label: "Genres",
    value: async (r) =>
      [
        await r.item("P136", "Q83270"),
        await r.item("P136", "Q76092"),
        await r.item("P136", "Q484641"),
        await r.item("P136", "Q49451"),
      ].join(", "),
  },
  {
    label: "Record labels",
    value: async (r) =>
      [
        await r.item("P264", "Q183412"),
        await r.item("P264", "Q208909"),
        await r.item("P264", "Q155152", { shown: "Polydor" }),
        await r.item("P264", "Q183387", { shown: "Columbia" }),
        await r.item("P264", "Q387539", { shown: "Hollywood" }),
      ].join(", "),
  },
  { label: "Award", value: (r) => r.item("P166", "Q935843") },
  // One of four notable works on Wikidata: the one whose title other artists share.
  { label: "Notable work", value: (r) => r.item("P800", "Q2572") },
  { label: "Education", value: (r) => r.item("P69", "Q5325472") },
  { label: "Born", value: (r) => r.date("P569") },
  {
    label: "Birthplace",
    value: async (r) => `${await r.item("P19", "Q2222874")}, ${await r.item("P17", "Q157904", { of: "Q2222874" })}`,
  },
  {
    label: "Died",
    value: async (r) => {
      const where = await r.item("P20", "Q288781");
      await r.item("P131", "Q188801", { of: "Q288781" });
      const city = await r.item("P131", "Q23306", { of: "Q188801", shown: "London" });
      return `${r.date("P570")} (aged ${r.ageAtDeath()}), ${where}, ${city}`;
    },
  },
];

export async function puzzle() {
  const subject = await entity(SUBJECT);
  const fields = [];
  for (const f of FIELDS) {
    const row = new Row(subject);
    const value = await f.value(row);
    fields.push({ label: f.label, value, sources: row.sources });
  }
  const name = label(subject);
  const names = [
    name,
    ...["en", "mul"].flatMap((l) => (subject.aliases?.[l] ?? []).map((a) => a.value)),
    ...claims(subject, "P742").map((c) => c.mainsnak.datavalue?.value as string),
    // Birth name (as transliterated on Wikidata), e.g. Farrokh Bulsara.
    new Row(subject).qualifier("P1477", "P2440"),
    ...EXTRA_ACCEPT,
  ];
  const seen = new Set<string>();
  const accept = names.filter((n) => typeof n === "string" && !seen.has(normalize(n)) && seen.add(normalize(n)));
  return {
    answer: name,
    accept,
    description: subject.descriptions?.en?.value ?? "",
    fields,
    source: {
      name: "Wikidata",
      license: "CC0-1.0",
      item: SUBJECT,
      revision: subject.lastrevid,
      retrieved: new Date().toISOString().slice(0, 10),
    },
  };
}

/** Run a SPARQL query on QLever's Wikidata mirror (WDQS times out on sitelink scans). */
async function sparql(query: string): Promise<Record<string, { value: string }>[]> {
  const prefixes = `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
`;
  const url = `https://qlever.cs.uni-freiburg.de/api/wikidata?${new URLSearchParams({ query: prefixes + query })}`;
  const data = (await getJson(url)) as { results: { bindings: Record<string, { value: string }>[] } };
  return data.results.bindings;
}

const PEOPLE_MIN_SITELINKS = 120;
const MUSICIANS_MIN_SITELINKS = 50;

function labelled(filter: string): string {
  return `SELECT ?item (MAX(?sl) AS ?links) (SAMPLE(?en) AS ?enLabel) (SAMPLE(?mul) AS ?mulLabel) WHERE {
  ?item wdt:P31 wd:Q5 . ?item wikibase:sitelinks ?sl . ${filter}
  OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?item rdfs:label ?mul FILTER(LANG(?mul) = "mul") }
} GROUP BY ?item`;
}

type Rows = Record<string, { value: string }>[];

/** Well-known people (for the autocomplete) and musicians (also for the simulation pool). */
async function ranked(): Promise<{ people: Rows; musicians: Rows }> {
  const people = await sparql(labelled(`FILTER(?sl >= ${PEOPLE_MIN_SITELINKS})`));
  const musicians = await sparql(
    labelled(`FILTER(?sl >= ${MUSICIANS_MIN_SITELINKS}) ?item wdt:P106 ?occ . ?occ wdt:P279* wd:Q639669 .`),
  );
  return { people, musicians };
}

const rowName = (r: Rows[number]) => r.enLabel?.value ?? r.mulLabel?.value;
const rowQid = (r: Rows[number]) => r.item!.value.split("/").pop()!;
// Skip labels that aren't plain names (Q-ids, dates, disambiguators).
const isPlainName = (name: string | undefined): name is string =>
  !!name && /^[\p{L}][\p{L}\p{M} .'’-]*$/u.test(name) && name.length <= 40;

function candidates(answer: string, rows: Rows) {
  const byName = new Map<string, { name: string; links: number }>();
  for (const r of rows) {
    const name = rowName(r);
    if (!isPlainName(name)) continue;
    const links = Number(r.links?.value ?? 0);
    const key = normalize(name);
    const prev = byName.get(key);
    if (!prev || prev.links < links) byName.set(key, { name, links });
  }
  if (!byName.has(normalize(answer))) throw new Error(`${answer} is missing from the candidate list`);
  const names = [...byName.values()].sort((a, b) => b.links - a.links || a.name.localeCompare(b.name)).map((c) => c.name);
  return {
    source: {
      name: "Wikidata via QLever",
      license: "CC0-1.0",
      query: `humans with at least ${PEOPLE_MIN_SITELINKS} sitelinks, plus musicians with at least ${MUSICIANS_MIN_SITELINKS}, most linked first`,
      retrieved: new Date().toISOString().slice(0, 10),
    },
    names,
  };
}

/** Item-valued properties the simulated players reason about (src/difficulty.test.ts). */
export const POOL_SETS = ["P19", "P20", "P106", "P1303", "P136", "P264", "P800", "P166", "P69"] as const;
const POOL_MIN_SITELINKS = 60;

/** Run a SPARQL query on the Wikidata Query Service (fine for item lists given up front). */
async function wdqs(query: string): Promise<Rows> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://query.wikidata.org/sparql", {
      method: "POST",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/sparql-results+json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ query }),
    });
    if (res.ok) return ((await res.json()) as { results: { bindings: Rows } }).results.bindings;
    if (attempt >= 4 || (res.status !== 429 && res.status < 500)) throw new Error(`WDQS ${res.status}`);
    await new Promise((r) => setTimeout(r, 15_000 * (attempt + 1)));
  }
}

const num = (q: string) => Number(q.split("/").pop()!.slice(1));

/** Compact facts for musicians with enough sitelinks: QIDs as numbers (sorted), years for dates. */
export async function simPool(musicians: Rows) {
  const rows = musicians.filter((r) => Number(r.links?.value ?? 0) >= POOL_MIN_SITELINKS && isPlainName(rowName(r)));
  const pool = new Map<string, Record<string, unknown>>(
    rows.map((r) => [rowQid(r), { q: num(rowQid(r)), n: rowName(r)!, l: Number(r.links!.value), b: null, d: null }]),
  );
  const qids = [...pool.keys()];
  for (let i = 0; i < qids.length; i += 150) {
    const values = qids.slice(i, i + 150).map((q) => `wd:${q}`).join(" ");
    const facts = await wdqs(`SELECT ?item ?p ?v WHERE {
  VALUES ?item { ${values} }
  { VALUES ?p { ${POOL_SETS.map((p) => `wdt:${p}`).join(" ")} } ?item ?p ?v . FILTER(isIRI(?v)) }
  UNION { ?item wdt:P569 ?t . BIND("b" AS ?p) BIND(YEAR(?t) AS ?v) }
  UNION { ?item wdt:P570 ?t . BIND("d" AS ?p) BIND(YEAR(?t) AS ?v) }
  UNION { ?item wdt:P19/wdt:P17 ?v . BIND("P19c" AS ?p) }
}`);
    for (const f of facts) {
      const person = pool.get(rowQid(f));
      const p = f.p?.value.split("/").pop();
      const v = f.v?.value;
      if (!person || !p || !v) continue;
      if (p === "b" || p === "d") person[p] ??= Number(v);
      else {
        const list = ((person[p] as number[] | undefined) ?? []).concat(num(v));
        person[p] = [...new Set(list)].sort((a, b) => a - b);
      }
    }
  }
  const people = [...pool.values()].sort((a, b) => (b.l as number) - (a.l as number) || (a.q as number) - (b.q as number));
  return {
    source: {
      name: "Wikidata",
      license: "CC0-1.0",
      query: `musicians with at least ${POOL_MIN_SITELINKS} sitelinks (ranked via QLever, facts via WDQS)`,
      retrieved: new Date().toISOString().slice(0, 10),
    },
    people,
  };
}

async function main() {
  const p = await puzzle();
  const { people, musicians } = await ranked();
  const c = candidates(p.answer, [...people, ...musicians]);
  writeFileSync(join(root, "src/candidates.json"), `${JSON.stringify(c, null, 1)}\n`);
  console.error(`src/candidates.json: ${c.names.length} names`);
  const pool = await simPool(musicians);
  writeFileSync(join(root, "src/sim-pool.json"), `{"source":${JSON.stringify(pool.source)},"people":[\n${pool.people.map((x) => JSON.stringify(x)).join(",\n")}\n]}\n`);
  console.error(`src/sim-pool.json: ${pool.people.length} musicians`);
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "data/puzzle.json"), `${JSON.stringify(p, null, 2)}\n`);
  console.error(`data/puzzle.json: ${p.answer} (${SUBJECT} rev ${p.source.revision}). Schedule it in a day with the mewtex-daily skill.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}

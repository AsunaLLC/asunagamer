/**
 * Fetch the raw data behind today's Deep Scratch list and save it as
 * data/snapshot.json, so the puzzle can be rebuilt and audited offline.
 *
 *   - Wikidata (CC0): every current UN member state (a sovereign state, not
 *     dissolved, membership without an end time) with its English label,
 *     English aliases, English Wikipedia article and current driving side
 *     (P1622, statements without an end time), plus every other place with an
 *     ISO 3166-1 code, so the game recognizes territories and observers too.
 *   - Wikimedia pageviews API: monthly English Wikipedia views (agent=user)
 *     for each qualifying answer's article over a fixed 12-month window.
 *
 * The game never fetches anything at runtime; it only sees the baked payload.
 *
 * Usage: pnpm --filter @purrhaps/game-deep-scratch fetch-data
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const USER_AGENT = "PurrhapsDeepScratch/0.1 (https://github.com/AsunaLLC/asunagamer; build-time data fetch)";
const SPARQL = "https://query.wikidata.org/sparql";
const PAGEVIEWS = "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user";

/** Twelve full months ending before the fetch. */
export const WINDOW = { start: "2025-12-01", end: "2026-11-30" } as const;

const LEFT = "Q11920728"; // left-hand traffic
const RIGHT = "Q14565199"; // right-hand traffic

const MEMBERS_QUERY = `
SELECT ?c ?label ?article (GROUP_CONCAT(DISTINCT ?side; separator="|") AS ?sides)
       (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases) WHERE {
  ?c p:P463 ?m . ?m ps:P463 wd:Q1065 . FILTER NOT EXISTS { ?m pq:P582 [] }
  ?c wdt:P31 wd:Q3624078 . FILTER NOT EXISTS { ?c wdt:P576 [] }
  ?c rdfs:label ?label . FILTER(LANG(?label) = "en")
  OPTIONAL { ?c p:P1622 ?st . ?st ps:P1622 ?side . FILTER NOT EXISTS { ?st pq:P582 [] } }
  OPTIONAL { ?article schema:about ?c ; schema:isPartOf <https://en.wikipedia.org/> . }
  OPTIONAL { ?c skos:altLabel ?alias . FILTER(LANG(?alias) = "en") }
} GROUP BY ?c ?label ?article`;

const OTHERS_QUERY = `
SELECT ?c ?label ?code (GROUP_CONCAT(DISTINCT ?side; separator="|") AS ?sides)
       (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases) WHERE {
  { ?c wdt:P297 ?code . } UNION { VALUES ?c { wd:Q1246 wd:Q23681 wd:Q34754 } }
  FILTER NOT EXISTS { ?c p:P463 ?m . ?m ps:P463 wd:Q1065 . FILTER NOT EXISTS { ?m pq:P582 [] } }
  FILTER NOT EXISTS { ?c wdt:P576 [] }
  ?c rdfs:label ?label . FILTER(LANG(?label) = "en")
  OPTIONAL { ?c p:P1622 ?st . ?st ps:P1622 ?side . FILTER NOT EXISTS { ?st pq:P582 [] } }
  OPTIONAL { ?c skos:altLabel ?alias . FILTER(LANG(?alias) = "en") }
} GROUP BY ?c ?label ?code`;

export type Side = "left" | "right" | "unknown";

export interface SnapshotPlace {
  qid: string;
  label: string;
  side: Side;
  aliases: string[];
}

export interface SnapshotMember extends SnapshotPlace {
  /** English Wikipedia article title. */
  article: string;
  /** Monthly user pageviews across WINDOW, oldest first (left-driving members only). */
  monthly?: number[];
  views?: number;
}

export interface Snapshot {
  fetchedAt: string;
  window: typeof WINDOW;
  sources: Record<string, string>;
  members: SnapshotMember[];
  others: SnapshotPlace[];
}

interface Binding {
  [key: string]: { value: string } | undefined;
}

async function sparql(query: string): Promise<Binding[]> {
  const res = await fetch(SPARQL, {
    method: "POST",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ query }),
  });
  if (!res.ok) throw new Error(`Wikidata query failed: ${res.status}`);
  const json = (await res.json()) as { results: { bindings: Binding[] } };
  return json.results.bindings;
}

const qidOf = (b: Binding) => b.c!.value.split("/").pop()!;
const listOf = (b: Binding, key: string) => (b[key]?.value ? b[key]!.value.split("|") : []);
/** Aliases are only for matching typed names; flag emoji and the like are never typed. */
const aliasesOf = (b: Binding) => listOf(b, "aliases").filter((a) => !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(a)).sort();

function sideOf(b: Binding): Side {
  const sides = new Set(listOf(b, "sides").map((s) => s.split("/").pop()));
  if (sides.has(LEFT) && !sides.has(RIGHT)) return "left";
  if (sides.has(RIGHT) && !sides.has(LEFT)) return "right";
  return "unknown";
}

const compact = (d: string) => d.replaceAll("-", "");

async function monthlyViews(article: string): Promise<number[]> {
  const url = `${PAGEVIEWS}/${encodeURIComponent(article.replaceAll(" ", "_"))}/monthly/${compact(WINDOW.start)}/${compact(WINDOW.end)}`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Pageviews for ${article} failed: ${res.status}`);
  const json = (await res.json()) as { items: { timestamp: string; views: number }[] };
  if (json.items.length !== 12) throw new Error(`${article}: expected 12 months, got ${json.items.length}`);
  return json.items.map((i) => i.views);
}

async function main() {
  const members: SnapshotMember[] = (await sparql(MEMBERS_QUERY)).map((b) => ({
    qid: qidOf(b),
    label: b.label!.value,
    side: sideOf(b),
    article: decodeURIComponent(b.article?.value.split("/wiki/")[1] ?? "").replaceAll("_", " "),
    aliases: aliasesOf(b),
  }));
  if (members.length !== 193) throw new Error(`Expected 193 UN member states, got ${members.length}`);
  for (const m of members) {
    if (m.side === "unknown") throw new Error(`${m.label}: no single current driving side`);
    if (!m.article) throw new Error(`${m.label}: no English Wikipedia article`);
  }

  for (const m of members.filter((x) => x.side === "left")) {
    m.monthly = await monthlyViews(m.article);
    m.views = m.monthly.reduce((a, b) => a + b, 0);
  }

  const others: SnapshotPlace[] = (await sparql(OTHERS_QUERY)).map((b) => ({
    qid: qidOf(b),
    label: b.label!.value,
    side: sideOf(b),
    aliases: aliasesOf(b),
  }));

  const snapshot: Snapshot = {
    fetchedAt: new Date().toISOString(),
    window: WINDOW,
    sources: {
      wikidata: `${SPARQL} (CC0): UN membership P463=Q1065, driving side P1622, English labels and aliases, enwiki sitelinks`,
      pageviews: `${PAGEVIEWS}/{article}/monthly/${compact(WINDOW.start)}/${compact(WINDOW.end)}`,
    },
    members: members.sort((a, b) => a.label.localeCompare(b.label)),
    others: others.sort((a, b) => a.label.localeCompare(b.label)),
  };

  const out = join(dirname(fileURLToPath(import.meta.url)), "../data/snapshot.json");
  writeFileSync(out, JSON.stringify(snapshot, null, 1) + "\n");
  const left = members.filter((m) => m.side === "left").length;
  console.log(`Saved ${members.length} members (${left} drive on the left) and ${others.length} other places to ${out}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});

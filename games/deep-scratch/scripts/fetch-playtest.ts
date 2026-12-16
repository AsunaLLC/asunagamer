/**
 * Fetch the raw data behind Deep Scratch's playtest levels and save it as
 * data/playtest-snapshot.json, so the levels can be rebuilt and audited
 * offline (see build-playtest.ts). Uses the same pageview window as the daily.
 *
 *   - English Wikipedia (CC BY-SA), via the MediaWiki API: which countries are
 *     landlocked ("Landlocked country", list section) and which border China
 *     by land ("Borders of China", table section). Revision ids are recorded.
 *   - Wikidata (CC0), via wbgetentities: labels, English aliases and English
 *     Wikipedia articles for Shakespeare's plays, his poems and apocrypha, and
 *     other famous plays used as wrong answers; SPARQL for classic dramatic
 *     works by other authors.
 *   - Wikimedia pageviews API: monthly English Wikipedia views (agent=user)
 *     for every answer's article.
 *
 * Country names, aliases and articles come from data/snapshot.json (the daily's
 * Wikidata fetch), so both share one country list.
 *
 * Usage: pnpm --filter @purrhaps/game-deep-scratch fetch-playtest
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { keyOf } from "../src/match";
import { displayName } from "./entries";
import type { Snapshot } from "./fetch-snapshot";

const here = dirname(fileURLToPath(import.meta.url));
const USER_AGENT = "PurrhapsDeepScratch/0.1 (https://github.com/AsunaLLC/asunagamer; build-time data fetch)";
const PAGEVIEWS = "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user";
const WIKIPEDIA = "https://en.wikipedia.org/w/api.php";
const WIKIDATA = "https://www.wikidata.org/w/api.php";
const SPARQL = "https://query.wikidata.org/sparql";

/** Shakespeare's 38 plays (the First Folio's 36 plus Pericles and The Two Noble Kinsmen), as Wikidata items. */
export const SHAKESPEARE_PLAYS = [
  "Q506865", "Q606830", "Q237572", "Q506505", "Q463126", "Q730212", "Q41567", "Q631855", "Q1232349", "Q495954",
  "Q643236", "Q1236216", "Q1241754", "Q672059", "Q215750", "Q661222", "Q181598", "Q128610", "Q130283", "Q665446",
  "Q206400", "Q844836", "Q104871", "Q130851", "Q26833", "Q584729", "Q649562", "Q652011", "Q83186", "Q332387",
  "Q86440", "Q284641", "Q272169", "Q183304", "Q221211", "Q232042", "Q53590", "Q743194",
];

/** Shakespeare's poems: recognized, but not plays. */
export const SHAKESPEARE_POEMS = ["Q1066765", "Q1398793", "Q1196220", "Q1195233", "Q1199790", "Q662550"];

/** Lost, collaborative or doubtful plays outside the usual 38. */
export const SHAKESPEARE_APOCRYPHA = [
  "Q1232635", "Q2448770", "Q2749746", "Q1625343", "Q3048108", "Q6131445", "Q4383498", "Q4383488", "Q6131327", "Q2747111",
];
const APOCRYPHA_TITLES = ["Sir Thomas More (play)", "Double Falsehood"];

/** Famous works players might wrongly credit to Shakespeare: English Wikipedia title → who wrote it. */
export const TRAPS: Record<string, string> = {
  "Doctor Faustus (play)": "is by Christopher Marlowe",
  Tamburlaine: "is by Christopher Marlowe",
  "The Jew of Malta": "is by Christopher Marlowe",
  "Edward II (play)": "is by Christopher Marlowe",
  "Dido, Queen of Carthage (play)": "is by Christopher Marlowe",
  Volpone: "is by Ben Jonson",
  "The Alchemist (play)": "is by Ben Jonson",
  "Every Man in His Humour": "is by Ben Jonson",
  "Bartholomew Fair": "is by Ben Jonson",
  "The Spanish Tragedy": "is by Thomas Kyd",
  "The Duchess of Malfi": "is by John Webster",
  "The White Devil": "is by John Webster",
  "The Changeling (play)": "is by Thomas Middleton and William Rowley",
  "Women Beware Women": "is by Thomas Middleton",
  "The Revenger's Tragedy": "is by Thomas Middleton",
  "'Tis Pity She's a Whore": "is by John Ford",
  "The Knight of the Burning Pestle": "is by Francis Beaumont",
  "The Shoemaker's Holiday": "is by Thomas Dekker",
  "Rosencrantz and Guildenstern Are Dead": "is by Tom Stoppard",
  "Death of a Salesman": "is by Arthur Miller",
  "The Crucible": "is by Arthur Miller",
  "A Streetcar Named Desire": "is by Tennessee Williams",
  "The Glass Menagerie": "is by Tennessee Williams",
  "Cat on a Hot Tin Roof": "is by Tennessee Williams",
  "Waiting for Godot": "is by Samuel Beckett",
  "Our Town": "is by Thornton Wilder",
  "Long Day's Journey into Night": "is by Eugene O'Neill",
  "Who's Afraid of Virginia Woolf?": "is by Edward Albee",
  "Cyrano de Bergerac (play)": "is by Edmond Rostand",
  "Goethe's Faust": "is by Johann Wolfgang von Goethe",
  "The Mousetrap": "is by Agatha Christie",
  "A Raisin in the Sun": "is by Lorraine Hansberry",
  "West Side Story": "is a musical by Leonard Bernstein and Stephen Sondheim",
  "Kiss Me, Kate": "is a musical by Cole Porter",
  "Hamilton (musical)": "is a musical by Lin-Manuel Miranda",
  "Paradise Lost": "is a poem by John Milton",
  "The Canterbury Tales": "is by Geoffrey Chaucer",
  "The Faerie Queene": "is a poem by Edmund Spenser",
};

/** Classic dramatic works by other playwrights with at least 15 Wikipedia language editions. */
const CLASSICS_QUERY = `
SELECT ?w ?label ?article (GROUP_CONCAT(DISTINCT ?aLabel; separator=" and ") AS ?authors)
       (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases) WHERE {
  VALUES ?cls { wd:Q116476516 wd:Q25379 }
  ?w wdt:P31 ?cls ; wdt:P50 ?a ; wikibase:sitelinks ?n . FILTER(?n >= 15)
  FILTER NOT EXISTS { ?w wdt:P50 wd:Q692 }
  ?w rdfs:label ?label . FILTER(LANG(?label) = "en")
  ?a rdfs:label ?aLabel . FILTER(LANG(?aLabel) = "en")
  ?article schema:about ?w ; schema:isPartOf <https://en.wikipedia.org/> .
  OPTIONAL { ?w skos:altLabel ?alias . FILTER(LANG(?alias) = "en") }
} GROUP BY ?w ?label ?article`;

/** Twelve full months, the same window as the daily. */
export const WINDOW = { start: "2025-12-01", end: "2026-11-30" } as const;

export interface Work {
  qid: string;
  label: string;
  aliases: string[];
  article: string;
  monthly?: number[];
  views?: number;
  note?: string;
}

export interface WikipediaList {
  article: string;
  revision: number;
  /** Country names as written in the article. */
  names: string[];
}

export interface PlaytestSnapshot {
  fetchedAt: string;
  window: typeof WINDOW;
  sources: Record<string, string>;
  landlocked: WikipediaList;
  chinaBorders: WikipediaList;
  /** Monthly views per English Wikipedia article for every country answer. */
  countryViews: Record<string, number[]>;
  plays: Work[];
  poems: Work[];
  apocrypha: Work[];
  traps: Work[];
}

const compact = (d: string) => d.replaceAll("-", "");
const noEmoji = (a: string) => !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(a);

async function getJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "User-Agent": USER_AGENT, ...(init.headers ?? {}) } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

async function monthlyViews(article: string): Promise<number[]> {
  const url = `${PAGEVIEWS}/${encodeURIComponent(article.replaceAll(" ", "_"))}/monthly/${compact(WINDOW.start)}/${compact(WINDOW.end)}`;
  const json = await getJson<{ items: { views: number }[] }>(url);
  if (json.items.length !== 12) throw new Error(`${article}: expected 12 months, got ${json.items.length}`);
  return json.items.map((i) => i.views);
}

/** Flag template names from one section of a Wikipedia article. */
async function flagList(page: string, section: number, pattern: RegExp): Promise<WikipediaList> {
  const url = `${WIKIPEDIA}?action=parse&page=${encodeURIComponent(page)}&prop=wikitext|revid&section=${section}&format=json`;
  const json = await getJson<{ parse: { revid: number; wikitext: { "*": string } } }>(url);
  const names = [...json.parse.wikitext["*"].matchAll(pattern)].map((m) => m[1]!.trim());
  return { article: page, revision: json.parse.revid, names: [...new Set(names)] };
}

interface Entity {
  id: string;
  labels?: { en?: { value: string } };
  aliases?: { en?: { value: string }[] };
  sitelinks?: { enwiki?: { title: string } };
  missing?: string;
}

async function entities(params: Record<string, string>): Promise<Entity[]> {
  const q = new URLSearchParams({
    action: "wbgetentities",
    props: "labels|aliases|sitelinks",
    languages: "en",
    sitefilter: "enwiki",
    format: "json",
    ...params,
  });
  const json = await getJson<{ entities?: Record<string, Entity>; error?: { info: string } }>(`${WIKIDATA}?${q}`);
  if (!json.entities) throw new Error(`Wikidata: ${json.error?.info ?? "no entities"}`);
  return Object.values(json.entities);
}

function toWork(e: Entity): Work {
  const label = e.labels?.en?.value;
  const article = e.sitelinks?.enwiki?.title;
  if (e.missing !== undefined || !label || !article) throw new Error(`${e.id}: missing label or English article`);
  return { qid: e.id, label, article, aliases: (e.aliases?.en ?? []).map((a) => a.value).filter(noEmoji).sort() };
}

async function byIds(ids: string[]): Promise<Work[]> {
  const out: Work[] = [];
  for (let i = 0; i < ids.length; i += 50) out.push(...(await entities({ ids: ids.slice(i, i + 50).join("|") })).map(toWork));
  const order = new Map(ids.map((id, n) => [id, n]));
  return out.sort((a, b) => order.get(a.qid)! - order.get(b.qid)!);
}

async function byTitles(titles: string[]): Promise<Work[]> {
  const out: Work[] = [];
  for (let i = 0; i < titles.length; i += 50) {
    out.push(...(await entities({ sites: "enwiki", titles: titles.slice(i, i + 50).join("|") })).map(toWork));
  }
  return out;
}

async function classics(): Promise<Work[]> {
  const json = await getJson<{ results: { bindings: Record<string, { value: string } | undefined>[] } }>(SPARQL, {
    method: "POST",
    headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ query: CLASSICS_QUERY }),
  });
  return json.results.bindings.map((b) => ({
    qid: b.w!.value.split("/").pop()!,
    label: b.label!.value,
    article: decodeURIComponent(b.article!.value.split("/wiki/")[1]!).replaceAll("_", " "),
    aliases: (b.aliases?.value ? b.aliases.value.split("|") : []).filter(noEmoji).sort(),
    note: `is by ${b.authors!.value}`,
  }));
}

/** Match a country as written on Wikipedia to a UN member's article. */
function memberArticle(snapshot: Snapshot, name: string): string | null {
  const key = keyOf(name);
  const m = snapshot.members.find((x) => [displayName(x), x.label, ...x.aliases].some((t) => keyOf(t) === key));
  return m?.article ?? null;
}

async function main() {
  const snapshot = JSON.parse(readFileSync(join(here, "../data/snapshot.json"), "utf8")) as Snapshot;

  const landlocked = await flagList("Landlocked country", 10, /^\|\s*\{\{flag\|([^}|]+)/gm);
  const chinaBorders = await flagList("Borders of China", 1, /^!\s*scope="row"\s*\|\s*\{\{Flag\|([^}|]+)/gm);
  if (chinaBorders.names.length !== 14) throw new Error(`Expected 14 China land neighbours, got ${chinaBorders.names.length}`);

  const countryViews: Record<string, number[]> = {};
  for (const name of [...landlocked.names, ...chinaBorders.names]) {
    const article = memberArticle(snapshot, name);
    if (!article) {
      console.log(`Not a UN member, skipped for views: ${name}`);
      continue;
    }
    countryViews[article] ??= await monthlyViews(article);
  }

  const plays = await byIds(SHAKESPEARE_PLAYS);
  if (plays.length !== 38) throw new Error(`Expected 38 plays, got ${plays.length}`);
  for (const p of plays) {
    p.monthly = await monthlyViews(p.article);
    p.views = p.monthly.reduce((a, b) => a + b, 0);
  }
  const poems = await byIds(SHAKESPEARE_POEMS);
  const apocrypha = [...(await byIds(SHAKESPEARE_APOCRYPHA)), ...(await byTitles(APOCRYPHA_TITLES))];
  const curated = await byTitles(Object.keys(TRAPS));
  if (curated.length !== Object.keys(TRAPS).length) throw new Error("Some trap titles did not resolve");
  for (const t of curated) {
    const note = Object.entries(TRAPS).find(([title]) => title === t.article)?.[1];
    if (!note) throw new Error(`No note for ${t.article}`);
    t.note = note;
  }
  const curatedIds = new Set(curated.map((t) => t.qid));
  const traps = [...curated, ...(await classics()).filter((c) => !curatedIds.has(c.qid))];

  const out: PlaytestSnapshot = {
    fetchedAt: new Date().toISOString(),
    window: WINDOW,
    sources: {
      landlocked: `https://en.wikipedia.org/w/index.php?title=Landlocked_country&oldid=${landlocked.revision} (list of landlocked countries)`,
      chinaBorders: `https://en.wikipedia.org/w/index.php?title=Borders_of_China&oldid=${chinaBorders.revision} (land border by polity)`,
      wikidata: `${WIKIDATA} wbgetentities and ${SPARQL} (CC0): labels, English aliases, enwiki sitelinks, authors`,
      pageviews: `${PAGEVIEWS}/{article}/monthly/${compact(WINDOW.start)}/${compact(WINDOW.end)}`,
    },
    landlocked,
    chinaBorders,
    countryViews,
    plays,
    poems,
    apocrypha,
    traps,
  };
  writeFileSync(join(here, "../data/playtest-snapshot.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(
    `Saved ${landlocked.names.length} landlocked, ${chinaBorders.names.length} China neighbours, ${plays.length} plays, ` +
      `${poems.length} poems, ${apocrypha.length} apocrypha, ${traps.length} traps`,
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});

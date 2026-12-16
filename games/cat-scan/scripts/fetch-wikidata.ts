/**
 * Snapshot Wikidata facts for the film pool in data/pool.txt (English Wikipedia
 * article titles) into data/wikidata.json. Run by hand when building a puzzle;
 * the game itself never touches the network.
 *
 *   pnpm --filter @purrhaps/game-cat-scan fetch-wikidata
 *
 * Wikidata content is CC0. Each fact keeps the film's QID so it can be checked
 * at https://www.wikidata.org/wiki/<QID>.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, "../data");
const ENDPOINT = "https://query.wikidata.org/sparql";
const USER_AGENT = "PurrhapsCatScan/0.1 (https://github.com/AsunaLLC/asunagamer)";

type Row = Record<string, { value: string } | undefined>;

async function sparql(query: string): Promise<Row[]> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/sparql-results+json",
      "User-Agent": USER_AGENT,
    },
    body: new URLSearchParams({ query }),
  });
  if (!res.ok) throw new Error(`SPARQL ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { results: { bindings: Row[] } };
  return json.results.bindings;
}

const qid = (uri: string) => uri.replace("http://www.wikidata.org/entity/", "");
const v = (row: Row, key: string) => row[key]?.value ?? "";

interface Film {
  qid: string;
  article: string;
  label: string;
  sitelinks: number;
  dates: string[];
  minutes: number[];
  awards: { qid: string; label: string; academy: boolean }[];
  genres: string[];
  instanceOf: string[];
  languages: string[];
  colors: string[];
  directors: string[];
  basedOn: { label: string; kinds: string[] }[];
  series: string[];
  follows: string[];
  followedBy: string[];
  countries: string[];
}

async function main() {
  const titles = readFileSync(join(dataDir, "pool.txt"), "utf8").split("\n").map((t) => t.trim()).filter(Boolean);
  const values = titles.map((t) => JSON.stringify(t) + "@en").join(" ");
  const films = new Map<string, Film>();

  const base = await sparql(`
    SELECT ?film ?name ?filmLabel ?links WHERE {
      VALUES ?name { ${values} }
      ?article schema:about ?film ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?name .
      ?film wikibase:sitelinks ?links .
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }`);
  for (const r of base) {
    const id = qid(v(r, "film"));
    films.set(id, {
      qid: id, article: v(r, "name"), label: v(r, "filmLabel"), sitelinks: Number(v(r, "links")),
      dates: [], minutes: [], awards: [], genres: [], instanceOf: [], languages: [], colors: [],
      directors: [], basedOn: [], series: [], follows: [], followedBy: [], countries: [],
    });
  }
  const missing = titles.filter((t) => !base.some((r) => v(r, "name") === t));
  if (missing.length) console.warn(`No Wikidata item for: ${missing.join(", ")}`);
  const ids = [...films.keys()].map((id) => `wd:${id}`).join(" ");

  const simple = async (prop: string, key: keyof Film, labelled: boolean) => {
    const rows = await sparql(`
      SELECT ?film ?val ?valLabel WHERE {
        VALUES ?film { ${ids} }
        ?film wdt:${prop} ?val .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
      }`);
    for (const r of rows) {
      const f = films.get(qid(v(r, "film")));
      if (!f) continue;
      (f[key] as string[]).push(labelled ? v(r, "valLabel") : v(r, "val"));
    }
  };

  await simple("P577", "dates", false);
  await simple("P136", "genres", true);
  await simple("P31", "instanceOf", true);
  await simple("P364", "languages", true);
  await simple("P462", "colors", true);
  await simple("P57", "directors", true);
  await simple("P179", "series", true);
  await simple("P155", "follows", true);
  await simple("P156", "followedBy", true);
  await simple("P495", "countries", true);

  // Durations, normalised to minutes.
  const durations = await sparql(`
    SELECT ?film ?amount ?unit WHERE {
      VALUES ?film { ${ids} }
      ?film p:P2047/psv:P2047 [ wikibase:quantityAmount ?amount ; wikibase:quantityUnit ?unit ] .
    }`);
  const UNIT_MINUTES: Record<string, number> = { Q7727: 1, Q25235: 60, Q11574: 1 / 60 };
  for (const r of durations) {
    const f = films.get(qid(v(r, "film")));
    const per = UNIT_MINUTES[qid(v(r, "unit"))];
    if (f && per) f.minutes.push(Math.round(Number(v(r, "amount")) * per));
  }

  // Awards received (wins, not nominations), flagging Academy Award categories
  // (each category is "part of" (P361) the Academy Awards, Q19020).
  const awards = await sparql(`
    SELECT ?film ?award ?awardLabel ?academy WHERE {
      VALUES ?film { ${ids} }
      ?film wdt:P166 ?award .
      OPTIONAL { ?award wdt:P361 wd:Q19020 . BIND("yes" AS ?academy) }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }`);
  for (const r of awards) {
    const f = films.get(qid(v(r, "film")));
    if (f) f.awards.push({ qid: qid(v(r, "award")), label: v(r, "awardLabel"), academy: v(r, "academy") === "yes" });
  }

  // What each film is based on, with the kind of work it is.
  const based = await sparql(`
    SELECT ?film ?src ?srcLabel (GROUP_CONCAT(DISTINCT ?kindLabel; separator="|") AS ?kinds) WHERE {
      VALUES ?film { ${ids} }
      ?film wdt:P144 ?src .
      OPTIONAL { ?src wdt:P31 ?kind . ?kind rdfs:label ?kindLabel FILTER(LANG(?kindLabel) IN ("en", "mul")) }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". ?src rdfs:label ?srcLabel . }
    } GROUP BY ?film ?src ?srcLabel`);
  for (const r of based) {
    const f = films.get(qid(v(r, "film")));
    if (f) f.basedOn.push({ label: v(r, "srcLabel"), kinds: v(r, "kinds").split("|").filter(Boolean) });
  }

  const out = {
    source: "Wikidata (https://www.wikidata.org), CC0 1.0",
    retrieved: new Date().toISOString().slice(0, 10),
    films: [...films.values()].sort((a, b) => b.sitelinks - a.sitelinks),
  };
  writeFileSync(join(dataDir, "wikidata.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(`Saved ${out.films.length} films to data/wikidata.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

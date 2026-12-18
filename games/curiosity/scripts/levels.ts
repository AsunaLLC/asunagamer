/**
 * Build-time levels for Purrsona: fresh fact files for the level library
 * (the random spin), never a queued daily. Run it by hand, review the output and
 * commit it. Facts come from Wikidata (CC0), checked claim by claim through the
 * same helpers as the daily file (scripts/fetch-wikidata.ts).
 *
 *   pnpm --filter @purrhaps/game-curiosity levels
 *
 * Writes content/levels/curiosity.json. Per-level bot numbers live in
 * LEVELS.md (from src/levels.test.ts). Level ids are stable: a rewritten
 * puzzle gets a new id, and a retired id is never reused.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalize } from "../src/match";
import { claims, type Entity, entity, label, Row } from "./fetch-wikidata";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

interface LevelSpec {
  /** Stable level id (`curiosity/<id>`); spin progress is saved under it. */
  id: string;
  name: string;
  item: string;
  /** Values to leave out of a row (odd or misleading Wikidata entries). */
  skip?: string[];
  /** The one value to show in a single-value row, by label. */
  pick?: Partial<Record<"Award" | "Notable work" | "Education", string>>;
  /** Place of death to show (a P20 value) when the preferred one is too specific, e.g. a street. */
  diedIn?: string;
}

/**
 * Approachable, typical and hard by the simulated typical player
 * (src/levels.test.ts), all harder than the first daily file. The skips drop
 * Wikidata values that read oddly in an infobox.
 */
const LEVELS: LevelSpec[] = [
  { id: "l1", name: "Approachable", item: "Q34389" },
  { id: "l2", name: "Typical", item: "Q5383", skip: ["Q10303978"], diedIn: "Q60" },
  { id: "l3", name: "Hard", item: "Q1276", skip: ["Q2914170", "Q264289", "Q205049"] },
];

const itemIds = (e: Entity, p: string) => {
  const all = claims(e, p);
  const ordered = [...all.filter((c) => c.rank === "preferred"), ...all.filter((c) => c.rank !== "preferred")];
  return ordered.flatMap((c) => {
    const id = (c.mainsnak.datavalue?.value as { id?: string } | undefined)?.id;
    return id ? [id] : [];
  });
};

/** True when a value would spell out part of the person's name (nicknames like "Queen of Soul" don't count). */
function spoils(value: string, names: string[]): boolean {
  const v = ` ${normalize(value)} `;
  return names.some((n) => normalize(n).split(" ").some((w) => w.length > 3 && v.includes(` ${w} `)));
}

const NOTABLE_AWARD = /Grammy|Hall of Fame|Kennedy Center|Nobel|Academy Award|Presidential Medal|Polar Music|Brit Award|Golden Globe|Pulitzer/;

async function level(spec: LevelSpec) {
  const subject = await entity(spec.item);
  const name = label(subject);
  const names = [
    name,
    ...["en", "mul"].flatMap((l) => (subject.aliases?.[l] ?? []).map((a) => a.value)),
    ...claims(subject, "P742").map((c) => c.mainsnak.datavalue?.value as string),
    ...claims(subject, "P1477").flatMap((c) => {
      const v = c.mainsnak.datavalue?.value as { text?: string } | undefined;
      const latin = (c.qualifiers?.P2440 ?? []).map((q) => q.datavalue?.value as string);
      return [v?.text, ...latin].filter((t): t is string => typeof t === "string" && /^[\p{Script=Latin}\p{M} .'’-]+$/u.test(t));
    }),
  ].filter((n): n is string => typeof n === "string" && n.trim().length > 0 && n.length <= 80);
  const seen = new Set<string>();
  const accept = names.filter((n) => !seen.has(normalize(n)) && seen.add(normalize(n)));
  const skip = new Set(spec.skip ?? []);

  const fields: { label: string; value: string; sources: string[] }[] = [];
  const add = async (labelText: string, build: (r: Row) => Promise<string | null>) => {
    const row = new Row(subject);
    const value = await build(row);
    if (value) fields.push({ label: labelText, value, sources: row.sources });
  };
  /** Up to `count` values of a list property, in Wikidata's order (preferred first). */
  const list = (p: string, count: number) => async (r: Row) => {
    const out: string[] = [];
    for (const q of itemIds(subject, p)) {
      if (out.length >= count || skip.has(q)) continue;
      const l = label(await entity(q));
      if (spoils(l, [name]) || out.includes(l)) continue;
      out.push(await r.item(p, q));
    }
    return out.length > 0 ? out.join(", ") : null;
  };
  /** One value: the picked label, else the first that isn't skipped or spoiling (awards: a notable one). */
  const one = (p: string, rowLabel: "Award" | "Notable work" | "Education") => async (r: Row) => {
    const options: { q: string; l: string }[] = [];
    for (const q of itemIds(subject, p)) {
      if (skip.has(q)) continue;
      const l = label(await entity(q));
      if (!spoils(l, [name])) options.push({ q, l });
    }
    const wanted = spec.pick?.[rowLabel];
    const chosen = wanted
      ? options.find((o) => o.l === wanted)
      : (p === "P166" ? options.find((o) => NOTABLE_AWARD.test(o.l)) : undefined) ?? options[0];
    if (wanted && !chosen) throw new Error(`${spec.item}: no ${rowLabel} labelled "${wanted}"`);
    return chosen ? r.item(p, chosen.q) : null;
  };

  await add("Occupation", list("P106", 4));
  await add("Instruments", list("P1303", 3));
  await add("Genres", list("P136", 4));
  await add("Record labels", list("P264", 5));
  await add("Award", one("P166", "Award"));
  await add("Notable work", one("P800", "Notable work"));
  await add("Education", one("P69", "Education"));
  await add("Born", async (r) => r.date("P569"));
  await add("Birthplace", async (r) => {
    const place = itemIds(subject, "P19")[0];
    if (!place) return null;
    const city = await r.item("P19", place);
    const country = itemIds(await entity(place), "P17")[0];
    return country ? `${city}, ${await r.item("P17", country, { of: place })}` : city;
  });
  if (claims(subject, "P570").length > 0) {
    await add("Died", async (r) => {
      const place = spec.diedIn ?? itemIds(subject, "P20")[0];
      const when = `${r.date("P570")} (aged ${r.ageAtDeath()})`;
      return place ? `${when}, ${await r.item("P20", place)}` : when;
    });
  }

  return {
    id: spec.id,
    name: spec.name,
    puzzle: {
      answer: name,
      accept,
      description: subject.descriptions?.en?.value ?? "",
      fields,
      source: {
        name: "Wikidata",
        license: "CC0-1.0",
        item: spec.item,
        revision: subject.lastrevid,
        retrieved: new Date().toISOString().slice(0, 10),
      },
    },
  };
}

async function main() {
  const out = process.argv[2] ?? join(root, "../../content/levels/curiosity.json");
  const levels = [];
  for (const spec of LEVELS) {
    levels.push(await level(spec));
    console.error(`${spec.name}: ${levels.at(-1)!.puzzle.answer} (${spec.item})`);
  }
  writeFileSync(out, `${JSON.stringify({ game: "curiosity", levels }, null, 2)}\n`);
  console.error(`wrote ${out}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});

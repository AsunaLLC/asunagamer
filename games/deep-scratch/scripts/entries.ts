/**
 * Shared puzzle-building pieces for the daily and the playtest levels: alias
 * filtering, the country curation, and resolving every typed name to exactly
 * one entry.
 */
import { type Answer, type Other } from "../src/logic";
import { keyOf } from "../src/match";
import type { Snapshot, SnapshotPlace } from "./fetch-snapshot";

/** Wikidata items that would shadow a member (the island of Cyprus, Denmark proper). */
export const SKIP = new Set(["Q644636", "Q35"]);

/** Friendlier names than the Wikidata labels. */
export const DISPLAY: Record<string, string> = {
  "Kingdom of Denmark": "Denmark",
  "Kingdom of the Netherlands": "Netherlands",
  "People's Republic of China": "China",
  "Federated States of Micronesia": "Micronesia",
  "Saint-Martin": "Saint Martin (French part)",
};

/** Common names, short forms, old names and parts players will type. */
export const EXTRA: Record<string, string[]> = {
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
export function keepAlias(alias: string): boolean {
  return LATIN.test(alias) && !/ISO|\//.test(alias) && keyOf(alias).length > 3 && alias.length <= 45;
}

export interface Entry {
  name: string;
  aliases: string[];
  /** 0 answers, 1 wrong answers, 2 recognized but not counted: lower wins a shared key. */
  rank: 0 | 1 | 2;
  views?: number;
  note?: string;
}

export function placeEntry(place: SnapshotPlace, rank: Entry["rank"], extra: Partial<Entry> = {}): Entry {
  const name = DISPLAY[place.label] ?? place.label;
  const aliases = [place.label, ...place.aliases.filter(keepAlias), ...(EXTRA[name] ?? [])];
  return { name, aliases, rank, ...extra };
}

export const displayName = (place: SnapshotPlace) => DISPLAY[place.label] ?? place.label;

export interface CountryRules {
  /** Views for each answer, by display name; members not listed are wrong answers. */
  views: Map<string, number>;
  /** Why a wrong member doesn't count, completing "<name> …". Return null to make it free. */
  wrongNote(name: string): { note: string; costly: boolean };
  /** Why a non-member doesn't count. */
  otherNote(place: SnapshotPlace): string;
}

/** Every UN member and other recognized place, as answers, wrong answers or free misses. */
export function countryEntries(snapshot: Snapshot, rules: CountryRules): Entry[] {
  const entries: Entry[] = [];
  for (const m of snapshot.members) {
    const name = displayName(m);
    const views = rules.views.get(name);
    if (views !== undefined) entries.push(placeEntry(m, 0, { views }));
    else {
      const { note, costly } = rules.wrongNote(name);
      entries.push(placeEntry(m, costly ? 1 : 2, { note }));
    }
  }
  const seenOthers = new Set<string>();
  for (const o of snapshot.others) {
    if (SKIP.has(o.qid) || seenOthers.has(o.qid)) continue;
    seenOthers.add(o.qid);
    entries.push(placeEntry(o, 2, { note: rules.otherNote(o) }));
  }
  for (const name of Object.keys(EXTRA)) {
    if (!entries.some((e) => e.name === name)) throw new Error(`EXTRA names unknown place "${name}"`);
  }
  for (const name of rules.views.keys()) {
    if (!entries.some((e) => e.name === name && e.rank === 0)) throw new Error(`Answer "${name}" is not a UN member`);
  }
  return entries;
}

export interface Resolved {
  answers: Answer[];
  others: Other[];
  keys: number;
  clashes: string[];
}

/**
 * Every key belongs to exactly one entry. Answers outrank wrong answers,
 * which outrank free misses; equal ranks keep the entry whose own name it is.
 */
export function resolveEntries(entries: Entry[]): Resolved {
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
  return { answers, others, keys: owner.size, clashes: [...new Set(clashes)] };
}

/** "Dec 2025 to Nov 2026" for a pageview window. */
export function periodOf(window: { start: string; end: string }): string {
  const month = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  return `${month(window.start)} to ${month(window.end)}`;
}

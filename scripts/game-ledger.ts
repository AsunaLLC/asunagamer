/**
 * Game ledger: docs/game-ledger.json records every game and pitched idea with
 * its verdict and lessons, so cut or rejected games are never remade.
 *
 *   pnpm ledger         validate, then regenerate the table in docs/game-ledger.md
 *   pnpm ledger:check   validate and fail if docs/game-ledger.md is stale (part of `pnpm check`)
 *
 * Checks: the JSON is well formed; every games/* folder and every
 * game scheduled in a content/daily/ day file has an entry; neither is a cut or
 * rejected entry, by id or (for game folders) by title, to catch renamed remakes.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const STATUSES = ["cut", "rejected", "fix", "live", "testing", "building"] as const;
type Status = (typeof STATUSES)[number];

const MECHANICS = [
  "ordering",
  "estimation",
  "physics",
  "deduction",
  "word",
  "trivia",
  "connections",
  "matching",
  "reveal",
] as const;
type Mechanic = (typeof MECHANICS)[number];

const STATUS_HEADINGS: Record<Status, string> = {
  cut: "Cut (never remake)",
  rejected: "Rejected ideas (never built)",
  fix: "Fix",
  live: "Live (keep)",
  testing: "Testing (no verdict yet)",
  building: "In development",
};

const BLOCKED: ReadonlySet<Status> = new Set(["cut", "rejected"]);
const NEEDS_VERDICT: ReadonlySet<Status> = new Set(["cut", "rejected", "fix", "live"]);
const NEEDS_LESSONS: ReadonlySet<Status> = new Set(["cut", "rejected", "fix"]);

interface Principle {
  rule: string;
  quote: string;
  date: string;
}

interface Entry {
  id: string;
  name: string;
  aka: string[];
  concept: string;
  mechanic: Mechanic;
  status: Status;
  verdictDate: string | null;
  feedback: string | null;
  lessons: string[];
  notes: string | null;
}

interface Ledger {
  principles: Principle[];
  entries: Entry[];
}

interface GameFolder {
  dir: string;
  id: string;
  title: string;
}

const ENTRY_KEYS = new Set([
  "id",
  "name",
  "aka",
  "concept",
  "mechanic",
  "status",
  "verdictDate",
  "feedback",
  "lessons",
  "notes",
]);
const PRINCIPLE_KEYS = new Set(["rule", "quote", "date"]);
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const START = "<!-- ledger:start -->";
const END = "<!-- ledger:end -->";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const jsonPath = join(root, "docs/game-ledger.json");
const mdPath = join(root, "docs/game-ledger.md");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function text(raw: Record<string, unknown>, key: string, where: string, errors: string[]): string {
  const value = raw[key];
  if (typeof value !== "string" || value.trim() === "" || value.trim() !== value) {
    errors.push(`${where}: "${key}" must be a non-empty, trimmed string`);
    return "";
  }
  return value;
}

function nullableText(raw: Record<string, unknown>, key: string, where: string, errors: string[]): string | null {
  if (raw[key] === null || raw[key] === undefined) return null;
  return text(raw, key, where, errors);
}

function textList(raw: Record<string, unknown>, key: string, where: string, errors: string[]): string[] {
  const value = raw[key] ?? [];
  if (!Array.isArray(value)) {
    errors.push(`${where}: "${key}" must be an array of strings`);
    return [];
  }
  return value.map((item, i) => text({ item }, "item", `${where}.${key}[${i}]`, errors));
}

function parseLedger(raw: unknown, errors: string[]): Ledger {
  if (!isRecord(raw) || !Array.isArray(raw.principles) || !Array.isArray(raw.entries)) {
    errors.push(`game-ledger.json: expected { "principles": [...], "entries": [...] }`);
    return { principles: [], entries: [] };
  }

  const principles = raw.principles.map((p: unknown, i): Principle => {
    const where = `principles[${i}]`;
    if (!isRecord(p)) {
      errors.push(`${where}: expected an object`);
      return { rule: "", quote: "", date: "" };
    }
    for (const key of Object.keys(p)) if (!PRINCIPLE_KEYS.has(key)) errors.push(`${where}: unknown key "${key}"`);
    const date = text(p, "date", where, errors);
    if (date && !isDate(date)) errors.push(`${where}: "date" must be YYYY-MM-DD`);
    return { rule: text(p, "rule", where, errors), quote: text(p, "quote", where, errors), date };
  });

  const ids = new Set<string>();
  const names = new Set<string>();
  const entries = raw.entries.map((e: unknown, i): Entry => {
    let where = `entries[${i}]`;
    if (!isRecord(e)) {
      errors.push(`${where}: expected an object`);
      return { id: "", name: "", aka: [], concept: "", mechanic: "word", status: "testing", verdictDate: null, feedback: null, lessons: [], notes: null };
    }
    const id = text(e, "id", where, errors);
    if (id) where = `entry "${id}"`;
    for (const key of Object.keys(e)) if (!ENTRY_KEYS.has(key)) errors.push(`${where}: unknown key "${key}"`);
    if (id && !ID_PATTERN.test(id)) errors.push(`${where}: "id" must be kebab-case`);
    if (ids.has(id)) errors.push(`${where}: duplicate id`);
    ids.add(id);

    const name = text(e, "name", where, errors);
    if (names.has(name.toLowerCase())) errors.push(`${where}: duplicate name "${name}"`);
    names.add(name.toLowerCase());

    const mechanic = e.mechanic as Mechanic;
    if (!MECHANICS.includes(mechanic)) errors.push(`${where}: "mechanic" must be one of ${MECHANICS.join(", ")}`);
    const status = e.status as Status;
    if (!STATUSES.includes(status)) errors.push(`${where}: "status" must be one of ${STATUSES.join(", ")}`);

    const verdictDate = nullableText(e, "verdictDate", where, errors);
    if (verdictDate !== null && !isDate(verdictDate)) errors.push(`${where}: "verdictDate" must be YYYY-MM-DD or null`);
    const feedback = nullableText(e, "feedback", where, errors);
    const lessons = textList(e, "lessons", where, errors);
    if (NEEDS_VERDICT.has(status) && (verdictDate === null || feedback === null)) {
      errors.push(`${where}: status "${status}" needs a "verdictDate" and the human "feedback" behind it`);
    }
    if (NEEDS_LESSONS.has(status) && lessons.length === 0) {
      errors.push(`${where}: status "${status}" needs at least one lesson`);
    }

    return {
      id,
      name,
      aka: textList(e, "aka", where, errors),
      concept: text(e, "concept", where, errors),
      mechanic,
      status,
      verdictDate,
      feedback,
      lessons,
      notes: nullableText(e, "notes", where, errors),
    };
  });

  return { principles, entries };
}

function readGameFolders(): GameFolder[] {
  const folders: GameFolder[] = [];
  const gamesDir = join(root, "games");
  for (const dir of readdirSync(gamesDir)) {
    const pkgPath = join(gamesDir, dir, "package.json");
    if (!existsSync(pkgPath)) continue;
    const meta: unknown = JSON.parse(readFileSync(pkgPath, "utf8")).purrhaps;
    if (!isRecord(meta) || typeof meta.id !== "string") continue;
    folders.push({ dir, id: meta.id, title: typeof meta.title === "string" ? meta.title : meta.id });
  }
  return folders;
}

/** Game ids scheduled in the day files of content/daily/ (each day lists three puzzles). */
function readQueuedIds(): string[] {
  const dir = join(root, "content/daily");
  if (!existsSync(dir)) return [];
  const ids = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const day: unknown = JSON.parse(readFileSync(join(dir, file), "utf8"));
    const puzzles = isRecord(day) && Array.isArray(day.puzzles) ? day.puzzles : [];
    for (const p of puzzles) if (isRecord(p) && typeof p.game === "string") ids.add(p.game);
  }
  return [...ids].sort();
}

function checkRepo(ledger: Ledger, folders: GameFolder[], queuedIds: string[], errors: string[]): void {
  const byId = new Map(ledger.entries.map((e) => [e.id, e]));
  const blockedNames = new Map<string, Entry>();
  for (const entry of ledger.entries) {
    if (!BLOCKED.has(entry.status)) continue;
    for (const name of [entry.name, ...entry.aka]) blockedNames.set(name.toLowerCase(), entry);
  }

  const checkId = (where: string, id: string, place: string): void => {
    const entry = byId.get(id);
    if (!entry) {
      errors.push(`${where}: no entry for "${id}" in docs/game-ledger.json. Add one (status "testing"), then run pnpm ledger.`);
    } else if (BLOCKED.has(entry.status)) {
      errors.push(`${where}: "${id}" is ${entry.status} in the game ledger, so it must not be in ${place}. Reason: ${entry.feedback ?? "see docs/game-ledger.md"}`);
    }
  };

  for (const game of folders) {
    const where = `games/${game.dir}`;
    checkId(where, game.id, "games/");
    const twin = blockedNames.get(game.title.toLowerCase());
    if (twin && twin.id !== game.id) {
      errors.push(`${where}: title "${game.title}" matches ${twin.status} game "${twin.id}" in the game ledger. Don't remake it.`);
    }
  }
  for (const id of queuedIds) checkId(`content/daily (game "${id}")`, id, "the puzzle queue");
}

function cell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function renderEntryBlock(entry: Entry): string[] {
  const lines = [`#### ${entry.name} (\`${entry.id}\`)`, ""];
  if (entry.aka.length > 0) lines.push(`- **Also called:** ${entry.aka.join(", ")}`);
  lines.push(`- **Concept:** ${entry.concept}`, `- **Mechanic:** ${entry.mechanic}`);
  lines.push(`- **Verdict:** ${entry.status}${entry.verdictDate ? ` on ${entry.verdictDate}` : ""}`);
  if (entry.feedback) lines.push(`- **Feedback:** ${entry.feedback}`);
  if (entry.lessons.length > 0) {
    lines.push("- **Lessons:**", ...entry.lessons.map((lesson) => `  - ${lesson}`));
  }
  if (entry.notes) lines.push(`- **Notes:** ${entry.notes}`);
  lines.push("");
  return lines;
}

function renderLedger(ledger: Ledger): string {
  const lines = [
    START,
    "",
    "_Generated from [`game-ledger.json`](game-ledger.json) by `pnpm ledger`. Edit the JSON, not this section._",
    "",
    "### Standing rules",
    "",
    ...ledger.principles.map((p, i) => `${i + 1}. ${p.rule} User, ${p.date}: "${p.quote}"`),
    "",
  ];

  for (const status of STATUSES) {
    const entries = ledger.entries
      .filter((e) => e.status === status)
      .sort((a, b) => a.name.localeCompare(b.name));
    lines.push(`### ${STATUS_HEADINGS[status]}`, "");
    if (entries.length === 0) {
      lines.push("_None._", "");
      continue;
    }
    const detailed = entries.filter((e) => e.feedback !== null || e.lessons.length > 0);
    const plain = entries.filter((e) => !detailed.includes(e));
    for (const entry of detailed) lines.push(...renderEntryBlock(entry));
    if (plain.length > 0) {
      lines.push("| Game | Id | Mechanic | Concept | Notes |", "| --- | --- | --- | --- | --- |");
      for (const e of plain) {
        const name = e.aka.length > 0 ? `${e.name} (${e.aka.join(", ")})` : e.name;
        lines.push(`| ${cell(name)} | \`${e.id}\` | ${e.mechanic} | ${cell(e.concept)} | ${cell(e.notes ?? "")} |`);
      }
      lines.push("");
    }
  }

  lines.push("### By mechanic", "", "| Mechanic | Games |", "| --- | --- |");
  for (const mechanic of MECHANICS) {
    const games = ledger.entries
      .filter((e) => e.mechanic === mechanic)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => `${e.name} (${e.status})`);
    lines.push(`| ${mechanic} | ${games.length > 0 ? cell(games.join(", ")) : "none yet"} |`);
  }
  lines.push("", END);
  return lines.join("\n");
}

function main(): void {
  const write = process.argv.includes("--write");
  const errors: string[] = [];
  const ledger = parseLedger(JSON.parse(readFileSync(jsonPath, "utf8")), errors);
  checkRepo(ledger, readGameFolders(), readQueuedIds(), errors);

  const md = readFileSync(mdPath, "utf8");
  const start = md.indexOf(START);
  const end = md.indexOf(END);
  if (start === -1 || end < start) errors.push(`docs/game-ledger.md: missing ${START} ... ${END} markers`);

  if (errors.length > 0) {
    console.error(`Game ledger check failed:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
    process.exit(1);
  }

  const next = md.slice(0, start) + renderLedger(ledger) + md.slice(end + END.length);
  if (next === md) {
    console.log(`Game ledger OK: ${ledger.entries.length} entries.`);
  } else if (write) {
    writeFileSync(mdPath, next);
    console.log(`Wrote docs/game-ledger.md (${ledger.entries.length} entries).`);
  } else {
    console.error("docs/game-ledger.md is out of date with docs/game-ledger.json. Run: pnpm ledger");
    process.exit(1);
  }
}

main();

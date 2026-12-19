/**
 * Fetch real Wikipedia tables of contents for a Tabby of Contents puzzle.
 *
 * Runs at authoring time, never in the game: the sandboxed bundle has no
 * network, so the headings are baked into the puzzle payload. Each article is
 * pinned to the revision it was read from, so the puzzle and its credits can be
 * reproduced exactly.
 *
 *   pnpm --filter @purrhaps/game-tabby-of-contents fetch-contents -- \
 *     [--out data/puzzle.json] "Emu War" "Larry (cat)@1380000000" ...
 *
 * Titles are listed in the order the contents cards should appear (A, B, ...).
 * `Title@revid` pins an older revision. Without `--out` the content JSON is
 * printed. The output is a bare payload; the mewtex-daily skill puts it into a
 * day in content/daily/. Section headings are CC BY-SA 4.0; see SOURCES.md.
 *
 * With `--level <id> --name "<level name>"` the puzzle is written as that level
 * of content/levels/tabby-of-contents.json instead (replacing the level with the
 * same id, else appended, so list them easiest first). See LEVELS.md.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Article, isValidPuzzle, LEAVE_OUT, MAX_DEPTH, type Puzzle } from "../src/logic";

const API = "https://en.wikipedia.org/w/api.php";
const USER_AGENT = "PurrhapsContentBot/0.1 (https://github.com/AsunaLLC/asunagamer; puzzle authoring)";

interface RawSection {
  toclevel: number;
  line: string;
}

async function api(params: Record<string, string>): Promise<unknown> {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

/** Headings come back as HTML (italics, entities). Keep only the text. */
function headingText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchArticle(spec: string): Promise<Article> {
  const at = spec.lastIndexOf("@");
  const pinned = at > 0 && /^\d+$/.test(spec.slice(at + 1)) ? Number(spec.slice(at + 1)) : null;
  const name = pinned ? spec.slice(0, at) : spec;

  const query = (await api({
    action: "query",
    prop: "revisions|description",
    rvprop: "ids|timestamp",
    redirects: "1",
    ...(pinned ? { revids: String(pinned) } : { titles: name }),
  })) as { query?: { pages?: { title: string; missing?: boolean; description?: string; revisions?: { revid: number; timestamp: string }[] }[] } };
  const page = query.query?.pages?.[0];
  const rev = page?.revisions?.[0];
  if (!page || page.missing || !rev) throw new Error(`${spec}: no such article`);

  const parsed = (await api({ action: "parse", oldid: String(rev.revid), prop: "sections" })) as {
    parse?: { sections: RawSection[] };
  };
  if (!parsed.parse) throw new Error(`${spec}: could not read revision ${rev.revid}`);

  // Renumber after leaving sections out, the way Wikipedia numbers its own contents box.
  const counters: number[] = [];
  const sections: Article["sections"] = [];
  for (const s of parsed.parse.sections) {
    const text = headingText(s.line);
    if (s.toclevel > MAX_DEPTH || LEAVE_OUT.has(text.toLowerCase())) continue;
    if (s.toclevel > counters.length + 1) continue; // orphaned subsection of a left-out section
    counters.length = s.toclevel;
    counters[s.toclevel - 1] = (counters[s.toclevel - 1] ?? 0) + 1;
    sections.push({ number: counters.join("."), text });
  }

  return {
    title: page.title,
    ...(page.description ? { description: page.description } : {}),
    sections,
    revision: rev.revid,
    date: rev.timestamp.slice(0, 10),
  };
}

async function main() {
  const args = process.argv.slice(2).filter((a) => a !== "--");
  const flag = (name: string) => {
    const at = args.indexOf(name);
    if (at === -1) return null;
    const value = args[at + 1] ?? null;
    args.splice(at, 2);
    return value;
  };
  const out = flag("--out");
  const level = flag("--level");
  const name = flag("--name");
  const specs = args;
  if (specs.length === 0 || (level !== null) !== (name !== null)) {
    throw new Error('Usage: fetch-contents [--out <file> | --level <id> --name <level name>] "Title" ["Title@revid" ...]');
  }

  const articles: Article[] = [];
  for (const spec of specs) articles.push(await fetchArticle(spec));
  const puzzle: Puzzle = { articles };
  if (!isValidPuzzle(puzzle)) throw new Error("The fetched articles don't make a valid puzzle. Check counts and lengths.");

  if (level && name) {
    const file = join(dirname(fileURLToPath(import.meta.url)), "../../../content/levels/tabby-of-contents.json");
    type Level = { id: string; name: string; puzzle: Puzzle };
    const current = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { levels: Level[] }) : { levels: [] };
    const levels = [...current.levels];
    const at = levels.findIndex((l) => l.id === level);
    if (at === -1) levels.push({ id: level, name, puzzle });
    else levels[at] = { id: level, name, puzzle };
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ game: "tabby-of-contents", levels }, null, 2) + "\n");
  } else {
    // A bare payload: the mewtex-daily skill puts it into a day in content/daily/.
    const json = JSON.stringify(puzzle, null, 2) + "\n";
    if (out) writeFileSync(out, json);
    else process.stdout.write(json);
  }
  for (const a of articles) {
    console.error(`${a.title} · revision ${a.revision} (${a.date}) · ${a.sections.length} headings`);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

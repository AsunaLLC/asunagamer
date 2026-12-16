/**
 * Fetch real Wikipedia tables of contents for a Tabby of Contents puzzle.
 *
 * Runs at authoring time, never in the game: the sandboxed bundle has no
 * network, so the headings are baked into the puzzle payload. Each article is
 * pinned to the revision it was read from, so the puzzle and its credits can be
 * reproduced exactly.
 *
 *   pnpm --filter @purrhaps/game-tabby-of-contents fetch-contents -- \
 *     [--out ../../content/daily/tabby-of-contents.json] "Emu War" "Larry (cat)@1380000000" ...
 *
 * Titles are listed in the order the contents cards should appear (A, B, ...).
 * `Title@revid` pins an older revision. Without `--out` the content JSON is
 * printed. Rewriting an existing content file keeps its `queued` time, which
 * decides the game's day. Section headings are CC BY-SA 4.0; see SOURCES.md.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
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
  const outAt = args.indexOf("--out");
  const out = outAt === -1 ? null : args[outAt + 1];
  const specs = outAt === -1 ? args : args.filter((_, i) => i !== outAt && i !== outAt + 1);
  if (specs.length === 0) throw new Error('Usage: fetch-contents [--out <file>] "Title" ["Title@revid" ...]');

  const articles: Article[] = [];
  for (const spec of specs) articles.push(await fetchArticle(spec));
  const puzzle: Puzzle = { articles };
  if (!isValidPuzzle(puzzle)) throw new Error("The fetched articles don't make a valid puzzle. Check counts and lengths.");

  const previous = out && existsSync(out) ? (JSON.parse(readFileSync(out, "utf8")) as { queued?: unknown }).queued : undefined;
  const queued = typeof previous === "string" ? previous : new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const json = JSON.stringify({ game: "tabby-of-contents", queued, puzzle }, null, 2) + "\n";
  if (out) writeFileSync(out, json);
  else process.stdout.write(json);
  for (const a of articles) {
    console.error(`${a.title} · revision ${a.revision} (${a.date}) · ${a.sections.length} headings`);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

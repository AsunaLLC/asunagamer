/**
 * Summarize playtest feedback per game. Every published game counts as a keep
 * unless a tester flags it: they send what's wrong from the results screen as
 * prefilled GitHub issues (.github/ISSUE_TEMPLATE/game-feedback.yml, label
 * `feedback`), and this reads them back with the GitHub CLI.
 *
 *   pnpm feedback                      text summary: flagged games, then implicit keeps
 *   pnpm feedback --markdown           Markdown table + notes
 *   pnpm feedback --json               GameFeedbackSummary[] for every game, keeps included
 *   pnpm feedback --ledger             { "<game-id>": "Playtest: ..." } for flagged games only
 *                                      (read by `pnpm ledger --sync-feedback`)
 *   pnpm feedback --game time-warp     one game only
 *   pnpm feedback --state open         only open issues (default: all)
 *   pnpm feedback --repo owner/name    another repository
 *   pnpm feedback --catalog <url|file> published games (default: the live site's catalog)
 *   pnpm feedback --input issues.json  read saved `gh issue list --json number,body,url,createdAt,author` output
 *
 * A tester who reports the same game twice counts once (their latest).
 * Needs `gh auth login` unless --input is given.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  FEEDBACK_LABEL,
  FEEDBACK_PROBLEMS,
  type FeedbackIssue,
  type GameFeedbackSummary,
  type KnownGame,
  parseCatalog,
  parseFeedbackIssueBody,
  PROBLEM_LABELS,
  summarizeFeedback,
  VERDICT_LABELS,
} from "../packages/core/src/index";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_REPO = "AsunaLLC/asunagamer";
const DEFAULT_CATALOG = "https://asunallc.github.io/asunagamer/cdn/daily/catalog.json";
const GH_FIELDS = "number,body,url,createdAt,author";

const { values: args } = parseArgs({
  options: {
    repo: { type: "string", default: process.env.FEEDBACK_REPO ?? DEFAULT_REPO },
    game: { type: "string" },
    state: { type: "string", default: "all" },
    limit: { type: "string", default: "1000" },
    input: { type: "string" },
    catalog: { type: "string", default: DEFAULT_CATALOG },
    json: { type: "boolean", default: false },
    markdown: { type: "boolean", default: false },
    ledger: { type: "boolean", default: false },
  },
});

function fail(message: string): never {
  console.error(`feedback: ${message}`);
  process.exit(1);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function loadRawIssues(): unknown {
  if (args.input) return JSON.parse(readFileSync(args.input, "utf8"));
  if (!["open", "closed", "all"].includes(args.state)) fail("--state must be open, closed or all");
  if (!/^[1-9]\d*$/.test(args.limit)) fail("--limit must be a positive integer");
  try {
    const out = execFileSync(
      "gh",
      ["issue", "list", "--repo", args.repo, "--label", FEEDBACK_LABEL, "--state", args.state, "--limit", args.limit, "--json", GH_FIELDS],
      { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 },
    );
    return JSON.parse(out);
  } catch (err) {
    fail(`could not list issues with the GitHub CLI (is it installed and logged in?): ${(err as Error).message}`);
  }
}

/** Published games, so the ones nobody flagged still count as keeps. */
async function loadKnownGames(): Promise<KnownGame[]> {
  try {
    const source = args.catalog;
    const raw: unknown = /^https?:\/\//.test(source)
      ? await (await fetch(source, { cache: "no-store" })).json()
      : JSON.parse(readFileSync(source, "utf8"));
    return parseCatalog(raw).days.flatMap((d) =>
      d.puzzles.map((p) => ({ gameId: p.game.id, gameTitle: p.title, puzzleNumber: d.puzzleNumber })),
    );
  } catch (err) {
    const dir = join(root, "content", "daily");
    console.error(`feedback: could not read the catalog (${(err as Error).message}); using the queue in content/daily/.`);
    return existsSync(dir)
      ? readdirSync(dir)
          .filter((f) => f.endsWith(".json"))
          .flatMap((f) => {
            const day = JSON.parse(readFileSync(join(dir, f), "utf8")) as { puzzles?: { game?: unknown }[] };
            return (day.puzzles ?? []).flatMap((p) => (typeof p.game === "string" ? [{ gameId: p.game }] : []));
          })
          .filter((g, i, all) => all.findIndex((o) => o.gameId === g.gameId) === i)
      : [];
  }
}

function toFeedbackIssues(raw: unknown): { issues: FeedbackIssue[]; skipped: number[] } {
  if (!Array.isArray(raw)) fail("expected a JSON array of issues");
  const issues: FeedbackIssue[] = [];
  const skipped: number[] = [];
  for (const item of raw) {
    if (!isRecord(item) || !Number.isInteger(item.number) || typeof item.body !== "string") continue;
    const number = item.number as number;
    const report = parseFeedbackIssueBody(item.body);
    if (!report) {
      skipped.push(number);
      continue;
    }
    issues.push({
      number,
      url: typeof item.url === "string" ? item.url : "",
      author: isRecord(item.author) && typeof item.author.login === "string" ? item.author.login : "unknown",
      createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
      report,
    });
  }
  return { issues, skipped };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const name = (s: GameFeedbackSummary) => s.gameTitle ?? s.gameId;

/** "Too long 2, Not fun 1": flagged problems, most common first. */
function problemList(s: GameFeedbackSummary): string {
  return (
    FEEDBACK_PROBLEMS.filter((p) => s.problems[p] > 0)
      .sort((a, b) => s.problems[b] - s.problems[a])
      .map((p) => `${PROBLEM_LABELS[p]} ${s.problems[p]}`)
      .join(", ") || "no problems picked"
  );
}

function leaningLabel(s: GameFeedbackSummary): string {
  if (s.leaning === "keep") return "Keep";
  return s.leaning === "split" ? "Split" : VERDICT_LABELS[s.leaning];
}

const versionsOf = (s: GameFeedbackSummary) => (s.versions.length ? ` on v${s.versions.join(", v")}` : "");
const verdictTally = (s: GameFeedbackSummary) => `Fix ${s.verdicts.fix} / Cut ${s.verdicts.cut}`;

function formatText(flagged: GameFeedbackSummary[], kept: GameFeedbackSummary[]): string {
  const reports = flagged.reduce((n, s) => n + s.reports, 0);
  const testers = new Set(flagged.flatMap((s) => s.testers)).size;
  const lines = [
    `Playtest feedback on ${args.repo}: ${plural(reports, "report")} from ${plural(testers, "tester")}. ` +
      `${plural(flagged.length, "game")} flagged, ${kept.length} implicitly kept.`,
  ];
  for (const s of flagged) {
    lines.push(
      "",
      `#${s.puzzleNumber ?? "?"} ${name(s)} (${s.gameId})${versionsOf(s)}`,
      `  ${plural(s.reports, "report")} · ${verdictTally(s)} · leaning ${leaningLabel(s)}`,
      `  What's off: ${problemList(s)}`,
    );
    for (const n of s.notes) lines.push(`    - "${oneLine(n.text)}" (${n.author}, #${n.issue}${n.level ? `, spin ${n.level}` : ""})`);
  }
  if (kept.length) {
    lines.push("", `Implicitly kept (no complaints): ${kept.map((s) => `${name(s)}${s.puzzleNumber ? ` #${s.puzzleNumber}` : ""}`).join(", ")}`);
  }
  return lines.join("\n");
}

function formatMarkdown(flagged: GameFeedbackSummary[], kept: GameFeedbackSummary[]): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|");
  const lines: string[] = [];
  if (flagged.length) {
    lines.push(
      "| Puzzle | Game | Versions | Reports | Fix / Cut | Leaning | What's off | Issues |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
    );
    for (const s of flagged) {
      lines.push(
        `| ${s.puzzleNumber ?? "-"} | ${cell(name(s))} (\`${s.gameId}\`) | ${s.versions.join(", ") || "-"} | ${s.reports} | ${s.verdicts.fix} / ${s.verdicts.cut} | ${leaningLabel(s)} | ${problemList(s)} | ${s.issues.map((n) => `#${n}`).join(", ")} |`,
      );
    }
  } else {
    lines.push("No game has been flagged.");
  }
  if (kept.length) lines.push("", `**Implicitly kept** (no complaints): ${kept.map((s) => `${name(s)} (\`${s.gameId}\`)`).join(", ")}`);
  const noted = flagged.filter((s) => s.notes.length > 0);
  if (noted.length) {
    lines.push("", "### Tester notes");
    for (const s of noted) {
      lines.push("", `**${name(s)}** (\`${s.gameId}\`)`, "");
      for (const n of s.notes) lines.push(`- "${oneLine(n.text)}" (@${n.author}, #${n.issue}${n.version ? `, v${n.version}` : ""})`);
    }
  }
  return lines.join("\n");
}

/** One line for a flagged game's ledger `feedback`; `pnpm ledger --sync-feedback` relies on the prefix. */
function ledgerLine(s: GameFeedbackSummary): string {
  const notes = s.notes.map((n) => `"${oneLine(n.text)}" (@${n.author}, #${n.issue})`).join("; ");
  return `Playtest: ${plural(s.reports, "report")}${versionsOf(s)} (${verdictTally(s)}): ${problemList(s)}.${notes ? ` Notes: ${notes}.` : ""}`;
}

async function main() {
  const { issues, skipped } = toFeedbackIssues(loadRawIssues());
  if (skipped.length) console.error(`feedback: skipped issues without a valid game id: ${skipped.map((n) => `#${n}`).join(", ")}`);

  const all = summarizeFeedback(issues, await loadKnownGames());
  const summaries = args.game ? all.filter((s) => s.gameId === args.game) : all;
  const flagged = summaries.filter((s) => s.reports > 0);
  const kept = summaries.filter((s) => s.reports === 0);

  if (args.json) console.log(JSON.stringify(summaries, null, 2));
  else if (args.ledger) console.log(JSON.stringify(Object.fromEntries(flagged.map((s) => [s.gameId, ledgerLine(s)])), null, 2));
  else if (args.markdown) console.log(formatMarkdown(flagged, kept));
  else console.log(formatText(flagged, kept));
}

main().catch((err: unknown) => fail((err as Error).message));

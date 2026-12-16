/**
 * Summarize playtest feedback per game. Testers send it from the results
 * screen as prefilled GitHub issues (.github/ISSUE_TEMPLATE/game-feedback.yml,
 * label `feedback`); this reads them back with the GitHub CLI.
 *
 *   pnpm feedback                      text summary of every game
 *   pnpm feedback --markdown           Markdown table + notes (for the game ledger)
 *   pnpm feedback --json               GameFeedbackSummary[] as JSON
 *   pnpm feedback --ledger             { "<game-id>": "<one line>" } for game-ledger.json `feedback`
 *   pnpm feedback --game pounce        one game only
 *   pnpm feedback --state open         only open issues (default: all)
 *   pnpm feedback --repo owner/name    another repository
 *   pnpm feedback --input issues.json  read saved `gh issue list --json number,body,url,createdAt,author` output
 *
 * A tester who sends feedback on the same game twice counts once (their latest).
 * Needs `gh auth login` unless --input is given.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  FEEDBACK_LABEL,
  type FeedbackIssue,
  type GameFeedbackSummary,
  parseFeedbackIssueBody,
  summarizeFeedback,
  VERDICT_LABELS,
  VERDICTS,
} from "../packages/core/src/index";

const DEFAULT_REPO = "AsunaLLC/asunagamer";
const GH_FIELDS = "number,body,url,createdAt,author";

const { values: args } = parseArgs({
  options: {
    repo: { type: "string", default: process.env.FEEDBACK_REPO ?? DEFAULT_REPO },
    game: { type: "string" },
    state: { type: "string", default: "all" },
    limit: { type: "string", default: "1000" },
    input: { type: "string" },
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
    const author = isRecord(item.author) && typeof item.author.login === "string" ? item.author.login : "unknown";
    issues.push({
      number,
      url: typeof item.url === "string" ? item.url : "",
      author,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
      report,
    });
  }
  return { issues, skipped };
}

const orDash = (v: number | null, suffix = "") => (v === null ? "-" : `${v}${suffix}`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

function leaningLabel(s: GameFeedbackSummary): string {
  if (s.leaning === null) return "-";
  return s.leaning === "split" ? "Split" : VERDICT_LABELS[s.leaning];
}

function gameName(s: GameFeedbackSummary): string {
  return s.gameTitle ? `${s.gameTitle} (${s.gameId})` : s.gameId;
}

function formatText(summaries: GameFeedbackSummary[], issueCount: number): string {
  const testers = new Set(summaries.flatMap((s) => s.testers)).size;
  const responses = summaries.reduce((n, s) => n + s.responses, 0);
  const lines = [
    `Playtest feedback on ${args.repo}: ${plural(responses, "response")} from ${plural(testers, "tester")} across ${plural(summaries.length, "game")} (${plural(issueCount, "issue")}).`,
  ];
  for (const s of summaries) {
    lines.push(
      "",
      `#${s.puzzleNumber ?? "?"} ${gameName(s)}${s.versions.length ? ` · v${s.versions.join(", v")}` : ""}`,
      `  ${plural(s.responses, "response")} · fun ${orDash(s.funAverage, "/5")} · play again ${orDash(s.playAgainPct, "%")} · rules clear ${orDash(s.rulesClearPct, "%")}`,
      `  Verdict: ${VERDICTS.map((v) => `${VERDICT_LABELS[v]} ${s.verdicts[v]}`).join(" · ")} (leaning ${leaningLabel(s)})`,
      `  Difficulty: ${DIFFICULTIES.map((d) => `${DIFFICULTY_LABELS[d]} ${s.difficulty[d]}`).join(" · ")}`,
    );
    if (s.notes.length) {
      lines.push("  Notes:");
      for (const n of s.notes) lines.push(`    - "${oneLine(n.text)}" (${n.author}, #${n.issue})`);
    }
  }
  return lines.join("\n");
}

function formatMarkdown(summaries: GameFeedbackSummary[]): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|");
  const lines = [
    "| Puzzle | Game | Versions | Responses | Fun (1-5) | Play again | Rules clear | Easy / Right / Hard | Keep / Fix / Cut | Leaning | Issues |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const s of summaries) {
    lines.push(
      `| ${s.puzzleNumber ?? "-"} | ${cell(s.gameTitle ?? s.gameId)} (\`${s.gameId}\`) | ${s.versions.join(", ") || "-"} | ${s.responses} | ${orDash(s.funAverage)} | ${orDash(s.playAgainPct, "%")} | ${orDash(s.rulesClearPct, "%")} | ${DIFFICULTIES.map((d) => s.difficulty[d]).join(" / ")} | ${VERDICTS.map((v) => s.verdicts[v]).join(" / ")} | ${leaningLabel(s)} | ${s.issues.map((n) => `#${n}`).join(", ")} |`,
    );
  }
  const noted = summaries.filter((s) => s.notes.length > 0);
  if (noted.length) {
    lines.push("", "### Tester notes");
    for (const s of noted) {
      lines.push("", `**${s.gameTitle ?? s.gameId}** (\`${s.gameId}\`)`, "");
      for (const n of s.notes) {
        lines.push(`- "${oneLine(n.text)}" (@${n.author}, #${n.issue}${n.version ? `, v${n.version}` : ""})`);
      }
    }
  }
  return lines.join("\n");
}

/** One line for a ledger entry's `feedback`: counts, averages and every note, with issue refs. */
function ledgerLine(s: GameFeedbackSummary): string {
  const parts = [
    `fun ${orDash(s.funAverage, "/5")}`,
    `play again ${orDash(s.playAgainPct, "%")}`,
    `rules clear ${orDash(s.rulesClearPct, "%")}`,
    `difficulty ${DIFFICULTIES.map((d) => `${s.difficulty[d]} ${DIFFICULTY_LABELS[d].toLowerCase()}`).join(" / ")}`,
    `verdicts ${VERDICTS.map((v) => `${VERDICT_LABELS[v]} ${s.verdicts[v]}`).join(" / ")}`,
  ];
  const versions = s.versions.length ? ` on v${s.versions.join(", v")}` : "";
  const notes = s.notes.map((n) => `"${oneLine(n.text)}" (@${n.author}, #${n.issue})`).join("; ");
  return `Playtest: ${plural(s.responses, "rating")}${versions}: ${parts.join(", ")}.${notes ? ` Notes: ${notes}.` : ""}`;
}

const { issues, skipped } = toFeedbackIssues(loadRawIssues());
const scoped = args.game ? issues.filter((i) => i.report.gameId === args.game) : issues;
const summaries = summarizeFeedback(scoped);

if (skipped.length) console.error(`feedback: skipped issues without a valid game id: ${skipped.map((n) => `#${n}`).join(", ")}`);

if (args.json) console.log(JSON.stringify(summaries, null, 2));
else if (args.ledger) console.log(JSON.stringify(Object.fromEntries(summaries.map((s) => [s.gameId, ledgerLine(s)])), null, 2));
else if (summaries.length === 0) console.log(`No playtest feedback${args.game ? ` for ${args.game}` : ""} on ${args.repo} yet.`);
else if (args.markdown) console.log(formatMarkdown(summaries));
else console.log(formatText(summaries, scoped.length));

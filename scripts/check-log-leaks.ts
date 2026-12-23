/**
 * Guard: do these logs or artifacts give away a day that isn't live yet?
 * Scans files and folders (text only; ANSI codes stripped) for the strings in
 * scripts/unreleased.ts and for lines pairing an unreleased day number with a
 * game. Reports file, line and day only, never the text. Exits 1 on a find.
 *
 *   pnpm leaks:check <file|dir>...           # judged as of now
 *   pnpm leaks:check --now <iso> <file|dir>  # as of when the run happened
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { leakMatcher, unreleased } from "./unreleased";

const { values: args, positionals } = parseArgs({ options: { now: { type: "string" } }, allowPositionals: true });
if (positionals.length === 0) {
  console.error("usage: pnpm leaks:check [--now <iso>] <file|dir>...");
  process.exit(2);
}

const BINARY = /\.(png|jpe?g|gif|webp|zip|gz|br|woff2?|ttf|ico|webm|mp4)$/i;

const skipped: string[] = [];

function files(path: string): string[] {
  if (statSync(path).isDirectory()) return readdirSync(path).flatMap((f) => files(join(path, f)));
  if (!BINARY.test(path)) return [path];
  skipped.push(path);
  return [];
}

async function main(): Promise<void> {
  const u = await unreleased(args.now ? new Date(args.now) : new Date());
  const match = leakMatcher(u);
  const finds: string[] = [];
  for (const file of positionals.flatMap(files)) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        const hit = match(line);
        if (hit) finds.push(`${file}:${i + 1}: ${hit.kind === "content" ? "content" : "games"} of unreleased day #${hit.day}`);
      });
  }
  console.log(`Checked against ${u.secrets.length} phrases and ${u.words.length} words from days after #${u.cutoff}.`);
  if (skipped.length) console.log(`Not scanned (binary): ${skipped.length} file(s), e.g. ${skipped.slice(0, 3).join(", ")}`);
  if (finds.length === 0) {
    console.log("No unreleased content found.");
    return;
  }
  console.error(`Unreleased content in ${finds.length} line(s):`);
  for (const f of finds.slice(0, 200)) console.error(`- ${f}`);
  process.exit(1);
}

void main();

/**
 * Pipe a step's output through this before it reaches a public Actions log:
 * it hides any day that isn't live on purrhaps.io yet (scripts/unreleased.ts).
 *
 *   pnpm check 2>&1 | pnpm -s redact          # (bash -o pipefail)
 *   pnpm -s redact --files apps/web/test-results   # redact text files in place, before upload
 *
 * Fails closed: if the content can't be read, every line is hidden.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { lineRedactor, unreleased } from "./unreleased";

const BINARY = /\.(png|jpe?g|gif|webp|zip|gz|br|woff2?|ttf|ico|webm|mp4)$/i;

function files(path: string): string[] {
  if (!statSync(path, { throwIfNoEntry: false })) return [];
  if (statSync(path).isDirectory()) return readdirSync(path).flatMap((f) => files(join(path, f)));
  return [path];
}

async function main(): Promise<void> {
  let redact: (line: string) => string;
  try {
    redact = lineRedactor(await unreleased());
  } catch {
    redact = () => "[hidden: could not read the puzzle queue to redact this log]";
    process.exitCode = 1;
  }
  const i = process.argv.indexOf("--files");
  if (i >= 0) {
    for (const file of process.argv.slice(i + 1).flatMap(files)) {
      if (BINARY.test(file)) {
        writeFileSync(file, ""); // images and traces can't be redacted: drop their contents
        continue;
      }
      const text = readFileSync(file, "utf8");
      const out = text.split("\n").map(redact).join("\n");
      if (out !== text) writeFileSync(file, out);
    }
    return;
  }
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY })) {
    process.stdout.write(`${redact(line)}\n`);
  }
}

void main();

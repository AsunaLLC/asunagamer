/**
 * Vertical spacing comes from the theme's spacing tokens (docs/spacing.md),
 * never from a raw length picked by eye.
 *
 * In host and shared-package CSS, the vertical parts of `margin`, `padding`
 * (top and bottom), `margin-block` / `padding-block` and their `-top` /
 * `-bottom` longhands, and every `gap` / `row-gap`, must be one of:
 *   - `0` or `auto`
 *   - a `var(--pp-space-*)` token, or `env(safe-area-inset-*)`
 *   - `calc()` / `max()` / `min()` / `clamp()` built only from those
 *   - a negative offset (an overlap, not a space) or a 1-2px hairline nudge
 * A declaration that truly needs something else says why on the same line:
 * `margin: 0.18em auto; /* spacing: half-leading of the title it stands in for *\/`.
 *
 * Games are held to the same rule, with a ratchet while they are converted:
 * scripts/spacing-baseline.json lists each unconverted game's count of raw
 * spaces. A game fails when it has more than its baseline; a game missing
 * from the file (or at 0) must have none. Lower a game's number as you fix
 * it, and delete its entry at 0; when the file is empty, delete it.
 *
 * Usage: pnpm lint:spacing            (host, shared and game CSS)
 *        pnpm lint:spacing --games    (also prints every game's count)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOST = ["apps/web/src", "packages/game-kit/src", "packages/play/src", "packages/theme/src"];
const SKIP_DIRS = new Set(["node_modules", "dist", ".turbo", ".next", "out"]);

const PROPERTY =
  /(?:^|[;{\s])(margin|padding|gap|row-gap|(?:margin|padding)-(?:top|bottom|block|block-start|block-end))\s*:\s*([^;{}]+?)\s*(?:!important\s*)?(?:;|$|(?=\}))/g;
const LENGTH = /(?<![\w.-])-?(?:[0-9]*\.)?[0-9]+(?:px|rem|em|vh|dvh|svh|lvh|vw|%)/g;

export interface SpacingViolation {
  file: string;
  line: number;
  declaration: string;
}

/** Split a value on top-level spaces: `calc(1px + 2px) 4px` is two parts. */
function parts(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of value.trim()) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (current) out.push(current);
      current = "";
    } else current += ch;
  }
  if (current) out.push(current);
  return out;
}

/** The parts of a declaration that set vertical space. `gap` sets both axes, so all of it counts. */
function verticalParts(property: string, value: string): string[] {
  const p = parts(value);
  if (property === "margin" || property === "padding") return p.length >= 3 ? [p[0]!, p[2]!] : [p[0]!];
  return p;
}

/** A var() token (with any fallback) is fine; strip them so only raw lengths remain. */
function withoutVars(value: string): string {
  let out = value;
  for (let prev = ""; prev !== out; ) {
    prev = out;
    out = out.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "0").replace(/env\([^()]*\)/g, "0");
  }
  return out;
}

export function isTokenSpace(part: string): boolean {
  if (/^(?:0|auto|inherit|initial|unset|normal)$/.test(part)) return true;
  const raw = withoutVars(part);
  for (const [length] of raw.matchAll(LENGTH)) {
    if (length.startsWith("-")) continue; // an overlap, not a space
    if (/^(?:0|1|2)px$/.test(length) || /^0(?:\.0+)?[a-z%]+$/.test(length)) continue; // hairline nudges
    return false;
  }
  return true;
}

/** Comments are blanked except `spacing:` reasons, which mark their line as explained. */
export function findRawSpacing(source: string, file = "x.css"): SpacingViolation[] {
  const explained = new Set<number>();
  const code = source.replace(/\/\*[\s\S]*?\*\//g, (comment, offset: number) => {
    if (/^\/\*\s*spacing:/.test(comment)) explained.add(source.slice(0, offset).split("\n").length);
    return comment.replace(/[^\n]/g, " ");
  });
  const found: SpacingViolation[] = [];
  code.split("\n").forEach((text, i) => {
    if (explained.has(i + 1)) return;
    for (const [, property, value] of text.matchAll(PROPERTY)) {
      if (!verticalParts(property!, value!).every(isTokenSpace)) {
        found.push({ file, line: i + 1, declaration: `${property}: ${value!.trim()}` });
      }
    }
  });
  return found;
}

function* cssFiles(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* cssFiles(full);
    else if (entry.name.endsWith(".css")) yield full;
  }
}

function scan(dirs: readonly string[]): SpacingViolation[] {
  return dirs.flatMap((dir) =>
    [...cssFiles(path.join(ROOT, dir))].flatMap((file) => findRawSpacing(fs.readFileSync(file, "utf8"), path.relative(ROOT, file))),
  );
}

const BASELINE = path.join(ROOT, "scripts/spacing-baseline.json");

function readBaseline(): Record<string, number> {
  return fs.existsSync(BASELINE) ? (JSON.parse(fs.readFileSync(BASELINE, "utf8")) as Record<string, number>) : {};
}

const HOW = "Pick a --pp-space-* token by relationship (docs/spacing.md), or explain the exception on the same line with /* spacing: why */.";

function main() {
  let failed = false;
  const host = scan(HOST);
  for (const v of host) console.error(`${v.file}:${v.line}  ${v.declaration}`);
  if (host.length) {
    console.error(`\n${host.length} raw vertical space(s) in host and shared CSS. ${HOW}\n`);
    failed = true;
  } else console.log("Host and shared CSS take every vertical space from the spacing tokens.");

  const baseline = readBaseline();
  const games = fs.readdirSync(path.join(ROOT, "games")).filter((g) => fs.existsSync(path.join(ROOT, "games", g, "src"))).sort();
  const lower: string[] = [];
  for (const game of games) {
    const found = scan([`games/${game}/src`]);
    const allowed = baseline[game] ?? 0;
    if (process.argv.includes("--games") && found.length) console.log(`  ${game}: ${found.length} (baseline ${allowed})`);
    if (found.length > allowed) {
      for (const v of found) console.error(`${v.file}:${v.line}  ${v.declaration}`);
      console.error(`\n${game}: ${found.length} raw vertical space(s), baseline ${allowed}. ${HOW}\n`);
      failed = true;
    } else if (found.length < allowed) lower.push(`${game} ${allowed} -> ${found.length}`);
  }
  for (const game of Object.keys(baseline)) if (!games.includes(game)) lower.push(`${game} (gone)`);
  if (lower.length) {
    console.log(`Spacing baseline can go down (scripts/spacing-baseline.json; delete an entry at 0): ${lower.join(", ")}`);
  }
  const pending = Object.values(baseline).filter((n) => n > 0).length;
  if (!failed) console.log(pending ? `Game CSS holds its spacing baseline (${pending} game(s) still converting).` : "Game CSS takes every vertical space from the spacing tokens.");
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();

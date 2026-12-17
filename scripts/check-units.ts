/**
 * Games must not size anything from the frame's height. A game's frame grows
 * to fit its content, so inside it `100vh` and `@media (max-height: …)`
 * measure the frame, not the screen: every time the frame grows they change,
 * and the game reflows (layout shift, and frames that never stop growing).
 *
 * - No viewport-height units (`vh`, `dvh`, `svh`, `lvh`). Use the host's
 *   screen height: `var(--pp-viewport-height)` or `calc(N * var(--pp-vh, 1vh))`.
 *   A viewport unit is allowed only as the fallback of those two variables.
 * - No height, aspect-ratio or orientation media queries (CSS `@media` or
 *   `matchMedia`). Use `whenShortScreen` from `@purrhaps/play/screen`.
 *
 * Checks games/*\/src, games/*\/index.html and the shared game packages.
 * Usage: pnpm lint:units
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN = ["games", "packages/play/src", "packages/game-kit/src"];
const SKIP_DIRS = new Set(["node_modules", "dist", ".turbo"]);
const EXTENSIONS = /\.(?:css|ts|html)$/;

/** `var(--pp-vh, 1vh)` and `var(--pp-viewport-height, 100dvh)`: the only allowed viewport units. */
const FALLBACK = /var\(\s*--pp-(?:vh|viewport-height)\s*,\s*[0-9.]+[dsl]?vh\s*\)/g;
const UNIT = /(?<![\w.-])(?:[0-9]*\.)?[0-9]+[dsl]?vh\b/g;

/** Media features that depend on the frame's height. Width queries are fine: the frame is as wide as the screen. */
const HEIGHT_QUERY = /(?:@media|matchMedia\s*\()[^{;]*?\b((?:(?:min|max)-)?(?:device-)?(?:height|aspect-ratio)|orientation)\b/g;

export interface UnitViolation {
  file: string;
  line: number;
  unit: string;
}

/** Comments may talk about `100vh`; only code counts. Keeps line breaks so line numbers hold. */
function stripComments(source: string, file: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  let out = source.replace(/\/\*[\s\S]*?\*\//g, blank);
  if (file.endsWith(".html")) out = out.replace(/<!--[\s\S]*?-->/g, blank);
  if (file.endsWith(".ts")) out = out.replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, lead: string) => lead + blank(m.slice(lead.length)));
  return out;
}

export function findViewportUnits(source: string, file = "x.css"): UnitViolation[] {
  const lines = stripComments(source, file).split("\n");
  const found: UnitViolation[] = [];
  lines.forEach((text, i) => {
    for (const match of text.replace(FALLBACK, "").matchAll(UNIT)) found.push({ file, line: i + 1, unit: match[0] });
    for (const match of text.matchAll(HEIGHT_QUERY)) found.push({ file, line: i + 1, unit: `media (${match[1]})` });
  });
  return found;
}

function* walk(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (EXTENSIONS.test(entry.name) && !/\.(?:test|spec)\.ts$/.test(entry.name)) yield full;
  }
}

function main() {
  const violations: UnitViolation[] = [];
  for (const dir of SCAN) {
    for (const file of walk(path.join(ROOT, dir))) {
      violations.push(...findViewportUnits(fs.readFileSync(file, "utf8"), path.relative(ROOT, file)));
    }
  }
  if (violations.length === 0) {
    console.log("No frame-height units or media queries in game code.");
    return;
  }
  for (const v of violations) console.error(`${v.file}:${v.line}  ${v.unit}`);
  console.error(
    `\n${violations.length} frame-height unit(s) or media queries in game code. The frame grows to fit the game, so ` +
      "these change as it grows and the game reflows. Use var(--pp-viewport-height), calc(N * var(--pp-vh, 1vh)) " +
      "or whenShortScreen from @purrhaps/play/screen instead.",
  );
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

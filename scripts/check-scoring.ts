/**
 * Score-ladder check (docs/creating-a-game.md, "Scoring & Result Standard").
 *
 * The score alone decides a result's tier: 0 is Knocked off, anything else a
 * win. So no game decides won or lost itself: it passes its 0..100 score to
 * `grade` from `@purrhaps/play/grade`, which sets `outcome`. And every game
 * proves its ladder with `src/ladder.test.ts` (`describeLadder` from
 * `@purrhaps/play/testing`).
 *
 * Fails when, outside tests, a game's source sets an `outcome` property
 * itself, never imports `@purrhaps/play/grade`, or has no ladder test.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const gamesDir = path.join(root, "games");

interface Problem {
  where: string;
  reason: string;
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : sourceFiles(full);
    return /\.ts$/.test(e.name) && !/\.(test|spec)\.ts$/.test(e.name) ? [full] : [];
  });
}

/** Bot and simulation files only read outcomes; they never send one. */
const isSim = (file: string) => /(^|\/)(sim|bots?)\.ts$/.test(file);

export function checkFile(file: string, text: string): Problem[] {
  if (isSim(file)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const problems: Problem[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && ts.isIdentifier(node.name) && node.name.text === "outcome") {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
      problems.push({
        where: `${path.relative(root, file)}:${line + 1}`,
        reason: "sets outcome itself; spread grade({ score, perfect }) from @purrhaps/play/grade instead",
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return problems;
}

function main() {
  const problems: Problem[] = [];
  for (const game of fs.readdirSync(gamesDir).sort()) {
    const src = path.join(gamesDir, game, "src");
    if (!fs.existsSync(path.join(gamesDir, game, "package.json")) || !fs.existsSync(src)) continue;
    const files = sourceFiles(src);
    const texts = files.map((f) => fs.readFileSync(f, "utf8"));
    files.forEach((f, i) => problems.push(...checkFile(f, texts[i]!)));
    if (!texts.some((t) => t.includes('"@purrhaps/play/grade"'))) {
      problems.push({ where: `games/${game}`, reason: "never imports @purrhaps/play/grade to set its outcome" });
    }
    if (!fs.existsSync(path.join(src, "ladder.test.ts"))) {
      problems.push({ where: `games/${game}`, reason: "has no src/ladder.test.ts (describeLadder from @purrhaps/play/testing)" });
    }
  }
  if (problems.length) {
    for (const p of problems) console.error(`${p.where}: ${p.reason}`);
    console.error(`\nScore-ladder check failed: ${problems.length} problem(s). See docs/creating-a-game.md, "Scoring & Result Standard".`);
    process.exit(1);
  }
  console.log("Score-ladder check passed.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();

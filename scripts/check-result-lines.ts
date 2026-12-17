/**
 * Result-line check (docs/creating-a-game.md, "Result lines").
 *
 * Every game's `scoreLabel` is one number in one of the standard formats, built
 * by the helpers in `@purrhaps/play/labels` (triesLabel, parLabel, countLabel,
 * percentLabel, scoreOnlyLabel, outOfPlaceLabel, OUT_OF_TRIES). A game never
 * writes its own wording, so labels can't drift back into "24/28 pairs" or
 * "· Purrfect!".
 *
 * Fails when, outside tests, a `scoreLabel` value (property, variable or a
 * function named scoreLabel) contains a string or template literal, or when a
 * game never imports the labels module.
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

const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);
const HELPERS = new Set(["triesLabel", "parLabel", "countLabel", "percentLabel", "scoreOnlyLabel", "outOfPlaceLabel"]);

/**
 * A string or template literal inside `node` that isn't a helper's argument
 * (units like "accuracy" or ["scan", "scans"] are fine): hand-written wording.
 */
function literalIn(node: ts.Node): ts.Node | null {
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && HELPERS.has(node.expression.text)) return null;
  if (ts.isBinaryExpression(node) && COMPARISONS.has(node.operatorToken.kind)) return null; // outcome === "lost"
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) return node;
  return ts.forEachChild(node, literalIn) ?? null;
}

const named = (name: ts.Node | undefined) => !!name && ts.isIdentifier(name) && name.text === "scoreLabel";

export function checkFile(file: string, text: string): Problem[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const problems: Problem[] = [];
  const flag = (node: ts.Node, what: string) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
    problems.push({
      where: `${path.relative(root, file)}:${line + 1}`,
      reason: `${what} writes its own wording; use a helper from @purrhaps/play/labels`,
    });
  };
  const visit = (node: ts.Node) => {
    if ((ts.isPropertyAssignment(node) || ts.isVariableDeclaration(node)) && named(node.name) && node.initializer) {
      const lit = literalIn(node.initializer);
      if (lit) flag(lit, "scoreLabel");
    }
    if ((ts.isFunctionDeclaration(node) || ts.isArrowFunction(node)) && node.body) {
      const fnName = ts.isFunctionDeclaration(node) ? node.name
        : ts.isVariableDeclaration(node.parent) ? node.parent.name : undefined;
      if (named(fnName)) {
        const lit = literalIn(node.body);
        if (lit) flag(lit, "function scoreLabel");
      }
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
    if (!fs.existsSync(src)) continue;
    const files = sourceFiles(src);
    const texts = files.map((f) => fs.readFileSync(f, "utf8"));
    files.forEach((f, i) => problems.push(...checkFile(f, texts[i]!)));
    if (!texts.some((t) => t.includes('"@purrhaps/play/labels"'))) {
      problems.push({ where: `games/${game}`, reason: "never imports @purrhaps/play/labels for its scoreLabel" });
    }
  }
  if (problems.length) {
    for (const p of problems) console.error(`${p.where}: ${p.reason}`);
    console.error(`\nResult-line check failed: ${problems.length} problem(s). See docs/creating-a-game.md, "Result lines".`);
    process.exit(1);
  }
  console.log("Result-line check passed.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();

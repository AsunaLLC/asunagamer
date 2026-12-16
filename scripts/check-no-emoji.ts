/**
 * Automated Purrhaps no-emoji check.
 *
 * Rule: Emoji are ONLY allowed in copied/shared result text (`shareBody` and
 * host share-text builders) and their definitions (`SHARE_EMOJI` / `PAW` in
 * `@purrhaps/theme`). Emoji are forbidden everywhere else in UI source,
 * labels (`scoreLabel`), rules, taglines, intros, reviews, buttons, CSS, HTML,
 * and daily content JSON.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const EMOJI_RE = /(?:\p{Extended_Pictographic}|[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2})/gu;

const ROOT_DIRS = ["apps/web/src", "packages", "games", "content"] as const;
const SKIP_DIRS = new Set(["node_modules", ".next", "out", "dist", ".turbo", ".git", "public"]);
const SHARE_NAME_RE = /^(?:share|buildShare|formatShare|makeShare)/i;
const SHARE_PROP_RE = /^share(?:Body|Text|Card|Grid|Lines?)$/i;
const SHARE_CONST_RE = /(?:^SHARE_|_SHARE_)/i;
const SHARE_ONLY_IMPORTS = new Set(["PAW", "SHARE_EMOJI"]);

export interface Violation {
  file: string;
  line: number;
  column: number;
  reason: string;
  snippet: string;
}

function isTestFile(filePath: string): boolean {
  return /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(filePath);
}

function getPropertyNameText(name: ts.PropertyName): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return null;
}

function isExportedStatement(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  const mods = ts.getModifiers(node);
  return Boolean(mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function findEnclosingScope(decl: ts.VariableDeclaration): ts.Node {
  let cur: ts.Node | undefined = decl.parent;
  while (cur) {
    if (
      ts.isBlock(cur) ||
      ts.isSourceFile(cur) ||
      ts.isModuleBlock(cur) ||
      ts.isCaseClause(cur) ||
      ts.isDefaultClause(cur)
    ) {
      return cur;
    }
    cur = cur.parent;
  }
  return decl.getSourceFile();
}

function isIdentifierReference(id: ts.Identifier): boolean {
  const parent = id.parent;
  if (!parent) return false;
  if (ts.isImportClause(parent) || ts.isImportSpecifier(parent) || ts.isNamespaceImport(parent)) return false;
  if (ts.isExportSpecifier(parent)) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === id) return false;
  if (ts.isPropertyAssignment(parent) && parent.name === id) return false;
  if (ts.isVariableDeclaration(parent) && parent.name === id) return false;
  if (ts.isFunctionDeclaration(parent) && parent.name === id) return false;
  if (ts.isParameter(parent) && parent.name === id) return false;
  if (ts.isMethodDeclaration(parent) && parent.name === id) return false;
  if (
    ts.isTypeNode(parent) ||
    ts.isTypeAliasDeclaration(parent) ||
    ts.isInterfaceDeclaration(parent)
  ) {
    return false;
  }
  return true;
}

function collectReferences(scope: ts.Node, decl: ts.VariableDeclaration, name: string): ts.Identifier[] {
  const refs: ts.Identifier[] = [];
  function visit(node: ts.Node) {
    if (node === decl.name) return;
    if (ts.isIdentifier(node) && node.text === name && isIdentifierReference(node)) {
      refs.push(node);
    }
    ts.forEachChild(node, visit);
  }
  visit(scope);
  return refs;
}

function isInAllowedShareContext(
  node: ts.Node,
  relPath: string,
  visitedDecls: Set<ts.VariableDeclaration>,
  importedExternally: ReadonlySet<string>,
): boolean {
  let cur: ts.Node | undefined = node;
  while (cur) {
    if (ts.isPropertyAssignment(cur)) {
      const prop = getPropertyNameText(cur.name);
      if (prop && SHARE_PROP_RE.test(prop)) return true;
    }

    if (ts.isFunctionDeclaration(cur) && cur.name && SHARE_NAME_RE.test(cur.name.text)) {
      return true;
    }

    if (ts.isMethodDeclaration(cur)) {
      const prop = getPropertyNameText(cur.name);
      if (prop && SHARE_NAME_RE.test(prop)) return true;
    }

    if (ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name)) {
      const varName = cur.name.text;
      // Theme definitions of SHARE_EMOJI and PAW.
      if (relPath === "packages/theme/src/voice.ts" && SHARE_ONLY_IMPORTS.has(varName)) {
        return true;
      }
      if (SHARE_NAME_RE.test(varName) || SHARE_CONST_RE.test(varName)) {
        return true;
      }
      // A helper variable referenced ONLY inside share-text builders (and never imported by non-test UI code).
      const varStmt = cur.parent?.parent;
      const exported = varStmt !== undefined && ts.isVariableStatement(varStmt) && isExportedStatement(varStmt);
      const usedOutsideFile = exported && importedExternally.has(varName);
      if (!usedOutsideFile && !visitedDecls.has(cur)) {
        visitedDecls.add(cur);
        const scope = findEnclosingScope(cur);
        const refs = collectReferences(scope, cur, varName);
        if (
          refs.length > 0 &&
          refs.every((ref) => isInAllowedShareContext(ref, relPath, visitedDecls, importedExternally))
        ) {
          return true;
        }
      }
    }

    cur = cur.parent;
  }
  return false;
}

function lineColAt(text: string, index: number): { line: number; column: number } {
  const before = text.slice(0, index);
  const lines = before.split("\n");
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
}

function parseSourceFile(content: string, normalizedPath: string): ts.SourceFile {
  const ext = path.extname(normalizedPath).toLowerCase();
  const kind =
    ext === ".tsx"
      ? ts.ScriptKind.TSX
      : ext === ".jsx"
        ? ts.ScriptKind.JSX
        : ext === ".js" || ext === ".mjs"
          ? ts.ScriptKind.JS
          : ts.ScriptKind.TS;
  return ts.createSourceFile(normalizedPath, content, ts.ScriptTarget.Latest, true, kind);
}

function collectRelativeImports(sf: ts.SourceFile, normalizedPath: string): Array<{ targetBase: string; name: string }> {
  const dir = path.posix.dirname(normalizedPath);
  const out: Array<{ targetBase: string; name: string }> = [];
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue;
    const spec = stmt.moduleSpecifier.text;
    if (!spec.startsWith(".")) continue;
    const targetBase = path.posix.normalize(path.posix.join(dir, spec)).replace(/\.[cm]?[jt]sx?$/i, "");
    const bindings = stmt.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const el of bindings.elements) {
        out.push({ targetBase, name: el.propertyName?.text ?? el.name.text });
      }
    } else if (bindings && ts.isNamespaceImport(bindings)) {
      out.push({ targetBase, name: "*" });
    }
  }
  return out;
}

export function checkTypeScriptSource(
  content: string,
  relPath: string,
  importedExternally: ReadonlySet<string> = new Set(),
): Violation[] {
  const normalized = relPath.split(path.sep).join("/");
  const sf = parseSourceFile(content, normalized);

  // Track whether `PAW` or `SHARE_EMOJI` are imported from `@purrhaps/theme`.
  const importedShareSymbols = new Set<string>();
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt)) continue;
    if (!ts.isStringLiteral(stmt.moduleSpecifier) || stmt.moduleSpecifier.text !== "@purrhaps/theme") continue;
    const bindings = stmt.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const spec of bindings.elements) {
      const original = spec.propertyName?.text ?? spec.name.text;
      if (SHARE_ONLY_IMPORTS.has(original)) {
        importedShareSymbols.add(spec.name.text);
      }
    }
  }

  const violations: Violation[] = [];

  function report(node: ts.Node, reason: string) {
    const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    violations.push({
      file: normalized,
      line: pos.line + 1,
      column: pos.character + 1,
      reason,
      snippet: node.getText(sf).trim().slice(0, 100),
    });
  }

  function visit(node: ts.Node) {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      const matches = node.text.match(EMOJI_RE);
      if (matches && !isInAllowedShareContext(node, normalized, new Set(), importedExternally)) {
        report(node, `Emoji [${[...new Set(matches)].join("")}] used outside share text`);
      }
    } else if (
      ts.isIdentifier(node) &&
      importedShareSymbols.has(node.text) &&
      isIdentifierReference(node) &&
      !isInAllowedShareContext(node, normalized, new Set(), importedExternally)
    ) {
      report(node, `Share-only emoji constant \`${node.text}\` used outside share text (use SVG/CSS such as PAW_SVG in UI)`);
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);
  return violations;
}

export function checkMarkupOrCss(content: string, relPath: string, commentPattern: RegExp): Violation[] {
  const normalized = relPath.split(path.sep).join("/");
  // Replace comments with spaces/newlines of equal length so line/column numbers stay accurate.
  const stripped = content.replace(commentPattern, (match) => match.replace(/[^\n]/g, " "));
  const violations: Violation[] = [];
  for (const match of stripped.matchAll(EMOJI_RE)) {
    const idx = match.index ?? 0;
    const { line, column } = lineColAt(stripped, idx);
    const lineText = content.split(/\r?\n/)[line - 1]?.trim() ?? "";
    violations.push({
      file: normalized,
      line,
      column,
      reason: `Emoji [${match[0]}] used in UI asset`,
      snippet: lineText.slice(0, 100),
    });
  }
  return violations;
}

export function checkJsonSource(content: string, relPath: string): Violation[] {
  const normalized = relPath.split(path.sep).join("/");
  const violations: Violation[] = [];
  for (const match of content.matchAll(EMOJI_RE)) {
    const idx = match.index ?? 0;
    const { line, column } = lineColAt(content, idx);
    const lineText = content.split(/\r?\n/)[line - 1]?.trim() ?? "";
    violations.push({
      file: normalized,
      line,
      column,
      reason: `Emoji [${match[0]}] used in JSON metadata/content`,
      snippet: lineText.slice(0, 100),
    });
  }
  return violations;
}

function walkFiles(dir: string, out: string[]) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
}

export function scanRepository(rootDir: string): Violation[] {
  const files: string[] = [];
  for (const rel of ROOT_DIRS) walkFiles(path.join(rootDir, rel), files);

  const tsEntries: Array<{ rel: string; normalized: string; content: string }> = [];
  const externalImportsByBase = new Map<string, Set<string>>();
  const violations: Violation[] = [];

  for (const full of files) {
    const rel = path.relative(rootDir, full);
    if (isTestFile(rel)) continue;
    const ext = path.extname(rel).toLowerCase();
    if (!/\.(?:[cm]?[jt]sx?|css|html|json)$/.test(ext)) continue;

    const content = fs.readFileSync(full, "utf8");
    if (/\.(?:[cm]?[jt]sx?)$/.test(ext)) {
      const normalized = rel.split(path.sep).join("/");
      tsEntries.push({ rel, normalized, content });
      const sf = parseSourceFile(content, normalized);
      for (const imp of collectRelativeImports(sf, normalized)) {
        let set = externalImportsByBase.get(imp.targetBase);
        if (!set) {
          set = new Set();
          externalImportsByBase.set(imp.targetBase, set);
        }
        set.add(imp.name);
      }
    } else if (ext === ".css") {
      violations.push(...checkMarkupOrCss(content, rel, /\/\*[\s\S]*?\*\//g));
    } else if (ext === ".html") {
      violations.push(...checkMarkupOrCss(content, rel, /<!--[\s\S]*?-->/g));
    } else if (ext === ".json") {
      violations.push(...checkJsonSource(content, rel));
    }
  }

  for (const entry of tsEntries) {
    const base = entry.normalized.replace(/\.[cm]?[jt]sx?$/i, "");
    const imported = externalImportsByBase.get(base) ?? new Set<string>();
    const hasWildcard = imported.has("*");
    const effective = hasWildcard
      ? { has: () => true } as unknown as ReadonlySet<string>
      : imported;
    violations.push(...checkTypeScriptSource(entry.content, entry.rel, effective));
  }

  return violations;
}

const isEntrypoint = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const violations = scanRepository(rootDir);
  if (violations.length > 0) {
    console.error("No-emoji check failed! Emoji are allowed ONLY in copied/shared result text (shareBody / SHARE_EMOJI):\n");
    for (const v of violations) {
      console.error(`  ${v.file}:${v.line}:${v.column} — ${v.reason}`);
      console.error(`    ${v.snippet}`);
    }
    console.error(`\nFound ${violations.length} violation(s). Replace UI emoji with SVG/CSS (e.g. PAW_SVG from @purrhaps/theme).`);
    process.exit(1);
  }
  console.log("No-emoji check passed.");
}

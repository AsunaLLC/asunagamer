/**
 * The puzzle content lives in the private repo AsunaLLC/purrhaps-content,
 * checked out as the submodule content/ (docs/content.md).
 *
 *   node scripts/content.mjs init      check it out if it's missing; never fails (postinstall)
 *   node scripts/content.mjs require   exit 1 with a clear message when it's missing
 *   node scripts/content.mjs bump      move the pointer to the content repo's latest main
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_REPO = "AsunaLLC/purrhaps-content";
const MISSING = `content/ is empty. Puzzle content lives in the private repo ${CONTENT_REPO}, checked out as the submodule content/.
  With access: pnpm content:init (or git submodule update --init content).
  Without access: anything that reads puzzle content (pnpm check, pnpm test, pnpm build, e2e) can't run; typecheck and the lints still do.`;

export function hasContent() {
  return ["daily", "levels"].every((d) => existsSync(join(root, "content", d)) && readdirSync(join(root, "content", d)).length > 0);
}

function git(args, opts = {}) {
  return execFileSync("git", args, { cwd: root, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, ...opts });
}

const command = process.argv[2];
if (command === "init") {
  if (hasContent() || !existsSync(join(root, ".gitmodules")) || process.env.PURRHAPS_SKIP_CONTENT) process.exit(0);
  try {
    git(["submodule", "update", "--init", "content"], { stdio: "inherit" });
  } catch {
    console.warn(`\nWarning: could not check out content/.\n${MISSING}\n`);
  }
} else if (command === "require") {
  if (!hasContent()) {
    console.error(MISSING);
    process.exit(1);
  }
} else if (command === "bump") {
  const before = existsSync(join(root, "content", ".git")) ? git(["-C", "content", "rev-parse", "HEAD"], { encoding: "utf8" }).trim() : "";
  if (before && git(["-C", "content", "status", "--porcelain"], { encoding: "utf8" }).trim()) {
    console.error("content/ has uncommitted changes: commit and push them to the content repo first.");
    process.exit(1);
  }
  git(["submodule", "update", "--init", "--remote", "content"], { stdio: "inherit" });
  git(["add", "content"]);
  const after = git(["-C", "content", "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (before === after) console.log(`content/ is already at the content repo's main (${after.slice(0, 12)}).`);
  else {
    console.log(`content/ ${before.slice(0, 12) || "(none)"} -> ${after.slice(0, 12)}, staged. New in the content repo:`);
    if (before) git(["-C", "content", "log", "--oneline", `${before}..${after}`], { stdio: "inherit" });
    console.log("Run pnpm check, then commit the pointer.");
  }
} else {
  console.error("usage: node scripts/content.mjs init|require|bump");
  process.exit(2);
}

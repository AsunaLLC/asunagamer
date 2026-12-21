/**
 * The content/ submodule pointer may only move forward: a commit must point
 * at the same content commit as its base, or a descendant of it. Committing
 * an older pointer (easy after a rebase without `git submodule update`)
 * silently unpublishes every day queued since.
 *
 *   node scripts/check-content-pointer.mjs <base-commit> [<commit>=HEAD]
 *
 * CI passes the previous main tip on a push and the base branch on a pull
 * request. Needs content/ checked out with its history.
 */
import { execFileSync } from "node:child_process";

const [base, head = "HEAD"] = process.argv.slice(2);
if (!base) {
  console.error("usage: node scripts/check-content-pointer.mjs <base-commit> [<commit>]");
  process.exit(2);
}

const git = (args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** The content commit a code commit points at, or null when it has no submodule (before the split). */
function pointer(commit) {
  const line = git(["ls-tree", commit, "content"]);
  const m = /^160000 commit ([0-9a-f]+)\tcontent$/.exec(line);
  return m ? m[1] : null;
}

const before = pointer(base);
const after = pointer(head);
if (!after) {
  if (before) {
    console.error(`content/ is no longer a submodule on ${head}, but was on ${base}.`);
    process.exit(1);
  }
  console.log("content/ is not a submodule on either commit: nothing to check.");
  process.exit(0);
}
if (!before || before === after) {
  console.log(`content/ pointer ${before ? "unchanged" : "added"}: ${after.slice(0, 12)}`);
  process.exit(0);
}

let known = true;
try {
  git(["-C", "content", "cat-file", "-e", `${before}^{commit}`]);
} catch {
  known = false;
}
let forward = false;
if (known) {
  try {
    git(["-C", "content", "merge-base", "--is-ancestor", before, after]);
    forward = true;
  } catch {}
}
if (forward) {
  console.log(`content/ pointer moved forward: ${before.slice(0, 12)} -> ${after.slice(0, 12)}`);
  process.exit(0);
}
console.error(
  `content/ pointer went from ${before.slice(0, 12)} to ${after.slice(0, 12)}, which is ${known ? "not a descendant of it" : "not provably newer (the old commit is missing from content/)"}.
That unpublishes content: usually a stale submodule committed after a rebase.
Fix: git submodule update content (or pnpm content:bump for the newest), then commit the pointer again.`,
);
process.exit(1);

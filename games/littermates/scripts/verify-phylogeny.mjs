// Check every Littermates round scheduled in content/daily/, every playtest level in
// content/playtest/littermates.json, and the intro demo against the Open Tree of
// Life synthetic tree. Needs network, so it is not part of `pnpm check`:
//
//   pnpm --filter @purrhaps/game-littermates verify:phylogeny
//
// For each round the induced subtree of its four species must be exactly
// (((kin, kin), next), outsider): one cherry, so one right answer.
import { readdirSync, readFileSync } from "node:fs";
import { DEMO_ROUND } from "../src/demo-round.ts";

const dir = new URL("../../../content/daily/", import.meta.url);
const ROUNDS = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")).puzzles ?? [])
  .filter((p) => p.game === "littermates")
  .flatMap((p) => p.puzzle.rounds);
const playtest = new URL("../../../content/playtest/littermates.json", import.meta.url);
const LEVELS = JSON.parse(readFileSync(playtest, "utf8")).levels.flatMap((l) =>
  l.puzzle.rounds.map((r, n) => ({ r, name: `${l.name} ${n + 1}` })),
);

const API = "https://api.opentreeoflife.org/v3";

async function post(path, body) {
  const res = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

/** Minimal Newick parser: nested arrays of leaf labels. */
function parse(newick) {
  const s = newick.trim().replace(/;$/, "");
  let i = 0;
  const label = () => {
    const m = /^[^,();]*/.exec(s.slice(i));
    i += m[0].length;
    return m[0];
  };
  const node = () => {
    if (s[i] !== "(") return label();
    i++;
    const kids = [node()];
    while (s[i] === ",") {
      i++;
      kids.push(node());
    }
    i++; // ")"
    label();
    return kids.length === 1 ? kids[0] : kids;
  };
  return node();
}

const isLeaf = (t) => typeof t === "string";

/** True when `t` is (((a, b), c), d) for the given leaf labels, in any child order. */
function isLadder(t, [a, b, c, d]) {
  const split = (n, leaf) => {
    if (isLeaf(n) || n.length !== 2) return null;
    const [x, y] = n;
    if (y === leaf) return x;
    if (x === leaf) return y;
    return null;
  };
  const abc = split(t, d);
  const ab = abc && split(abc, c);
  return !!ab && !isLeaf(ab) && ab.length === 2 && new Set(ab).size === 2 && ab.includes(a) && ab.includes(b);
}

const rounds = [...ROUNDS.map((r, n) => ({ r, name: `Round ${n + 1}` })), ...LEVELS, { r: DEMO_ROUND, name: "Demo" }];
const latin = [...new Set(rounds.flatMap(({ r }) => r.species.map((s) => s.latin)))];
const tnrs = await post("tnrs/match_names", { names: latin, do_approximate_matching: false });
const ott = new Map();
for (const res of tnrs.results) {
  const m = res.matches.find((x) => !x.is_synonym) ?? res.matches[0];
  if (!m) throw new Error(`No Open Tree match for ${res.name}`);
  ott.set(res.name, m.taxon.ott_id);
}

let failed = 0;
for (const { r, name } of rounds) {
  const ordered = r.tree.map((i) => r.species[i]);
  const ids = ordered.map((s) => ott.get(s.latin));
  const { newick } = await post("tree_of_life/induced_subtree", { ott_ids: ids, label_format: "id" });
  const tree = parse(newick);
  const ok = isLadder(tree, ids.map((id) => `ott${id}`));
  const shown = JSON.stringify(tree).replace(/ott(\d+)/g, (_, id) => ordered[ids.indexOf(Number(id))]?.name ?? id);
  console.log(`${ok ? "OK  " : "FAIL"} ${name} (${r.clade}): ${shown}`);
  console.log(`     ott ids: ${ordered.map((s, k) => `${s.latin} ${ids[k]}`).join(", ")}`);
  if (!ok) failed++;
}
if (failed) {
  console.error(`${failed} round(s) are not a clean (((kin, kin), next), outsider) tree.`);
  process.exit(1);
}

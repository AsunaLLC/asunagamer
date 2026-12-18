/** Mewlingual's payload checks, uniqueness keys and fairness gate. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { catTokens, isEnding, type Puzzle, puzzleProblem, type Sentence } from "./language";
import { learn, write } from "./learn";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(`Mewlingual puzzle: ${problem}`);
  return raw as Puzzle;
}

/** The grammar in one line, e.g. "VSO adj:after pl:ka past:sh subj:- obj:ow not:mrr:before my:mi:after". */
export function grammarSignature(p: Puzzle): string {
  const g = p.grammar;
  return `${g.order} adj:${g.adjective} pl:${g.plural} past:${g.past} subj:${g.subject ?? "-"} obj:${g.object ?? "-"} not:${g.not}:${g.notSide} my:${g.my}:${g.mySide}`;
}

/**
 * The answer is the four translations; the content is the language itself (its roots and grammar),
 * so neither a set of answers nor a whole language ever comes back.
 */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: p.targets.map((t) => catTokens(p.grammar, t).join(" ")).join(" / "),
    options: [grammarSignature(p), ...p.words.map((w) => w.cat).sort()],
  };
}

/** What a player who ignores the grammar writes: English word order, the right roots, no endings. */
export function englishOrderGuess(p: Puzzle, s: Sentence): string[] {
  const phrase = (ph: Sentence["subject"]) => [ph.my ? p.grammar.my : "", ph.adj ?? "", ph.noun].filter(Boolean);
  return [...phrase(s.subject), ...(s.not ? [p.grammar.not] : []), s.verb, ...(s.object ? phrase(s.object) : [])];
}

/**
 * Fairness: every answer can be worked out from the examples alone, and none can be
 * written without reading the grammar. Empty means the puzzle is good to ship.
 */
export function qualityProblems(p: Puzzle): string[] {
  const problems: string[] = [];
  const lines = p.examples.map((s) => catTokens(p.grammar, s));
  p.targets.forEach((t, i) => {
    const answer = catTokens(p.grammar, t);
    for (const tile of new Set(answer)) {
      const seen = lines.filter((l) => l.includes(tile)).length;
      if (seen < 2) problems.push(`target ${i + 1}: ${tile} is in ${seen} example${seen === 1 ? "" : "s"}, needs 2`);
    }
    const { tokens, gaps } = write(p, learn(p), t);
    if (gaps.length) problems.push(`target ${i + 1}: the examples don't settle ${[...new Set(gaps)].join(", ")}`);
    else if (tokens.join(" ") !== answer.join(" ")) problems.push(`target ${i + 1}: a careful reader writes ${tokens.join(" ")}, not ${answer.join(" ")}`);
    if (englishOrderGuess(p, t).join(" ") === answer.join(" ")) problems.push(`target ${i + 1}: English order with no endings is already right`);
    if (!answer.some(isEnding)) problems.push(`target ${i + 1}: uses no ending`);
  });
  // Tiles a reader can't tell apart: same kind (word or ending), turning up in exactly the same lines.
  const needed = new Set(p.targets.flatMap((t) => catTokens(p.grammar, t)));
  const sig = (tile: string) => lines.map((l) => (l.includes(tile) ? 1 : 0)).join("");
  const all = [...new Set(lines.flat())];
  for (const a of needed)
    for (const b of all)
      if (a < b || (!needed.has(b) && a !== b))
        if (isEnding(a) === isEnding(b) && sig(a) === sig(b)) problems.push(`${a} and ${b} turn up in exactly the same examples`);
  if (p.grammar.order === "SVO") problems.push("word order must differ from English (not SVO)");
  if (!p.decoys.some(isEnding) || p.decoys.every(isEnding)) problems.push("decoys need at least one word and one ending");
  return problems;
}

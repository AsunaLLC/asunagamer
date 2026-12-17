/** The finished-puzzle view: the player's trail beside the shortest one. */
import { element } from "@purrhaps/play";
import { EXTRA_COST, type Play, type Puzzle, scoreOf, shortest, status, steps, undone } from "./logic";
import { trailList } from "./view";

function block(p: Puzzle, heading: string, trail: string[], className: string) {
  const section = element("section", "", `review-trail ${className}`);
  section.append(element("h3", heading), trailList(p.start, steps(p, trail), "compact"));
  return section;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One plain line saying how the game ended and what it cost. */
function verdict(p: Puzzle, play: Play) {
  if (status(p, play) !== "won") return `Out of picks before reaching ${p.goal}.`;
  const { extra, perfect } = scoreOf(p, play);
  if (perfect) return "That’s the shortest trail there is, with no extra picks.";
  return `${plural(extra, "extra pick", "extra picks")} over the shortest trail, at ${EXTRA_COST} points each.`;
}

export function review(p: Puzzle, play: Play) {
  const { scoreLabel } = scoreOf(p, play);
  const best = shortest(p);
  const won = status(p, play) === "won";
  const node = element("div", "", "review");
  node.append(element("p", scoreLabel, "score"), element("p", verdict(p, play), "note"));
  node.append(block(p, `Your trail · ${won ? plural(play.trail.length, "link", "links") : "goal not reached"}`, play.trail, "yours"));
  const back = undone(play);
  if (back.length) node.append(element("p", `Undone: ${back.join(", ")}`, "undone"));
  if (!won || play.trail.length > best.length) node.append(block(p, `Shortest trail · ${best.length} links`, best, "best"));
  return node;
}

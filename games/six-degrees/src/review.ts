/** The finished-puzzle view: the player's trail beside the shortest one. */
import { element } from "@purrhaps/play";
import { type Puzzle, scoreOf, shortest, status, trail } from "./logic";
import { trailList } from "./view";

function block(p: Puzzle, heading: string, path: string[], className: string) {
  const section = element("section", "", `review-trail ${className}`);
  section.append(element("h3", heading), trailList(p.start, trail(p, path), "compact"));
  return section;
}

export function review(p: Puzzle, path: string[]) {
  const { links, perfect, scoreLabel } = scoreOf(p, path);
  const best = shortest(p);
  const node = element("div", "", "review");
  node.append(element("p", scoreLabel, "score"));
  const yours = status(p, path) === "won" ? `Your trail · ${links} links` : `Your trail · lost the scent`;
  node.append(block(p, yours, path, "yours"));
  if (perfect) node.append(element("p", "That’s the shortest trail there is. Not one detour.", "note"));
  else node.append(block(p, `Shortest trail · ${best.length} links`, best, "best"));
  return node;
}

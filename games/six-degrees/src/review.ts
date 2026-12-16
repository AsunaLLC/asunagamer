/** The finished-puzzle view: the player's trail beside the shortest one. */
import { element } from "@purrhaps/play";
import { first, scoreOf, shortest, status, trail } from "./logic";
import { trailList } from "./view";

function block(heading: string, path: string[], className: string) {
  const section = element("section", "", `review-trail ${className}`);
  section.append(element("h3", heading), trailList(first, trail(path), "compact"));
  return section;
}

export function review(path: string[]) {
  const { links, perfect, scoreLabel } = scoreOf(path);
  const best = shortest();
  const node = element("div", "", "review");
  node.append(element("p", scoreLabel, "score"));
  const yours = status(path) === "won" ? `Your trail · ${links} links` : `Your trail · lost the scent`;
  node.append(block(yours, path, "yours"));
  if (perfect) node.append(element("p", "That’s the shortest trail there is. Not one detour.", "note"));
  else node.append(block(`Shortest trail · ${best.length} links`, best, "best"));
  return node;
}

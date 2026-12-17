/** Pieces shared by the game, its results review and its how-to-play demo. */
import { element, lives } from "@purrhaps/play";
import { PAW_SVG } from "@purrhaps/theme";
import type { Step } from "./logic";

export function title(from: string, to: string) {
  return element("h2", `${from} → ${to}`);
}

/** Picks left while playing; picks used once the game is over. */
export function progress(used: number, limit: number, finished = false) {
  const left = limit - used;
  const text = finished ? `Used ${used} of ${limit} picks` : `${left} ${left === 1 ? "pick" : "picks"} left`;
  const row = element("div", "", "row progress");
  row.append(element("strong", text), lives(limit, used));
  return row;
}

/** How far the goal is, said plainly. `tone` colours it: closer, not closer, or neutral. */
export function distanceLine(text: string, tone: "closer" | "worse" | "plain" = "plain") {
  const line = element("p", text, `distance ${tone}`);
  line.setAttribute("role", "status");
  return line;
}

export function linksAway(goal: string, links: number) {
  return `${goal} is ${links} ${links === 1 ? "link" : "links"} away.`;
}

function actorLabel(actor: string) {
  const label = element("span", "", "actor");
  const paw = element("span", "", "paw");
  paw.innerHTML = PAW_SVG; // static constant from the theme
  label.append(paw, `via ${actor}`);
  return label;
}

/** A trail of movies, each joined to the one before by a shared actor. */
export function trailList(start: string, steps: Step[], className = "") {
  const list = element("ol", "", `trail ${className}`.trim());
  list.append(element("li", start, "start"));
  for (const { actor, movie } of steps) {
    const item = element("li", "");
    item.append(actorLabel(actor), element("strong", movie));
    list.append(item);
  }
  return list;
}

/** A pickable movie and the actor it shares with the end of the trail. */
export function choice<K extends "button" | "div">(tag: K, { actor, movie }: Step) {
  const node = element(tag, "", "choice");
  node.append(element("strong", movie), element("span", `via ${actor}`));
  return node;
}

/** The undo control. In the demo it is a plain div. */
export function undoControl<K extends "button" | "div">(tag: K) {
  const node = element(tag, "Undo last pick", "undo");
  if (tag === "button") (node as HTMLButtonElement).type = "button";
  return node;
}

/** The shape of a trail without names: a frame per movie, a paw per link. */
export function trailMarks(links: number, won: boolean) {
  const row = element("span", "", "marks");
  row.append(element("span", "", "reel"));
  for (let i = 0; i < links; i++) {
    const paw = element("span", "", "paw");
    paw.innerHTML = PAW_SVG; // static constant from the theme
    row.append(paw, element("span", "", won && i === links - 1 ? "reel goal" : "reel"));
  }
  return row;
}

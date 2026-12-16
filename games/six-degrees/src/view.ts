/** Pieces shared by the game, its results review and its how-to-play demo. */
import { element, lives } from "@purrhaps/play";
import { PAW_SVG } from "@purrhaps/theme";
import type { Step } from "./logic";

export function title(from: string, to: string) {
  return element("h2", `${from} → ${to}`);
}

export function progress(used: number, limit: number) {
  const row = element("div", "", "row progress");
  row.append(element("strong", `${used} of ${limit} links`), lives(limit, used));
  return row;
}

function actorLabel(actor: string) {
  const label = element("span", "", "actor");
  const paw = element("span", "", "paw");
  paw.innerHTML = PAW_SVG; // static constant from the theme
  label.append(paw, actor);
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
  node.append(element("strong", movie), element("span", actor));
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

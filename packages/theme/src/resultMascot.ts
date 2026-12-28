import { decorative, type Mood, restingSvg } from "./mascot";
import { cheer, sulk } from "./reactions";

export function sulkSvg(): string {
  return decorative("35 35 588 588", `<g class="pp-mewtex-body">${sulk}</g>`, "pp-sulk");
}

/** Moods describe the player's result, so a win makes Mewtex sulk. */
export function mascotSvg(mood: Mood): string {
  if (mood === "won") return sulkSvg();
  if (mood === "lost") return decorative("33 588 588 588", cheer);
  return restingSvg(mood);
}

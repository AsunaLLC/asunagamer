import { playSound } from "@purrhaps/sdk/game";
import { PAW_SVG } from "@purrhaps/theme";
import { el } from "./dom";

export interface Lives {
  node: HTMLElement;
  /** Show `left` of the paws as unspent. */
  update(left: number): void;
}

/** One paw per life; spent ones fade, with a sound when one is lost (not on the first draw or a restore). */
export function createLives(max: number): Lives {
  const node = el("div", "kit-lives");
  node.setAttribute("role", "img");
  const paws = Array.from({ length: max }, () => {
    const paw = node.appendChild(el("span", "kit-paw"));
    paw.innerHTML = PAW_SVG; // static constant from the theme
    return paw;
  });
  let shown: number | null = null;
  return {
    node,
    update(left) {
      if (shown !== null && left < shown) playSound("life-lost");
      shown = left;
      paws.forEach((paw, i) => paw.classList.toggle("spent", i >= left));
      node.setAttribute("aria-label", `${left} ${left === 1 ? "life" : "lives"} left`);
    },
  };
}

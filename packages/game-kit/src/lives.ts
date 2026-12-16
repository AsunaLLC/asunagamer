import { PAW_SVG } from "@purrhaps/theme";
import { el } from "./dom";

export interface Lives {
  node: HTMLElement;
  /** Show `left` of the paws as unspent. */
  update(left: number): void;
}

/** One paw per life; spent ones fade. */
export function createLives(max: number): Lives {
  const node = el("div", "kit-lives");
  node.setAttribute("role", "img");
  const paws = Array.from({ length: max }, () => {
    const paw = node.appendChild(el("span", "kit-paw"));
    paw.innerHTML = PAW_SVG; // static constant from the theme
    return paw;
  });
  return {
    node,
    update(left) {
      paws.forEach((paw, i) => paw.classList.toggle("spent", i >= left));
      node.setAttribute("aria-label", `${left} ${left === 1 ? "life" : "lives"} left`);
    },
  };
}

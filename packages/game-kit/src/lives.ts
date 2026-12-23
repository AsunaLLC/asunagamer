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
  // A status, not a picture: a lost life is said when it happens ("2 lives left"), through the
  // hidden line below (a live region speaks changed text, not a changed label).
  node.setAttribute("role", "status");
  const paws = Array.from({ length: max }, () => {
    const paw = node.appendChild(el("span", "kit-paw"));
    paw.setAttribute("aria-hidden", "true");
    paw.innerHTML = PAW_SVG; // static constant from the theme
    return paw;
  });
  const said = node.appendChild(el("span", "kit-sr"));
  let shown: number | null = null;
  return {
    node,
    update(left) {
      if (shown !== null && left < shown) playSound("life-lost");
      shown = left;
      paws.forEach((paw, i) => paw.classList.toggle("spent", i >= left));
      const text = `${left} ${left === 1 ? "life" : "lives"} left`;
      node.setAttribute("aria-label", text);
      if (said.textContent !== text) said.textContent = text;
    },
  };
}

import { playSound } from "@purrhaps/sdk/game";

/** Create an element with an optional class name and text. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** A button that runs `action` when pressed, with a soft tap sound. */
export function onTap(label: string, className: string, action: () => void): HTMLButtonElement {
  const button = el("button", className, label);
  button.type = "button";
  button.addEventListener("click", () => {
    playSound("select");
    action();
  });
  return button;
}

/** Drawing the stack of cat boxes, the flip animation, and the small stacks in the review. */
import { el } from "@purrhaps/game-kit";

/** Row height in px: every box is a full-width 44px tap target. */
export const ROW = 44;
const FLIP_MS = 560;

export function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Box width as a share of the stack's width: the smallest still a fat box, the biggest the whole width. */
export function widthOf(size: number, n: number): string {
  const min = 26;
  return `${min + ((100 - min) * (size - 1)) / Math.max(1, n - 1)}%`;
}

export const sizeName = (size: number, n: number) => (size === 1 ? "smallest" : size === n ? "biggest" : `size ${size} of ${n}`);

/** A stack in words, top first, for screen readers: "smallest, size 3 of 5, ..., biggest". */
export const stackWords = (stack: readonly number[]) => stack.map((size) => sizeName(size, stack.length)).join(", ");

export interface StackView {
  node: HTMLElement;
  rows: HTMLElement[];
  set(stack: readonly number[], opts?: { highlight?: number }): void;
  /** Play the flip of the top `k + 1` boxes. Resolves when it has landed. */
  animateFlip(k: number): Promise<void>;
}

function boxNode(size: number, n: number): HTMLElement {
  const box = el("span", `box s${size}`);
  box.style.width = widthOf(size, n);
  box.appendChild(el("span", "box-handle"));
  box.appendChild(el("span", "box-handle"));
  return box;
}

/**
 * The stack. Each row is a button when `onTap` is given (a demo passes none).
 * Rows hold one box, centred, as wide as its size.
 */
export function createStack(label: string, onTap?: (k: number) => void): StackView {
  const node = el("div", "stack");
  node.setAttribute("role", onTap ? "group" : "img");
  node.setAttribute("aria-label", label);
  const list = node.appendChild(el("div", "stack-rows"));
  node.appendChild(el("div", "stack-floor"));
  const rows: HTMLElement[] = [];

  const view: StackView = {
    node,
    rows,
    set(stack, opts = {}) {
      const n = stack.length;
      while (rows.length < n) {
        const i = rows.length;
        const row = onTap ? el("button", "row") : el("div", "row");
        if (row instanceof HTMLButtonElement) {
          row.type = "button";
          row.addEventListener("click", () => onTap?.(i));
        }
        rows.push(list.appendChild(row));
      }
      rows.forEach((row, i) => {
        const size = stack[i]!;
        row.replaceChildren(boxNode(size, n));
        // A finished flip holds its last frame until the new order is drawn; drop it now.
        for (const a of row.getAnimations?.() ?? []) a.cancel();
        row.classList.toggle("lifted", opts.highlight !== undefined && i <= opts.highlight);
        row.classList.toggle("tapped", opts.highlight === i);
        row.setAttribute(
          "aria-label",
          i === 0
            ? `Top box, ${sizeName(size, n)}`
            : `Flip the ${sizeName(size, n)} box and the ${i} ${i === 1 ? "box" : "boxes"} on it`,
        );
      });
    },
    animateFlip(k) {
      if (reducedMotion() || typeof rows[0]?.animate !== "function") return Promise.resolve();
      const steps = [0, 45, 90, 135, 180];
      const height = rows[0]!.offsetHeight || ROW;
      const runs = rows.slice(0, k + 1).map((row, i) => {
        // Turn the group over around its middle (rotateX), lifting it off the stack on the way.
        const y = (i - k / 2) * height;
        const frames = steps.map((deg) => {
          const t = (deg * Math.PI) / 180;
          const lift = -Math.sin(t) * (height * 0.8);
          return { transform: `translateY(${y * Math.cos(t) - y + lift}px) translateZ(${y * Math.sin(t)}px) rotateX(${deg}deg)` };
        });
        return row.animate(frames, { duration: FLIP_MS, easing: "ease-in-out", fill: "forwards" }).finished;
      });
      return Promise.all(runs).then(() => undefined);
    },
  };
  return view;
}

/** A small, flat picture of a stack for the review; `tapped` marks the box that was tapped next. */
export function miniStack(stack: readonly number[], tapped?: number): HTMLElement {
  const n = stack.length;
  const wrap = el("div", "mini");
  wrap.setAttribute("role", "img");
  wrap.setAttribute(
    "aria-label",
    `Top to bottom: ${stackWords(stack)}${tapped !== undefined ? `. Flipped at the ${sizeName(stack[tapped] ?? 0, n)} box` : ""}`,
  );
  stack.forEach((size, i) => {
    const bar = wrap.appendChild(el("span", `mini-box s${size}`));
    bar.style.width = widthOf(size, n);
    if (tapped !== undefined && i <= tapped) bar.classList.add("mini-lift");
    if (tapped === i) bar.classList.add("mini-tap");
  });
  return wrap;
}

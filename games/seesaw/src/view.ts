/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { SEAT_COUNT, SEATS_PER_SIDE, type Seating, seatNumber, sideOf, tiltText } from "./logic";

/** Coats for the cats, by tray position. */
const COATS = 6;

/** Degrees the seesaw leans for a tilt: a little for a near miss, more for a big one, capped so it fits. */
export function leanOf(tilt: number): number {
  if (tilt === 0) return 0;
  return Math.sign(tilt) * Math.min(5, 1.5 + Math.abs(tilt) * 0.25);
}

export function seatName(seat: number): string {
  return `${sideOf(seat) === "left" ? "Left" : "Right"} seat ${seatNumber(seat)}`;
}

/** A cat: the thing players drag onto a seat. Its weight is printed on it. */
export function catToken(cat: number, weight: number, interactive: boolean): HTMLElement {
  const node = interactive ? el("button", `cat coat-${cat % COATS}`) : el("span", `cat coat-${cat % COATS}`);
  if (node instanceof HTMLButtonElement) {
    node.type = "button";
    node.dataset.placeItem = String(cat);
  }
  node.setAttribute("aria-label", `Cat weighing ${weight}`);
  node.appendChild(el("span", "cat-ears")).setAttribute("aria-hidden", "true");
  node.appendChild(el("span", "cat-weight", String(weight)));
  return node;
}

/** Where a seated cat waited in the tray: the same size, empty, so nothing moves. */
export function catSocket(): HTMLElement {
  const s = el("span", "cat socket");
  s.setAttribute("aria-hidden", "true");
  return s;
}

export interface BoardOptions {
  weights: readonly number[];
  seats: Seating;
  /** How it tips after a check, or null while the seating hasn't been checked (drawn level, but marked unchecked). */
  tilt: number | null;
  /** Seats are drop targets and seated cats can be dragged on. */
  interactive?: boolean;
  /** Show what each cat pushes (weight times seat) under it. */
  showPushes?: boolean;
  /** Label for screen readers. */
  label?: string;
}

/** The seesaw: three seats a side on a plank over the middle, numbered from the middle out. */
export function seesaw(opts: BoardOptions): HTMLElement {
  const fig = el("figure", "seesaw");
  fig.classList.add(opts.tilt === null ? "unchecked" : opts.tilt === 0 ? "level" : "tipped");
  fig.setAttribute("aria-label", opts.label ?? "Seesaw");
  const beam = fig.appendChild(el("div", "beam"));
  beam.style.setProperty("--lean", `${leanOf(opts.tilt ?? 0)}deg`);

  const numbers = beam.appendChild(el("div", "seat-row numbers"));
  numbers.setAttribute("aria-hidden", "true");
  const seats = beam.appendChild(el("div", "seat-row"));
  const plank = beam.appendChild(el("div", "plank"));
  plank.setAttribute("aria-hidden", "true");

  for (let seat = 0; seat < SEAT_COUNT; seat++) {
    if (seat === SEATS_PER_SIDE) {
      seats.appendChild(el("span", "mid"));
      numbers.appendChild(el("span", "mid"));
    }
    const cat = opts.seats[seat] ?? null;
    const box = seats.appendChild(el("div", `seat ${sideOf(seat)}`));
    if (opts.interactive) box.dataset.placeTarget = `seat-${seat}`;
    if (cat === null) {
      const empty = opts.interactive ? el("button", "empty-seat") : el("span", "empty-seat");
      if (empty instanceof HTMLButtonElement) empty.type = "button";
      empty.setAttribute("aria-label", `${seatName(seat)}: empty`);
      box.appendChild(empty);
    } else {
      const w = opts.weights[cat] ?? 0;
      const token = box.appendChild(catToken(cat, w, !!opts.interactive));
      token.setAttribute("aria-label", `Cat weighing ${w}, on ${seatName(seat).toLowerCase()}`);
    }
    if (opts.showPushes) {
      const w = cat === null ? 0 : (opts.weights[cat] ?? 0);
      const push = box.appendChild(el("span", "push", cat === null ? "" : String(w * seatNumber(seat))));
      if (cat !== null) push.setAttribute("aria-label", `pushes ${w * seatNumber(seat)}`);
    }
    numbers.appendChild(el("span", "seat-number", String(seatNumber(seat))));
  }

  const stand = fig.appendChild(el("div", "stand"));
  stand.setAttribute("aria-hidden", "true");
  return fig;
}

/** The line under the seesaw: what the last check showed, with each side's push. */
export function readout(tilt: number | null, push?: { left: number; right: number }): HTMLElement {
  const p = el("p", `readout ${tilt === null ? "unchecked" : tilt === 0 ? "level" : "tipped"}`);
  if (tilt === null) {
    p.appendChild(el("b", "", "Not checked yet"));
    return p;
  }
  p.appendChild(el("b", "", tiltText(tilt)));
  if (push) p.appendChild(el("span", "sides", `Left pushes ${push.left}, right pushes ${push.right}`));
  return p;
}

/**
 * Drag-to-place, for games where things go into places: a title onto a card,
 * a shape onto a pan, a tile into a group.
 *
 * Mark each draggable thing with `data-place-item="<id>"` and each place with
 * `data-place-target="<id>"`, both inside `root`. Listeners are delegated to
 * `root`, so the game can re-render its contents freely. Items and targets
 * should be buttons, so keyboard players can use them too.
 *
 * - **Drag** (touch, pen or mouse) an item onto a target to place it. Dropped
 *   anywhere else, it returns. Near the top or bottom edge the page scrolls.
 * - **Tap** an item (or press Enter/Space on it) to pick it up, then tap a
 *   target. Tap the item again or press Escape to put it down. Tapping an item
 *   that sits inside a target while holding another places the held one there,
 *   except in a pool (a target marked `data-place-pool`, like a tray of
 *   unplaced items), where it picks that item up instead.
 * - While an item is held or dragged, `root` gets `kit-place-active` and the
 *   targets show as drop zones; the one under the pointer gets
 *   `kit-place-over`, and targets `accepts()` refuses get `kit-place-reject`.
 *
 * Placing is free and reversible; the game decides what a placement means in
 * `onPlace` (and re-renders). Import `@purrhaps/game-kit/place.css` too.
 */

import { pageView, playSound, scrollPage } from "@purrhaps/sdk/game";

/** Pointer travel, in px, that turns a press into a drag. Less is a tap. */
export const DRAG_THRESHOLD = 6;

export interface PlaceOptions {
  root: HTMLElement;
  /** An item was dropped or tap-placed on a target. */
  onPlace(item: string, target: string): void;
  /** May `item` go on `target`? Default: always. */
  accepts?(item: string, target: string): boolean;
  /** Whether placing is allowed right now (e.g. false once the game is over). Default: always. */
  enabled?(): boolean;
  /** The held item changed (picked up by tap or keyboard, or put down). Use it to prompt the player. */
  onHold?(item: string | null): void;
  /** Short name for screen-reader announcements. Default: the item's aria-label or text. */
  label?(item: string): string;
  /**
   * Heights of sticky bars at the top and bottom of the viewport, so edge scrolling starts beyond them.
   * Ignored when the host page scrolls (`pageView().hosted`): the frame is as tall as the game, so nothing in it sticks.
   */
  edges?(): { top: number; bottom: number };
}

export interface Placer {
  /** The item picked up by tap or keyboard, if any. */
  readonly held: string | null;
  /** Put down the held item without placing it. */
  release(): void;
  /** Remove every listener and the live region. */
  destroy(): void;
}

export type TapAction =
  | { kind: "hold"; item: string }
  | { kind: "release"; item: string }
  | { kind: "place"; item: string; target: string }
  | { kind: "none" };

type Accepts = (item: string, target: string) => boolean;

/** What tapping an item means, given what is already held and which target (if any) the item sits in. */
export function tapItem(held: string | null, item: string, within: string | null, accepts: Accepts): TapAction {
  if (held === item) return { kind: "release", item };
  if (held !== null && within !== null && accepts(held, within)) return { kind: "place", item: held, target: within };
  return { kind: "hold", item };
}

/** What tapping a target means: place the held item there, if it is allowed. */
export function tapTarget(held: string | null, target: string, accepts: Accepts): TapAction {
  return held !== null && accepts(held, target) ? { kind: "place", item: held, target } : { kind: "none" };
}

export function isDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_THRESHOLD;
}

/**
 * Edge scrolling while dragging: px to scroll per frame for a pointer at `y` in a viewport of `height`
 * (negative scrolls up). The zone is `zone` px deep, measured inside any sticky bars, and speeds up toward the edge.
 */
export function edgeScroll(y: number, height: number, edges = { top: 0, bottom: 0 }, zone = 56, max = 16): number {
  const top = edges.top + zone - y;
  if (top > 0 && y >= edges.top) return -Math.ceil(max * Math.min(1, top / zone));
  const bottom = y - (height - edges.bottom - zone);
  if (bottom > 0 && y <= height - edges.bottom) return Math.ceil(max * Math.min(1, bottom / zone));
  return 0;
}

interface Drag {
  item: string;
  pointerId: number;
  source: HTMLElement;
  startX: number;
  startY: number;
  x: number;
  /** The pointer's client y at its last event, and the page's `shift` then (see `pointerY`). */
  y: number;
  shift: number;
  ghost: HTMLElement | null;
  over: HTMLElement | null;
}

/**
 * Where the pointer is now, in client px. When the host page scrolls, this
 * frame moves under a finger that holds still, without a pointer event.
 */
function pointerY(d: Drag): number {
  return d.y + pageView().shift - d.shift;
}

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function placeable(opts: PlaceOptions): Placer {
  const { root } = opts;
  const accepts: Accepts = (i, t) => opts.accepts?.(i, t) ?? true;
  const enabled = () => opts.enabled?.() ?? true;
  let held: string | null = null;
  let drag: Drag | null = null;
  /** A drag ends with a click on the dragged item; swallow that one, and nothing after a new gesture starts. */
  let swallowClick = false;
  let frame = 0;

  const live = document.createElement("p");
  live.className = "kit-sr";
  live.setAttribute("aria-live", "polite");
  document.body.appendChild(live);

  const targetOf = (el: Element | null) => {
    const t = el?.closest<HTMLElement>("[data-place-target]");
    return t && root.contains(t) ? t : null;
  };
  const findItem = (id: string) =>
    [...root.querySelectorAll<HTMLElement>("[data-place-item]")].find((el) => el.dataset.placeItem === id) ?? null;
  const labelOf = (id: string) =>
    opts.label?.(id) ?? findItem(id)?.getAttribute("aria-label") ?? findItem(id)?.textContent?.trim() ?? id;

  /** Re-apply held, source, drop-zone and hover states. Runs again whenever the game re-renders. */
  function paint() {
    const moving = drag?.ghost ? drag.item : held;
    root.classList.toggle("kit-place-active", moving !== null && enabled());
    for (const el of root.querySelectorAll<HTMLElement>("[data-place-item]")) {
      const id = el.dataset.placeItem;
      el.classList.toggle("kit-place-held", id === held);
      el.classList.toggle("kit-place-source", !!drag?.ghost && id === drag.item);
      el.setAttribute("aria-pressed", String(id === held));
    }
    for (const el of root.querySelectorAll<HTMLElement>("[data-place-target]")) {
      const id = el.dataset.placeTarget ?? "";
      el.classList.toggle("kit-place-reject", moving !== null && !accepts(moving, id));
      el.classList.toggle("kit-place-over", !!drag && el === drag.over);
    }
  }
  const observer = new MutationObserver(paint);
  observer.observe(root, { childList: true, subtree: true });

  function say(text: string) {
    live.textContent = text;
  }

  function hold(item: string | null) {
    const was = held;
    held = item;
    paint();
    if (was !== item) {
      opts.onHold?.(item);
      playSound(item !== null ? "grab" : "deselect");
    }
    if (item !== null) say(`${labelOf(item)} picked up. Choose where it goes.`);
    else if (was !== null) say(`${labelOf(was)} put down.`);
  }

  function place(item: string, target: string) {
    const was = held;
    held = null;
    paint();
    if (was !== null) opts.onHold?.(null);
    playSound("drop");
    opts.onPlace(item, target);
  }

  // Tap and keyboard path. Capture phase, so a drag's trailing click never reaches the game.
  function onClick(e: MouseEvent) {
    if (swallowClick) {
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    if (!enabled()) return;
    const clicked = e.target as Element;
    const itemEl = clicked.closest<HTMLElement>("[data-place-item]");
    let action: TapAction = { kind: "none" };
    if (itemEl && root.contains(itemEl)) {
      // The target the item sits in, if any (not the item itself). Pools don't count.
      const home = targetOf(itemEl.parentElement);
      const within = home && !home.hasAttribute("data-place-pool") ? (home.dataset.placeTarget ?? null) : null;
      action = tapItem(held, itemEl.dataset.placeItem ?? "", within, accepts);
    } else {
      const t = targetOf(clicked);
      if (t) action = tapTarget(held, t.dataset.placeTarget ?? "", accepts);
    }
    if (action.kind === "none") return;
    e.stopPropagation();
    if (action.kind === "hold") hold(action.item);
    else if (action.kind === "release") hold(null);
    else place(action.item, action.target);
  }

  function onKey(e: KeyboardEvent) {
    swallowClick = false;
    if (e.key === "Escape" && held !== null) hold(null);
  }

  const newGesture = () => {
    swallowClick = false;
  };

  function onPointerDown(e: PointerEvent) {
    // A drag whose pointer went missing (it left the frame, say) must never block the next one.
    if (drag) cancelDrag();
    if (!enabled() || (e.pointerType === "mouse" && e.button !== 0)) return;
    const source = (e.target as Element).closest<HTMLElement>("[data-place-item]");
    if (!source || !root.contains(source)) return;
    const shift = pageView().shift;
    drag = { item: source.dataset.placeItem ?? "", pointerId: e.pointerId, source, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, shift, ghost: null, over: null };
    source.setPointerCapture?.(e.pointerId);
  }

  function startGhost(d: Drag) {
    if (held !== null) {
      held = null;
      opts.onHold?.(null);
    }
    const box = d.source.getBoundingClientRect();
    const ghost = d.source.cloneNode(true) as HTMLElement;
    ghost.removeAttribute("id");
    ghost.removeAttribute("data-place-item");
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("kit-place-ghost");
    Object.assign(ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    document.body.appendChild(ghost);
    d.ghost = ghost;
    playSound("grab");
    paint();
    frame = requestAnimationFrame(scrollLoop);
  }

  function moveGhost(d: Drag) {
    if (d.ghost) d.ghost.style.transform = `translate(${d.x - d.startX}px, ${pointerY(d) - d.startY}px)`;
  }

  function hover(d: Drag) {
    const hit = targetOf(document.elementFromPoint(d.x, pointerY(d)));
    const over = hit && accepts(d.item, hit.dataset.placeTarget ?? "") ? hit : null;
    if (over !== d.over) {
      d.over = over;
      paint();
    }
  }

  let lastShift = 0;
  function scrollLoop() {
    const d = drag;
    if (!d?.ghost) return;
    const view = pageView();
    // The host page moved since the last frame (it scrolls asynchronously).
    if (view.shift !== lastShift) {
      lastShift = view.shift;
      moveGhost(d);
      hover(d);
    }
    const dy = edgeScroll(pointerY(d) - view.top, view.height, view.hosted ? undefined : opts.edges?.());
    if (dy) {
      scrollPage(dy);
      // A frame that scrolls itself moves at once, under a pointer whose client y stays put.
      if (!view.hosted) hover(d);
    }
    frame = requestAnimationFrame(scrollLoop);
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    d.shift = pageView().shift;
    if (!d.ghost) {
      if (!isDrag(d.x - d.startX, d.y - d.startY)) return;
      lastShift = d.shift;
      startGhost(d);
    }
    e.preventDefault();
    moveGhost(d);
    hover(d);
  }

  /** End a drag. `swallow` eats the click a finished drag leaves behind (not wanted when a new press cancels it). */
  function finish(e: PointerEvent, cancelled: boolean, swallow = true) {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    drag = null;
    cancelAnimationFrame(frame);
    if (!d.ghost) return; // a tap: the click handler takes it from here
    swallowClick = swallow;
    const target = cancelled ? null : d.over;
    const ghost = d.ghost;
    if (target || reducedMotion()) ghost.remove();
    else {
      // Fly back to where it came from.
      ghost.classList.add("kit-place-return");
      ghost.style.transform = "translate(0, 0)";
      setTimeout(() => ghost.remove(), 180);
    }
    if (target) place(d.item, target.dataset.placeTarget ?? "");
    else {
      paint();
      playSound("deselect");
      say(`${labelOf(d.item)} returned.`);
    }
  }

  const onPointerUp = (e: PointerEvent) => finish(e, false);
  const onPointerCancel = (e: PointerEvent) => finish(e, true);

  /** Abandon the current drag without placing anything, e.g. when the pointer is lost. */
  function cancelDrag() {
    if (drag) finish({ pointerId: drag.pointerId } as PointerEvent, true, false);
  }
  const onLost = (e: PointerEvent) => {
    if (drag?.ghost && e.pointerId === drag.pointerId) finish(e, true, false);
  };

  root.addEventListener("click", onClick, true);
  root.addEventListener("pointerdown", onPointerDown);
  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerup", onPointerUp);
  root.addEventListener("pointercancel", onPointerCancel);
  root.addEventListener("lostpointercapture", onLost);
  window.addEventListener("blur", cancelDrag);
  document.addEventListener("keydown", onKey);
  document.addEventListener("pointerdown", newGesture, true);
  paint();

  return {
    get held() {
      return held;
    },
    release: () => hold(null),
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      drag?.ghost?.remove();
      live.remove();
      root.removeEventListener("click", onClick, true);
      root.removeEventListener("pointerdown", onPointerDown);
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerup", onPointerUp);
      root.removeEventListener("pointercancel", onPointerCancel);
      root.removeEventListener("lostpointercapture", onLost);
      window.removeEventListener("blur", cancelDrag);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", newGesture, true);
    },
  };
}

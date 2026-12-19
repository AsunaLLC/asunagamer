/**
 * The page scrolls on its own only at moments the player asked for (opening a
 * game, a game revealing what a tap changed, a focused field above the
 * keyboard), and never while the player is scrolling: a finger on the screen,
 * a wheel turning, or the page still moving from a flick. Every scroll the
 * host makes goes through `scrollPageTo`, so its own scrolls aren't mistaken
 * for the player's.
 */

/** How long after the page last moved under the player that they still count as scrolling, in ms. */
const QUIET_MS = 150;

let installed = false;
let touches = 0;
let lastMoved = Number.NEGATIVE_INFINITY;
/** Where the host's own last scroll left the page, until its scroll event arrives. */
let ours: number | null = null;

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const onTouch = (e: TouchEvent) => {
    touches = e.touches.length;
  };
  const opts = { passive: true, capture: true } as const;
  for (const type of ["touchstart", "touchend", "touchcancel"] as const) window.addEventListener(type, onTouch, opts);
  window.addEventListener("wheel", () => (lastMoved = performance.now()), opts);
  window.addEventListener(
    "scroll",
    () => {
      if (ours !== null && Math.abs(window.scrollY - ours) < 1) {
        ours = null;
        return;
      }
      // The player (a touch inside a game frame scrolls the page too), or the browser.
      lastMoved = performance.now();
    },
    { passive: true },
  );
}

/** The player is scrolling the page, or just let go of it while it still moves. */
export function playerScrolling(): boolean {
  install();
  return touches > 0 || performance.now() - lastMoved < QUIET_MS;
}

/** Scroll the page to `top` at once, as the host (not the player). */
export function scrollPageTo(top: number): void {
  install();
  const before = window.scrollY;
  window.scrollTo({ top, behavior: "instant" });
  ours = window.scrollY !== before ? window.scrollY : null;
}

/** Run `fn` as soon as the player isn't scrolling (now, if they aren't). Returns a cancel. */
export function whenPlayerStops(fn: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    if (playerScrolling()) timer = setTimeout(check, QUIET_MS / 2);
    else fn();
  };
  check();
  return () => clearTimeout(timer);
}

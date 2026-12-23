/** The shortest screen a game is given, in CSS px (a landscape phone can be shorter). */
const MIN_SCREEN = 320;

export interface ScreenEdges {
  /** Where the top bar ends, in client px: the top of the page's screen as a game measures it. */
  bar: number;
  /** The part of the page the player can see, in client px: clear of the bars and the phone keyboard. */
  top: number;
  bottom: number;
  /** Screen height for a game: what the top bar and Mewtex's perch leave of the screen with the browser's bars showing. */
  screen: number;
}

/**
 * The screen as the host and its games see it. Host bars that cover an edge
 * of the screen while the page scrolls under them are marked
 * `data-screen-edge="top"` or `"bottom"`, and a phone's on-screen keyboard
 * covers the bottom (only `visualViewport` knows how much).
 *
 * The game's screen height comes from the layout viewport, which keeps its
 * size while a phone's address bar slides away as the page scrolls: a
 * screen that changed under a scrolling finger would refit the game and
 * shorten the page under it. It never counts the keyboard or the bars at the
 * bottom, which only trim the part of the page that is on screen.
 */
export function screenEdges(): ScreenEdges {
  const vh = window.innerHeight;
  const topBar = document.querySelector<HTMLElement>('[data-screen-edge="top"]');
  const bottomBar = document.querySelector<HTMLElement>('[data-screen-edge="bottom"]');
  // Mewtex's perch sits between the top bar and the game: the game's screen starts under it.
  const perch = document.querySelector<HTMLElement>("[data-screen-perch]")?.offsetHeight ?? 0;
  const view = window.visualViewport;
  const bar = Math.max(0, topBar?.getBoundingClientRect().bottom ?? 0);
  return {
    bar,
    top: Math.max(bar, view?.offsetTop ?? 0),
    bottom: Math.min(vh, view ? view.offsetTop + view.height : vh, bottomBar?.getBoundingClientRect().top ?? vh),
    screen: Math.max(MIN_SCREEN, Math.floor(document.documentElement.clientHeight - (topBar?.offsetHeight ?? 0) - perch)),
  };
}

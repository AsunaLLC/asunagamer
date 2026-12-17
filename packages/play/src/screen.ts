import { onPageChange, pageView } from "@purrhaps/sdk/game";

/**
 * Keep `className` on <html> while the screen is at most `maxHeight` px tall,
 * for styles that tighten a game on short phones. Use it instead of
 * `@media (max-height: …)`: the frame grows to fit the game, so a media query
 * measures the frame, flips as it grows and reflows the game (layout shift).
 * This follows the screen the host reports (`pageView().screen`).
 */
export function whenShortScreen(className: string, maxHeight: number): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const sync = () => {
    root.classList.toggle(className, pageView().screen <= maxHeight);
  };
  sync();
  onPageChange(sync);
}

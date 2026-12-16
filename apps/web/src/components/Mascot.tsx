import { mascotSvg, type Mood } from "@purrhaps/theme";

/** The Purrhaps cat. Decorative: put any meaning in nearby text. */
export function Mascot({ mood, className = "" }: { mood: Mood; className?: string }) {
  // mascotSvg() returns a static string built from constants, so this is safe.
  return <span className={`mascot ${className}`} data-mood={mood} dangerouslySetInnerHTML={{ __html: mascotSvg(mood) }} />;
}

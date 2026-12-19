import { mascotHeadSvg, mascotSvg, type Mood, PAW_SVG } from "@purrhaps/theme";
import { SITE_NAME } from "@/lib/config";

export function Wordmark() {
  return (
    <>
      <span className="brand-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: mascotHeadSvg() }} />
      {SITE_NAME}
    </>
  );
}

/** The Purrhaps cat. Decorative: put any meaning in nearby text. */
export function Mascot({ mood, className = "" }: { mood: Mood; className?: string }) {
  // mascotSvg() returns a static string built from constants, so this is safe.
  return <span className={`mascot ${className}`} data-mood={mood} dangerouslySetInnerHTML={{ __html: mascotSvg(mood) }} />;
}

/** Inline decorative paw SVG from @purrhaps/theme (used in UI instead of emoji). */
export function PawIcon({ className = "" }: { className?: string }) {
  return (
    <span
      className={`paw-icon ${className}`.trim()}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PAW_SVG }}
    />
  );
}

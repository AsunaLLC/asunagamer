import { mascotHeadSvg, restingSvg, type Mood, PAW_SVG } from "@purrhaps/theme";
import { SITE_NAME } from "@/lib/config";
import { useResultArt } from "./OnDemand";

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
  const result = mood === "won" || mood === "lost";
  const art = useResultArt(result);
  // A cold result link keeps the same square idle pose until the reaction is ready.
  const svg = result ? art?.mascotSvg(mood) ?? restingSvg("smug") : restingSvg(mood);
  return <span className={`mascot ${className}`} data-mood={mood} dangerouslySetInnerHTML={{ __html: svg }} />;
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

import type { Reaction } from "@purrhaps/theme";
import { Mascot } from "./Mascot";

/**
 * Mewtex in the game page's top bar, watching you play. After a guess it
 * changes mood and briefly says something (DailyGame decides what and when).
 */
export function Watcher({ reaction }: { reaction: Reaction | null }) {
  return (
    <div className="watcher">
      <Mascot mood={reaction?.mood ?? "smug"} className="watcher-cat" />
      <p className={`bubble watcher-bubble${reaction ? " visible" : ""}`} role="status" aria-live="polite">
        {reaction?.line ?? ""}
      </p>
    </div>
  );
}

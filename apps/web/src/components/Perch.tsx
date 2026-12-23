import type { PerchState } from "@/lib/useWatch";
import { Mascot } from "./Mascot";

/**
 * Mewtex perched on the game's top edge, watching you play. A strip of its
 * own between the top bar and the game, counted in the game's screen
 * (`screenEdges`), so the game never sits under it. Every reaction changes
 * the face and gives a little hop (`data-beat` restarts the animation);
 * only some come with a line, which opens to the cat's left.
 */
export function Perch({ perch }: { perch: PerchState }) {
  return (
    <div className="perch" data-screen-perch>
      <p className={`bubble perch-bubble${perch.line ? " visible" : ""}`} role="status" aria-live="polite">
        {perch.line ?? ""}
      </p>
      <span className="perch-seat" data-beat={perch.beat === 0 ? undefined : perch.beat % 2}>
        <Mascot mood={perch.mood} className="perch-cat" />
      </span>
    </div>
  );
}

import type { Mood } from "@purrhaps/theme";
import { Mascot } from "./Mascot";

/** Mewtex with a speech bubble. */
export function MewtexSays({ mood, line, size = "md" }: { mood: Mood; line: string; size?: "md" | "lg" }) {
  return (
    <div className={`mewtex-says mewtex-says-${size}`}>
      <Mascot mood={mood} className="mewtex-says-cat" />
      <p className="bubble">{line}</p>
    </div>
  );
}

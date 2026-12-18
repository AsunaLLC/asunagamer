import type { Celebration, Mood } from "@purrhaps/theme";
import { Mascot } from "./Mascot";

/**
 * Mewtex with a speech bubble. `react` plays its finish reaction once:
 * gloating on a miss, glitching on a Purrfect, toppling over on a rare one
 * and storming off on a clean sweep.
 */
export function MewtexSays({ mood, line, size = "md", react }: { mood: Mood; line: string; size?: "md" | "lg"; react?: Celebration }) {
  const glitch = react === "purrfect" || react === "rare" || react === "sweep";
  return (
    <div className={`mewtex-says mewtex-says-${size}`} data-react={react}>
      <span className="mewtex-says-body">
        <Mascot mood={mood} className="mewtex-says-cat" />
        {glitch && <Mascot mood="error" className="mewtex-says-cat mewtex-glitch" />}
      </span>
      <p className="bubble">{line}</p>
    </div>
  );
}

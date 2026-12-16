import { el, type IntroOptions } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";

/** A fictional cat flap, not one of today's patent cases. */
const FLAP = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 130"><g fill="none" stroke="${PALETTE.ink}" stroke-width="4"><rect x="45" y="12" width="110" height="106" rx="8"/><path d="M70 45h60v60H70zM70 45l80 20v40l-20 0M75 45h50"/><path d="M170 58q22 20 0 40" stroke-dasharray="5 5"/></g></svg>`,
)}`;

function scene(stage: HTMLElement, approved = false) {
  const root = stage.appendChild(el("div", "demo"));
  root.inert = true;
  const image = root.appendChild(el("img", "demo-image"));
  image.src = FLAP;
  image.alt = "A cat flap hanging from its top edge";
  root.appendChild(el("p", "", "Evidence: the panel hangs from the top. Its bottom edge swings in either direction."));
  root.appendChild(el("p", "claim", "A sliding panel runs in side rails."));
  const pick = root.appendChild(el("p", `claim${approved ? " approved" : " kit-tap"}`, "A top hinge lets the panel swing."));
  if (approved) pick.appendChild(el("b", "", " · Approved"));
}

export const INTRO: IntroOptions = {
  title: "Purrtent Pending",
  tagline: "The invention's name is no secret. Can you explain how it works?",
  rules: [
    "Examine five patent cases, one at a time. Each gives you a drawing, its name and two pieces of evidence.",
    "Five competing claims describe how it works. Tap the one supported by the evidence, then File claim. Tap the drawing to inspect it.",
    "Every filing costs a paw. A wrong claim is crossed out; a right one opens the explanation and the next case.",
    "Approve all five cases within eight filings. Five correct first picks are Purrfect; each extra filing lowers your score.",
  ],
  demo: [
    { caption: "No naming quiz: this is a cat flap. Study what can move.", render: (stage) => scene(stage) },
    {
      caption: "Use the evidence to rule out the sliding-panel claim. The top edge stays put.",
      duration: 3600,
      render(stage) {
        scene(stage);
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
          stage.replaceChildren();
          scene(stage, true);
          return;
        }
        const root = stage.firstChild;
        setTimeout(() => {
          if (!root?.isConnected) return;
          stage.replaceChildren();
          scene(stage, true);
        }, 1600);
      },
    },
    { caption: "File the supported claim, read why it works, then open the next case. Eight paws for five cases.", render: (stage) => scene(stage, true) },
  ],
};

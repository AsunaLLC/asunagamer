/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { element, type IntroOptions } from "@purrhaps/play";
import { limit, type Step } from "./logic";
import { choice, progress, title, trailList, trailMarks } from "./view";

// A demo trail (not today's puzzle). Every credit is real:
// Meryl Streep is in Mamma Mia! and The Devil Wears Prada, Anne Hathaway in
// The Devil Wears Prada and The Princess Diaries, Julie Andrews in The
// Princess Diaries and Mary Poppins, Amanda Seyfried in Mamma Mia! and Les Misérables.
const FROM = "Mamma Mia!";
const TO = "Mary Poppins";
const TRAIL: Step[] = [
  { actor: "Meryl Streep", movie: "The Devil Wears Prada" },
  { actor: "Anne Hathaway", movie: "The Princess Diaries" },
  { actor: "Julie Andrews", movie: TO },
];
const DETOUR: Step = { actor: "Amanda Seyfried", movie: "Les Misérables" };

function scene(build: () => HTMLElement[]) {
  return (stage: HTMLElement) => {
    const wrap = element("div", "", "demo");
    wrap.append(...build());
    stage.append(wrap);
  };
}

function popLast(list: HTMLOListElement) {
  list.lastElementChild?.classList.add("kit-pop");
  return list;
}

function compare(label: string, links: number, note: string) {
  const row = element("div", "", "demo-compare kit-pop");
  row.append(element("span", label), trailMarks(links, true), element("span", note));
  return row;
}

function tapped(step: Step) {
  const node = choice("div", step);
  node.classList.add("kit-tap");
  return node;
}

function later(node: HTMLElement, ms: number) {
  node.style.animationDelay = `${ms}ms`;
  return node;
}

export const INTRO: IntroOptions = {
  title: "Six Degrees",
  tagline: "Two movies, one cast list. Sniff out the shortest trail between them.",
  rules: [
    "Start at the first movie and reach the last one through actors they share.",
    "Each pick must share a featured actor from today’s cast with your last movie.",
    "Links are final and you get six at most. A dead end loses the scent.",
    "Every link beyond the shortest trail is a detour and costs points. No detours is Purrfect.",
  ],
  demo: [
    {
      caption: "Link the first movie to the last, one shared actor at a time.",
      render: scene(() => [title(FROM, TO), progress(0, limit), trailList(FROM, [])]),
    },
    {
      caption: "Tap a movie that shares a featured actor with the end of your trail.",
      render: scene(() => [trailList(FROM, []), tapped(TRAIL[0]!), choice("div", DETOUR)]),
    },
    {
      caption: "The shared actor joins your trail. Links are final: no take-backs.",
      render: scene(() => [progress(1, limit), popLast(trailList(FROM, TRAIL.slice(0, 1)))]),
    },
    {
      caption: "Keep linking until you reach the goal, in six links or fewer.",
      duration: 3600,
      render: scene(() => [progress(3, limit), popLast(trailList(FROM, TRAIL, "compact"))]),
    },
    {
      caption: "Then compare with the shortest trail. Each extra link is a detour.",
      duration: 3800,
      render: scene(() => [compare("You", 4, "1 detour"), later(compare("Shortest", 3, "Purrfect"), 600)]),
    },
  ],
};

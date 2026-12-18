/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { element, type IntroOptions } from "@purrhaps/play";
import { limit, type Step } from "./logic";
import { choice, distanceLine, linksAway, progress, title, trailList, trailMarks, undoControl } from "./view";

// A demo trail (not a real puzzle). Every credit is real: Meryl Streep is in
// Mamma Mia! and The Devil Wears Prada, Anne Hathaway in The Devil Wears Prada
// and The Princess Diaries, Julie Andrews in The Princess Diaries and Mary
// Poppins, Dick Van Dyke in Mary Poppins and Chitty Chitty Bang Bang, and
// Pierce Brosnan in Mamma Mia! and GoldenEye.
const FROM = "Mamma Mia!";
const TO = "Chitty Chitty Bang Bang";
const TRAIL: Step[] = [
  { actor: "Meryl Streep", movie: "The Devil Wears Prada" },
  { actor: "Anne Hathaway", movie: "The Princess Diaries" },
  { actor: "Julie Andrews", movie: "Mary Poppins" },
  { actor: "Dick Van Dyke", movie: TO },
];
const WRONG: Step = { actor: "Pierce Brosnan", movie: "GoldenEye" };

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

function compare(label: string, picks: number, note: string) {
  const row = element("div", "", "demo-compare kit-pop");
  row.append(element("span", label), trailMarks(picks, true), element("span", note));
  return row;
}

function tapped<T extends HTMLElement>(node: T) {
  node.classList.add("kit-tap");
  return node;
}

function later(node: HTMLElement, ms: number) {
  node.style.animationDelay = `${ms}ms`;
  return node;
}

export const INTRO: IntroOptions = {
  title: "Reel Prowl",
  tagline: "Two movies, one cast list. Find the shortest trail of shared actors between them.",
  rules: [
    "Get from the first movie to the last, one shared actor at a time.",
    "Tap a movie that shares a featured actor with the last movie in your trail.",
    "After each pick you see how many links away the goal is. The shortest trail is always 4 links.",
    "Took a wrong turn? Undo it. You have 5 picks, one more than the shortest trail, and an undone pick still counts.",
    "Match the shortest trail to score 100. Each extra pick costs 15 points.",
  ],
  demo: [
    {
      caption: "Get from the first movie to the last, one shared actor at a time.",
      render: scene(() => [title(FROM, TO), progress(0, limit), trailList(FROM, []), distanceLine(linksAway(TO, 4))]),
    },
    {
      caption: "Tap a movie that shares an actor with the last movie in your trail.",
      render: scene(() => [trailList(FROM, []), tapped(choice("div", WRONG)), choice("div", TRAIL[0]!)]),
    },
    {
      caption: "After each pick you see how far the goal is. This pick was a dead end.",
      duration: 3600,
      render: scene(() => [
        progress(1, limit),
        popLast(trailList(FROM, [WRONG])),
        distanceLine("Dead end: nothing from here reaches the goal.", "worse"),
      ]),
    },
    {
      caption: "Undo takes it back. The pick still counts, so a wrong turn costs points, not the game.",
      duration: 3800,
      render: scene(() => [progress(1, limit), trailList(FROM, [WRONG]), tapped(undoControl("div"))]),
    },
    {
      caption: "Keep picking movies that bring the goal closer until you reach it.",
      duration: 3600,
      render: scene(() => [progress(5, limit), popLast(trailList(FROM, TRAIL, "compact"))]),
    },
    {
      caption: "Then compare with the shortest trail. Each extra pick costs 15 points.",
      duration: 3800,
      render: scene(() => [compare("You", 5, "5 picks · score 85"), later(compare("Shortest", 4, "4 picks · score 100"), 600)]),
    },
  ],
};

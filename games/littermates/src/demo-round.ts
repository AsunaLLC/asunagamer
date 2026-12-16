/** The how-to-play demo round. Different species from every real round. */
import type { Round } from "./logic";

export const DEMO_ROUND: Round = {
  level: "Demo",
  species: [
    { name: "Bottlenose dolphin", latin: "Tursiops truncatus" },
    { name: "Great white shark", latin: "Carcharodon carcharias" },
    { name: "Blue whale", latin: "Balaenoptera musculus" },
    { name: "Orca", latin: "Orcinus orca" },
  ],
  tree: [0, 3, 2, 1],
  clade: "Delphinidae",
  why: "Orcas are the biggest dolphins. Blue whales are filter feeders on another branch, and sharks are fish.",
};

import { seededShuffle } from "@purrhaps/play/shuffle";

const groups = [
  { trio: ["Lynx", "Ocelot", "Serval"], odd: "Fennec", why: "The other three are wild cats. A fennec is a fox." },
  { trio: ["June", "April", "September"], odd: "August", why: "The other months have 30 days. August has 31." },
  { trio: ["Oslo", "Stockholm", "Helsinki"], odd: "Bergen", why: "The other cities are national capitals. Bergen is not." },
  { trio: ["Au", "Ag", "Cu"], odd: "Fe", why: "Gold, silver and copper are in group 11 of the periodic table. Iron is in group 8." },
  { trio: ["Civic", "Level", "Radar"], odd: "Rotorcraft", why: "The other words read the same backwards." },
  { trio: ["Ceres", "Pluto", "Eris"], odd: "Triton", why: "The other three are dwarf planets. Triton is a moon of Neptune." },
];

export const count = groups.length;
export function rounds(seed: number) {
  return groups.map(({ trio, odd, why }, i) => ({
    odd, why, choices: seededShuffle([...trio, odd], seed + i),
  }));
}

export function marks(seed: number, picks: string[]) {
  const games = rounds(seed);
  if (picks.length > count || picks.some((pick, i) => !games[i]!.choices.includes(pick))) {
    throw new Error("Invalid saved picks.");
  }
  return picks.map((pick, i) => pick === games[i]!.odd);
}

import { type AvatarId, defaultAvatar } from "@/lib/avatars";
import type { Player } from "@/social/links";

const ink = "#302039";
const cream = "#fff9e9";

type Coat = {
  label: string;
  fur: string;
  markings?: string;
  eyes?: "happy" | "wink" | "sleepy";
  iris?: string;
  bib?: boolean;
};

const coats: Record<AvatarId, Coat> = {
  ginger: { label: "Ginger tabby", fur: "#ffb452", markings: "#c15b25", bib: true },
  tuxedo: { label: "Tuxedo", fur: "#39354a", iris: "#b9ea93" },
  siamese: { label: "Siamese", fur: "#f5d7ab", markings: "#734637", iris: "#8ce7ff" },
  silver: { label: "Silver tabby", fur: "#bfc7d8", markings: "#666882", eyes: "happy" },
  black: { label: "Black cat", fur: "#30283f", iris: "#ffda58" },
  patches: { label: "Spotted cat", fur: cream, markings: "#514255", eyes: "wink" },
  snow: { label: "Snow white", fur: cream, iris: "#71d2ea" },
  brown: { label: "Brown tabby", fur: "#cb9064", markings: "#69382a", eyes: "sleepy", bib: true },
  smoke: { label: "Smoky grey", fur: "#8389ab", iris: "#ffdb7b", bib: true },
  peaches: { label: "Peaches and cream", fur: "#fa9764", eyes: "happy" },
  tortie: { label: "Tortoiseshell", fur: "#463345", markings: "#eb883e", iris: "#ffdb85" },
  seal: { label: "Seal point", fur: "#edd3c1", markings: "#574052", eyes: "happy" },
};

function Markings({ id, color }: { id: AvatarId; color?: string }) {
  switch (id) {
    case "ginger":
    case "silver":
    case "brown":
      return <path fill={color} d="M15 12Q18 11 19 11L20 19Q17 18 15 12M21 10H27Q24 30 21 10M29 11L33 12Q31 18 28 19ZM4 26L11 29L4 31ZM44 26L37 29L44 31Z" />;
    case "tuxedo":
    case "peaches":
      return <path fill={cream} d="M5 32Q18 33 21 22Q24 13 27 22Q30 33 43 32Q40 42 24 42Q8 42 5 32" />;
    case "siamese":
    case "seal":
      return <path fill={color} d="M7 24Q8 15 18 18Q24 21 30 18Q40 15 41 24Q40 37 24 39Q8 37 7 24" />;
    case "patches":
      return <path fill={color} d="M6 21L7 7Q8 4 17 11Q24 16 19 24Q11 32 6 21M35 15Q39 10 42 17L43 23Q36 24 35 15" />;
    case "tortie":
      return <path fill={color} d="M6 19L7 6Q8 4 17 11L23 10Q26 23 17 22Q12 21 10 27L4 26ZM27 37Q31 27 43 29L41 35Q35 41 28 41ZM29 12L37 9L35 17Z" />;
    default:
      return null;
  }
}

function Eye({ closed, iris }: { closed: boolean; iris?: string }) {
  return closed ? (
    <path d="M11 26Q15 20 19 26" fill="none" stroke={iris ?? ink} strokeWidth="2.8" />
  ) : (
    <>
      {iris && <ellipse cx="15" cy="25" rx="5" ry="5.7" fill={iris} stroke={ink} strokeWidth="1.5" />}
      <ellipse cx="15" cy="25" rx={iris ? 2.6 : 3.6} ry="4.3" fill={ink} />
      <circle cx="14" cy="23" r="1.45" fill="white" />
    </>
  );
}

export function Avatar({ player, small = false }: { player: Pick<Player, "id" | "color" | "avatar">; small?: boolean }) {
  const id = player.avatar ?? defaultAvatar(player.id);
  const { fur, eyes, iris, markings, bib } = coats[id];
  const point = id === "siamese" || id === "seal";
  const light = point || id === "black" || id === "tortie";
  const face = "M5 19Q4 3 8 4Q11 4 17 10Q24 8 31 10Q37 4 40 4Q44 3 43 19C50 34 40 43 24 43S-2 34 5 19Z";
  return (
    <span aria-hidden="true" className={small ? "avatar avatar-small" : "avatar"} data-avatar={id} style={{ backgroundColor: player.color }}>
      <svg viewBox="0 0 48 48" strokeLinecap="round" strokeLinejoin="round">
        <path d={face} fill={fur} />
        {point && <path fill={markings} d="M5 19L6 5L9 4L17 10Q10 13 5 19M43 19L42 5L39 4L31 10Q38 13 43 19" />}
        <Markings id={id} color={markings} />
        {bib && <ellipse cx="24" cy="35" rx="11" ry="7.5" fill={cream} />}
        <path d={face} fill="none" stroke={ink} strokeWidth="2.6" />
        <path fill="#ff9a9d" d="M9 9L14 13L9 16ZM39 9L34 13L39 16Z" />
        <g transform={eyes === "sleepy" ? "translate(0 50) scale(1 -1)" : undefined}>
          <Eye closed={!!eyes} iris={id === "patches" || id === "seal" ? cream : iris} />
          <g transform="translate(48 0) scale(-1 1)">
            <Eye closed={eyes === "happy" || eyes === "sleepy"} iris={id === "seal" ? cream : iris} />
          </g>
        </g>
        <path d="M19 33Q21 36 24 32Q27 36 29 33" stroke={light ? cream : ink} fill="none" strokeWidth="2.1" />
        <path d="M21 29Q24 28 27 29L24 32Z" fill={light ? "#ffadb2" : ink} />
        <path d="M9 31H13M35 31H39" stroke="#fa9193" strokeWidth="2.5" />
      </svg>
    </span>
  );
}

export function avatarLabel(id: AvatarId) {
  return coats[id].label;
}

import type { Metadata } from "next";
import { GameIndex } from "@/components/GameIndex";
import { SITE_NAME } from "@/lib/config";

// TEMPORARY development aid: every game and its puzzles. Kept out of search.
export const metadata: Metadata = { title: `All games · ${SITE_NAME}`, robots: { index: false, follow: false } };

export default function AllGamesPage() {
  return <GameIndex />;
}

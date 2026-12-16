import type { Metadata } from "next";
import { GameBrowser } from "@/components/GameBrowser";
import { SITE_NAME } from "@/lib/config";

export const metadata: Metadata = {
  title: `All games · ${SITE_NAME}`,
  description: `Browse and play every published ${SITE_NAME} game.`,
};

export default function GamesPage() {
  return <GameBrowser />;
}

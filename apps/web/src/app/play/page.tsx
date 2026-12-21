import { pageMetadata } from "@/lib/seo";
import { DailyGame } from "@/components/DailyGame";
import { SITE_NAME } from "@/lib/config";

export const metadata = pageMetadata("/play/", `Play today's puzzles · ${SITE_NAME}`,
  "Start today's puzzle set or pick up where you left off. Finish each puzzle to unlock the next, then share your score.");

export default function PlayPage() {
  return <DailyGame />;
}

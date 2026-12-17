import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/config";
import { Speedrun } from "@/speedrun/Speedrun";

// A local playtest tool: not linked from the site and kept out of search.
export const metadata: Metadata = { title: `Speedrun · ${SITE_NAME}`, robots: { index: false, follow: false } };

export default function SpeedrunPage() {
  return <Speedrun />;
}

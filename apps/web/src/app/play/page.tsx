import type { Metadata } from "next";
import { DailyGame } from "@/components/DailyGame";
import { SITE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: `Play · ${SITE_NAME}` };

export default function PlayPage() {
  return <DailyGame />;
}

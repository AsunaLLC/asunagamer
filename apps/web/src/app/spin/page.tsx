import type { Metadata } from "next";
import { SpinGame } from "@/components/SpinGame";
import { SITE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: `Random game · ${SITE_NAME}` };

export default function SpinPage() {
  return <SpinGame />;
}

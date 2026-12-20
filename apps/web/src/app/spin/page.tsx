import { pageMetadata } from "@/lib/seo";
import { SpinGame } from "@/components/SpinGame";
import { SITE_NAME } from "@/lib/config";

export const metadata = pageMetadata("/spin/", `Random game · ${SITE_NAME}`,
  "Spin for a random puzzle from the Purrhaps game library. Practice on a separate level without changing your daily streak.");

export default function SpinPage() {
  return <SpinGame />;
}

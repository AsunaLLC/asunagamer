import type { MetadataRoute } from "next";
import { IS_STAGING } from "@/lib/config";
import { absolute, routes } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return IS_STAGING ? [] : routes.map((path) => ({ url: absolute(path) }));
}

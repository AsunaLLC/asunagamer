import type { MetadataRoute } from "next";
import { IS_STAGING } from "@/lib/config";
import { AI_CRAWLERS, PRIVATE_PATHS, STAGING_ALLOWED_CRAWLERS } from "@/lib/discovery";
import { absolute } from "@/lib/seo";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  const everyone = { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS };
  if (IS_STAGING) {
    // Search engines may crawl staging to read its noindex tags; AI crawlers stay out.
    const shut = AI_CRAWLERS.filter((bot) => !STAGING_ALLOWED_CRAWLERS.includes(bot));
    return { rules: [everyone, { userAgent: shut, disallow: "/" }] };
  }
  return {
    rules: [everyone, { userAgent: [...AI_CRAWLERS], allow: "/", disallow: PRIVATE_PATHS }],
    sitemap: absolute("/sitemap.xml"),
  };
}

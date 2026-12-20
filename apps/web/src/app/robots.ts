import type { MetadataRoute } from "next";
import { IS_STAGING } from "@/lib/config";
import { absolute } from "@/lib/seo";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/cdn/" },
    sitemap: IS_STAGING ? undefined : absolute("/sitemap.xml"),
  };
}

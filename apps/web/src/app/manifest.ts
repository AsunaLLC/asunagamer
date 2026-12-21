import type { MetadataRoute } from "next";
import { BASE_PATH, SITE_NAME, SITE_TAGLINE } from "@/lib/config";

export const dynamic = "force-static";

/** Add to Home Screen. Paths carry BASE_PATH so the app still installs if the site is served under one. */
export default function manifest(): MetadataRoute.Manifest {
  const root = `${BASE_PATH}/`;
  return {
    id: root,
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_TAGLINE,
    start_url: root,
    scope: root,
    display: "standalone",
    // --pp-cream, the page background, so the splash screen and status bar match the site.
    background_color: "#fff3dc",
    theme_color: "#fff3dc",
    icons: [
      { src: `${BASE_PATH}/icons/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${BASE_PATH}/icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${BASE_PATH}/icons/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

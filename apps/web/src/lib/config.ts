/** Display name of the platform. */
export const SITE_NAME = "Purrhaps";

export const SITE_TAGLINE = "One puzzle a day, for everyone. Purrhaps you'll get it.";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Where game bundles and daily manifests are served from. Defaults to the
 * cdn/ folder of this same static site; point it at a real CDN later.
 */
export const CDN_BASE_URL = (process.env.NEXT_PUBLIC_CDN_BASE_URL ?? `${BASE_PATH}/cdn`).replace(/\/$/, "");

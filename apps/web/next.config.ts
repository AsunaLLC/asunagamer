import type { NextConfig } from "next";

// GitHub Pages serves project sites under /<repo>; the Pages workflow sets
// NEXT_PUBLIC_BASE_PATH. Locally it is empty.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ["@purrhaps/core", "@purrhaps/sdk", "@purrhaps/theme"],
  // Playtest feedback issues record which build the tester played.
  env: { NEXT_PUBLIC_SITE_COMMIT: process.env.NEXT_PUBLIC_SITE_COMMIT ?? process.env.GITHUB_SHA ?? "" },
};

export default nextConfig;

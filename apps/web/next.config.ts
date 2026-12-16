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
};

export default nextConfig;

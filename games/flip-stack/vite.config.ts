/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Games ship as ONE self-contained index.html. The game runs in a sandboxed
// iframe with an opaque origin, where fetching sibling files would need CORS;
// a single file sidesteps that and makes bundles trivial to publish and audit.
export default defineConfig({
  base: "./",
  plugins: [viteSingleFile()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  // Bot simulations and level checks are slow on CI runners.
  test: { testTimeout: 120_000 },
});

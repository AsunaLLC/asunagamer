import { defineConfig, devices } from "@playwright/test";

// Runs against the static export in out/. Build first: `pnpm build` at the repo root.
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:3100",
    // Desktop Chrome says en-US, whose region default is imperial; specs read metric values unless
    // they opt out (units.spec.ts clears this to test the region default).
    storageState: { cookies: [], origins: [{ origin: "http://localhost:3100", localStorage: [{ name: "dg:v2:units", value: "metric" }] }] },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node ../../scripts/serve-static.mjs out --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
  },
});

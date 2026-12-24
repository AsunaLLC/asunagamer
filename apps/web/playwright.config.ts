import { defineConfig, devices } from "@playwright/test";

// Runs against the static export in out/. Build first: `pnpm build:all` at the repo root (every queued day published).
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  // Tests, not files, are the unit of work: CI's 4 shards (and the workers in
  // each) split evenly. Every test gets its own browser context, so none may
  // depend on another having run.
  fullyParallel: true,
  use: {
    baseURL: "http://localhost:3100",
  },
  // A fixed locale, not the machine's: dates and the units region default must not vary. Specs
  // also save a units choice (metric) through e2e/fixtures.ts; units.spec.ts covers both systems.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], locale: "en-US" } }],
  webServer: {
    command: "node ../../scripts/serve-static.mjs out --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
  },
});

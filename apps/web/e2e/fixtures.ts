import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

/**
 * Every spec runs with a saved units choice, so what it reads never depends on the machine's
 * locale or on which origin serves the build. Override with `test.use({ units: "imperial" })`,
 * or `units: null` to test the region default.
 */
export const test = base.extend<{ units: "metric" | "imperial" | null; pinUnits: void }>({
  units: ["metric", { option: true }],
  pinUnits: [
    async ({ context, units }, use) => {
      if (units) {
        await context.addInitScript((choice) => {
          if (window !== window.top) return; // game frames are sandboxed: no storage at all
          if (localStorage.getItem("dg:v2:units") === null) localStorage.setItem("dg:v2:units", choice);
        }, units);
      }
      await use();
    },
    { auto: true },
  ],
});

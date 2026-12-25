import { describe, expect, it } from "vitest";
import { parseRollupHealth, rollupProblem } from "./rollup-health";

const now = new Date("2027-01-01T12:30:00Z");

describe("rollupProblem", () => {
  it("is fine when the last run worked recently", () => {
    expect(rollupProblem({ lastRunAt: "2027-01-01T12:07:00+00:00", lastStatus: "succeeded", lastSuccessAt: "2027-01-01T12:07:00+00:00" }, now)).toBeNull();
  });

  it("alerts as soon as a run fails", () => {
    expect(rollupProblem({ lastRunAt: "2027-01-01T12:07:00+00:00", lastStatus: "failed", lastSuccessAt: "2027-01-01T11:07:00+00:00" }, now))
      .toBe("The hourly usage rollup failed at 2027-01-01T12:07:00+00:00; last worked 2027-01-01T11:07:00+00:00");
  });

  it("alerts when the job stops running, but not for one late run", () => {
    expect(rollupProblem({ lastRunAt: "2027-01-01T10:07:00+00:00", lastStatus: "succeeded", lastSuccessAt: "2027-01-01T10:07:00+00:00" }, now)).toBeNull();
    expect(rollupProblem({ lastRunAt: "2027-01-01T09:07:00+00:00", lastStatus: "succeeded", lastSuccessAt: "2027-01-01T09:07:00+00:00" }, now))
      .toBe("The hourly usage rollup hasn't run since 2027-01-01T09:07:00+00:00");
    expect(rollupProblem({ lastRunAt: null, lastStatus: null, lastSuccessAt: null }, now)).toBe("The hourly usage rollup has never worked");
  });
});

describe("parseRollupHealth", () => {
  it("rejects a missing job and malformed replies", () => {
    expect(() => parseRollupHealth(null)).toThrow(/no rollup-events job/);
    expect(() => parseRollupHealth([])).toThrow(/unexpected/);
    expect(() => parseRollupHealth({ lastRunAt: 1 })).toThrow(/lastRunAt/);
    expect(parseRollupHealth({ lastRunAt: null, lastStatus: "succeeded", lastSuccessAt: "x" })).toEqual({ lastRunAt: null, lastStatus: "succeeded", lastSuccessAt: "x" });
  });
});

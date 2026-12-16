import { afterEach, describe, expect, it } from "vitest";
import { simRuntime, syncRuntime } from "./runtime";

afterEach(() => syncRuntime(false, 0, 1));

describe("S1151 runtime speed", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "keeps speed finite for %s",
    (badSpeed) => {
      syncRuntime(true, badSpeed, 1);
      expect(Number.isFinite(simRuntime.speed)).toBe(true);
      expect(simRuntime.speed).toBe(0);
    },
  );

  it("keeps normal speed values", () => {
    syncRuntime(true, 12.5, 1);
    expect(simRuntime.speed).toBeCloseTo(12.5, 6);
  });
});

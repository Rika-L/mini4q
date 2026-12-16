import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { motorForce } from "./vehicle-dynamics";

describe("S1079 motorForce", () => {
  it("falls back to default params instead of throwing on a non-object container", () => {
    const expected = motorForce(DEFAULT_PHYSICS_PARAMS, 1.4, true);
    for (const bad of [null, undefined, 42, "fast"]) {
      expect(() => motorForce(bad as never, 1.4, true)).not.toThrow();
      expect(motorForce(bad as never, 1.4, true)).toBeCloseTo(expected, 9);
    }
  });
});

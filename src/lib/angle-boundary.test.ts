import { describe, expect, it } from "vitest";
import { angleDelta } from "./angle";

describe("angleDelta at the pi seam", () => {
  it("keeps the documented (-pi, pi] range at the half-turn boundary", () => {
    expect(angleDelta(0, Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(angleDelta(0, -Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(angleDelta(Math.PI, 0)).toBeCloseTo(Math.PI, 12);
    expect(angleDelta(-Math.PI, 0)).toBeCloseTo(Math.PI, 12);
  });

  it("never returns -pi, which lies outside (-pi, pi]", () => {
    for (let step = 0; step < 32; step++) {
      const angle = (step / 32) * Math.PI * 2 - Math.PI;
      const delta = angleDelta(0, angle);
      expect(delta).toBeGreaterThan(-Math.PI + 1e-9);
      expect(delta).toBeLessThanOrEqual(Math.PI + 1e-9);
    }
  });

  it("preserves ordinary shortest-angle behaviour", () => {
    expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 12);
    expect(angleDelta(0, Math.PI - 0.001)).toBeCloseTo(Math.PI - 0.001, 12);
  });
});

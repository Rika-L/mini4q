import { describe, expect, it } from "vitest";
import { VehicleSimulation } from "./vehicle";

describe("S1145 setParams malformed patch", () => {
  it("ignores non-object patches without discarding the last valid patch", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never);
    vehicle.setParams({ engineForce: 5 });

    for (const bad of [null, undefined, 42, "fast", []] as const) {
      expect(() => vehicle.setParams(bad as never)).not.toThrow();
    }

    const params = (vehicle as unknown as { params: { engineForce: number } }).params;
    expect(params.engineForce).toBe(5);
  });
});

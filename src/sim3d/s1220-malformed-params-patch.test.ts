import { describe, expect, it } from "vitest";
import { VehicleSimulation } from "./vehicle";

describe("S1220 malformed params patch", () => {
  it("ignores a patch with a throwing ownKeys trap without dropping the last valid patch", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never);
    vehicle.setParams({ engineForce: 5 });

    const hostile = new Proxy({}, {
      ownKeys() { throw new Error("bad keys"); },
      getOwnPropertyDescriptor() { return undefined; },
      get(_target, key) { return key === "engineForce" ? 99 : undefined; },
    });
    expect(() => vehicle.setParams(hostile as never)).not.toThrow();

    const params = (vehicle as unknown as { params: { engineForce: number } }).params;
    expect(params.engineForce).toBe(5);
  });

  it("still copies known finite keys from ordinary patches", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never);
    vehicle.setParams({ engineForce: 7, maxSpeed: 12 });
    const params = (vehicle as unknown as { params: { engineForce: number; maxSpeed: number } }).params;
    expect(params.engineForce).toBe(7);
    expect(params.maxSpeed).toBe(12);
  });
});

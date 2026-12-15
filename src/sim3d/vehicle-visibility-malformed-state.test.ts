import { describe, expect, it } from "vitest";
import { selectVehicleModelVisible } from "./vehicle-visibility";

describe("selectVehicleModelVisible malformed state", () => {
  it("shows the car model without throwing for non-object states", () => {
    for (const bad of [null, undefined, 42, "onboard", []]) {
      expect(() => selectVehicleModelVisible(bad as never)).not.toThrow();
      expect(selectVehicleModelVisible(bad as never)).toBe(true);
    }
  });

  it("hides the car model only in onboard mode", () => {
    expect(selectVehicleModelVisible({ cameraMode: "onboard" })).toBe(false);
    expect(selectVehicleModelVisible({ cameraMode: "orbit" })).toBe(true);
    expect(selectVehicleModelVisible({ cameraMode: "follow" })).toBe(true);
  });
});

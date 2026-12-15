import { describe, expect, it } from "vitest";
import { useFreeBodySimStore } from "@/state/sim-freebody-store";
import { selectVehicleModelVisible } from "./vehicle-visibility";

describe("车载视角车体可见性", () => {
  it("切换到车载视角时应隐藏车体模型", () => {
    useFreeBodySimStore.getState().setCameraMode("onboard");
    expect(useFreeBodySimStore.getState().cameraMode).toBe("onboard");
    expect(selectVehicleModelVisible(useFreeBodySimStore.getState())).toBe(false);
  });

  it("非车载视角应显示车体模型", () => {
    for (const mode of ["orbit", "follow"] as const) {
      useFreeBodySimStore.getState().setCameraMode(mode);
      expect(selectVehicleModelVisible(useFreeBodySimStore.getState())).toBe(true);
    }
  });
});

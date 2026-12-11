import { describe, expect, it } from "vitest";
import { simulationDeltaFor } from "./freebody-scene";
import { useFreeBodySimStore } from "@/state/sim-freebody-store";

describe("free-body simulation rate", () => {
  it("scales the physics delta with the selected rate", () => {
    expect(simulationDeltaFor(1 / 60, 0.5)).toBeCloseTo(1 / 120, 9);
    expect(simulationDeltaFor(1 / 60, 1)).toBeCloseTo(1 / 60, 9);
    expect(simulationDeltaFor(1 / 60, 2)).toBeCloseTo(1 / 30, 9);
  });

  it("caps a stalled frame before applying the rate", () => {
    expect(simulationDeltaFor(1, 2)).toBeCloseTo(0.1, 9);
  });

  it("advances HUD time by simulated seconds without rescaling twice", () => {
    useFreeBodySimStore.getState().reset();
    useFreeBodySimStore.setState({ rate: 2 });
    const delta = simulationDeltaFor(1 / 60, useFreeBodySimStore.getState().rate);
    useFreeBodySimStore.getState().advance(delta);
    expect(useFreeBodySimStore.getState().time).toBeCloseTo(delta, 9);
    useFreeBodySimStore.setState({ rate: 1 });
  });
});

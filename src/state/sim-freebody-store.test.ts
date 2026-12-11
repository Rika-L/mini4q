import { describe, expect, it } from "vitest";
import { useFreeBodySimStore } from "./sim-freebody-store";

describe("free body sim store", () => {
  it("clears the braking state when the simulation is reset", () => {
    const store = useFreeBodySimStore;
    store.getState().setBraking(true);
    expect(store.getState().braking).toBe(true);
    store.getState().reset();
    expect(store.getState().braking).toBe(false);
    expect(store.getState().playing).toBe(false);
  });
});

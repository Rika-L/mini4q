import { describe, expect, it } from "vitest";
import type { VisualMeshBuffer } from "./visual-geometry";
import { visualMeshMaterialProps } from "./visual-geometry";

function buffer(overrides: Partial<VisualMeshBuffer> = {}): VisualMeshBuffer {
  return {
    key: "mesh",
    positions: new Float32Array(),
    colors: new Float32Array(),
    indices: new Uint32Array(),
    ...overrides,
  };
}

describe("S1208 visual mesh material props", () => {
  it("normalises malformed flags and numeric material props", () => {
    const props = visualMeshMaterialProps(buffer({
      transparent: "yes" as never,
      opacity: Number.NaN,
      depthWrite: 0 as never,
      polygonOffsetFactor: Number.POSITIVE_INFINITY,
      polygonOffsetUnits: Number.NaN,
    }));

    expect(props).toEqual({
      transparent: false,
      opacity: 1,
      depthWrite: true,
      polygonOffset: false,
      polygonOffsetFactor: 0,
      polygonOffsetUnits: 0,
    });
  });

  it("keeps ordinary translucent depth-biased materials unchanged", () => {
    const props = visualMeshMaterialProps(buffer({
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8,
    }));

    expect(props).toEqual({
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8,
    });
  });
});

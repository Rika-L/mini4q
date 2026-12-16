import { describe, expect, it } from "vitest";
import type { VisualMeshBuffer } from "@/render3d/visual-geometry";
import { staticMeshMaterialProps } from "./freebody-scene";

function buffer(overrides: Partial<VisualMeshBuffer> = {}): VisualMeshBuffer {
  return {
    key: "mesh",
    positions: new Float32Array(),
    colors: new Float32Array(),
    indices: new Uint32Array(),
    ...overrides,
  };
}

describe("S1148 static mesh material malformed values", () => {
  it("ignores non-finite opacity and polygon offsets", () => {
    const props = staticMeshMaterialProps(buffer({
      transparent: true,
      opacity: Number.NaN,
      depthWrite: false,
      polygonOffsetFactor: Number.POSITIVE_INFINITY,
      polygonOffsetUnits: Number.NaN,
    }));

    expect(props.opacity).toBe(1);
    expect(props.polygonOffset).toBe(false);
    expect(props.polygonOffsetFactor).toBe(0);
    expect(props.polygonOffsetUnits).toBe(0);
    expect(props.transparent).toBe(true);
    expect(props.depthWrite).toBe(false);
  });

  it("clamps finite opacity into the three.js material range", () => {
    expect(staticMeshMaterialProps(buffer({ opacity: -1 })).opacity).toBe(0);
    expect(staticMeshMaterialProps(buffer({ opacity: 2 })).opacity).toBe(1);
  });
});

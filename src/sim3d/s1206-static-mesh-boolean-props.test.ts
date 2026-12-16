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

describe("S1206 static mesh material flags", () => {
  it("normalises malformed transparency and depth-write flags", () => {
    const props = staticMeshMaterialProps(buffer({
      transparent: "yes" as never,
      depthWrite: 0 as never,
    }));

    expect(props.transparent).toBe(false);
    expect(props.depthWrite).toBe(true);
  });

  it("keeps ordinary material flags unchanged", () => {
    const props = staticMeshMaterialProps(buffer({ transparent: true, depthWrite: false }));
    expect(props.transparent).toBe(true);
    expect(props.depthWrite).toBe(false);
  });
});

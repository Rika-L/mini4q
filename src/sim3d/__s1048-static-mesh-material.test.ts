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

describe("freebody static mesh material", () => {
  it("半透明断崖网格保持透明度且不写入深度", () => {
    const props = staticMeshMaterialProps(buffer({
      key: "drop-face-0.550000",
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      renderOrder: 20,
    }));
    expect(props.transparent).toBe(true);
    expect(props.opacity).toBeCloseTo(0.55, 6);
    expect(props.depthWrite).toBe(false);
  });

  it("普通面保持不透明，带深度偏移的护墙线保留 polygonOffset", () => {
    const plain = staticMeshMaterialProps(buffer());
    expect(plain.transparent).toBe(false);
    expect(plain.opacity).toBe(1);
    expect(plain.depthWrite).toBe(true);
    expect(plain.polygonOffset).toBe(false);

    const rail = staticMeshMaterialProps(buffer({ polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    expect(rail.polygonOffset).toBe(true);
    expect(rail.polygonOffsetFactor).toBe(-8);
    expect(rail.polygonOffsetUnits).toBe(-8);
  });
});

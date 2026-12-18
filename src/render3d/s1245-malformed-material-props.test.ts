import { describe, expect, it } from "vitest";
import { visualMeshMaterialProps } from "./visual-geometry";

function hostileBuffer(property: string): Record<string, unknown> {
  return new Proxy({
    opacity: 0.5,
    transparent: true,
    depthWrite: false,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return (target as Record<string, unknown>)[key as string];
    },
  });
}

describe("S1245 malformed visual material props", () => {
  it.each(["opacity", "transparent", "depthWrite", "polygonOffsetFactor", "polygonOffsetUnits"])(
    "tolerates a throwing %s getter",
    (property) => {
      let props: ReturnType<typeof visualMeshMaterialProps> | undefined;
      expect(() => { props = visualMeshMaterialProps(hostileBuffer(property) as never); }).not.toThrow();
      expect(props).toBeDefined();
      expect(props!.opacity).toBeGreaterThanOrEqual(0);
      expect(props!.opacity).toBeLessThanOrEqual(1);
      expect(typeof props!.transparent).toBe("boolean");
      expect(typeof props!.depthWrite).toBe("boolean");
      expect(Number.isFinite(props!.polygonOffsetFactor)).toBe(true);
      expect(Number.isFinite(props!.polygonOffsetUnits)).toBe(true);
    },
  );

  it("keeps the ordinary material normalization", () => {
    const props = visualMeshMaterialProps({ opacity: 2, transparent: true, depthWrite: false } as never);
    expect(props.opacity).toBe(1);
    expect(props.transparent).toBe(true);
    expect(props.depthWrite).toBe(false);
  });
});


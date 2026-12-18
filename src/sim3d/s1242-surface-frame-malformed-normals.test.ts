import { describe, expect, it } from "vitest";
import { surfaceFrame } from "./vehicle-dynamics";

function throwingNormal(property: string): { x: number; y: number; z: number } {
  return new Proxy({ x: 0.1, y: 1, z: 0.2 }, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return target[key as keyof typeof target];
    },
  });
}

describe("S1242 surface frame malformed normals", () => {
  it.each(["x", "y", "z"])("tolerates a throwing %s getter", (property) => {
    let frame: ReturnType<typeof surfaceFrame> | undefined;
    expect(() => { frame = surfaceFrame(throwingNormal(property), 0.5); }).not.toThrow();
    for (const value of [frame!.slope, frame!.lateralNormal, frame!.lateralSlope,
      frame!.normal.x, frame!.normal.y, frame!.normal.z, frame!.forward.x, frame!.forward.z]) {
      expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("tolerates non-object normals without throwing", () => {
    for (const bad of [null, undefined, 42, "normal"]) {
      let frame: ReturnType<typeof surfaceFrame> | undefined;
      expect(() => { frame = surfaceFrame(bad as never, 0.5); }).not.toThrow();
      expect(frame!.normal.y).toBe(1);
      expect(frame!.slope).toBe(0);
    }
  });

  it("keeps the original slope for ordinary normals", () => {
    const frame = surfaceFrame({ x: 0, y: 1, z: 0 }, 0);
    expect(frame.slope).toBe(0);
    expect(frame.normal.y).toBe(1);
  });
});

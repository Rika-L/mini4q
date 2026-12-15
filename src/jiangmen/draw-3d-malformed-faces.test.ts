import { describe, expect, it } from "vitest";
import { drawTrack3D } from "./draw-3d";
import type { KLVisualScene } from "./types";

const face = (moduleId: string) => ({
  type: "road",
  moduleId,
  color: "#fff",
  points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }],
});

function makeContext(): CanvasRenderingContext2D {
  return new Proxy({ canvas: { width: 100, height: 100 } }, {
    get: (_target, prop) => prop === "measureText" ? (() => ({ width: 10 })) : (() => {}),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
}

describe("drawTrack3D 容忍畸形面", () => {
  it("交叉区里的空面点容器与非有限坐标不中断绘制", () => {
    const scene = {
      faces: [
        face("upper"),
        { type: "road", moduleId: "lower", color: "#fff", points: null } as never,
        { type: "road", moduleId: "lower", color: "#fff", points: [{ x: Number.NaN, y: 0, z: 0 }] } as never,
      ],
      crossings: [{ lower: "lower", upper: "upper", minX: -1, maxX: 2, minY: -1, maxY: 2 }],
      lines: [],
      ground: [],
      supports: [],
      labels: [],
      difficultyLabels: [],
      roadPrints: [],
      bounds: { minX: -1, maxX: 2, minY: -1, maxY: 2 },
      extents: {},
    } as unknown as KLVisualScene;
    const ctx = makeContext();
    const options = {
      moduleCount: 2,
      selectedModuleId: "",
      showDifficultyLabels: false,
      overlay: false,
      difficultyToggle: false,
      zoomControls: false,
      showConnections: false,
    };
    expect(() => drawTrack3D(ctx, 100, 100, scene, options)).not.toThrow();
  });
});

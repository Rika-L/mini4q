import { describe, expect, it, vi } from "vitest";
import { buildLayout } from "@/core/geom";
import { createTrack } from "@/core/model/factory";

vi.mock("@/jiangmen/adapter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/jiangmen/adapter")>();
  return {
    ...actual,
    buildTrackLayout: () => ({ modules: [], meshes: [], visitedModules: { modules: [], meshes: [] } }),
  };
});

import { drawJiangmenTrack2D } from "./jiangmen-2d";

function stubContext() {
  const ctx = new Proxy({ canvas: { width: 800, height: 600 } }, {
    get(target, prop) {
      if (prop === "measureText") return () => ({ width: 10 });
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => ({ addColorStop() {} });
      if (prop === "getImageData") return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
      return () => {};
    },
    set() { return true; },
  }) as unknown as CanvasRenderingContext2D;
  return ctx;
}

describe("江门 2D 绘制损坏的模块容器", () => {
  it("赛道模块容器损坏时不让 2D 绘制抛错", () => {
    const layout = buildLayout(createTrack());
    (layout as { pieces: unknown }).pieces = null;
    const ctx = stubContext();
    for (const colorMode of ["family", "height"] as const) {
      expect(() => drawJiangmenTrack2D(ctx, layout, { scale: 1, x: 0, y: 0 }, { width: 800, height: 600 }, 1, {
        showGrid: false,
        colorMode,
      })).not.toThrow();
    }
  });
});

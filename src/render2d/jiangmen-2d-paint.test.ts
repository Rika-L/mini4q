import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { buildLayout } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildTrackLayout, TRACK_CATALOG } from "@/jiangmen/adapter";
import { drawTrack2D } from "@/jiangmen/draw-2d";
import { surfaceColors } from "@/jiangmen/surface-colors";
import { heightColor } from "./height-color";
import { withWorldBaseZ } from "./jiangmen-2d";

describe("2D取色实际传入的高度", () => {
  it("被抬高的直道5条车道收到不同高度", () => {
    const raw = JSON.parse(fs.readFileSync("C:/Users/Administrator/ego/slope-colors-20261210/track1111.mini4qu.json", "utf8"));
    const kl = buildTrackLayout(buildLayout(trackSchema.parse(raw)), TRACK_CATALOG);
    const painted = withWorldBaseZ(kl, TRACK_CATALOG);
    const original = surfaceColors.surfaceColor;
    const seen: number[] = [];
    (surfaceColors as unknown as { surfaceColor: (s: unknown, z: number, t: number) => string }).surfaceColor = ((shape: unknown, z: number) => {
      const s = shape as { key?: string };
      if (s.key !== "straight-full") return original(shape as never, z, 0.5);
      seen.push(z);
      return heightColor(z);
    }) as never;
    try {
      const ctx = new Proxy({} as CanvasRenderingContext2D, {
        get(_t, prop) {
          if (prop === "canvas") return { width: 2548, height: 1270 };
          if (prop === "measureText") return () => ({ width: 10 });
          if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => ({ addColorStop() {} });
          return () => {};
        },
        set() { return true; },
      });
      drawTrack2D(ctx, 2548, 1270, painted, TRACK_CATALOG, {});
    } finally {
      surfaceColors.surfaceColor = original;
    }
    // 应看到多个不同高度（横向车道差 + 行进方向）
    const unique = [...new Set(seen.map((z) => z.toFixed(1)))];
    console.log("seen", seen.length, "unique heights", unique.slice(0, 20).join(","));
    expect(unique.length).toBeGreaterThan(5);
  });
});

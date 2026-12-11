import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { getPieceDef } from "@/core/catalog";
import { TRACK_CATALOG, buildTrackLayout } from "./adapter";
import { PLAN_CATALOG } from "./plan-footprint";
import { drawTrack2D, drawTrack2DBase, drawTrack2DDragPreview, drawTrack2DPreview, createFitTransform, layoutBounds } from "./draw-2d";

function createRecordingContext() {
  const calls: unknown[][] = [];
  const target: Record<string, unknown> = {};
  return {
    calls,
    ctx: new Proxy(target, {
      get(_target, prop) {
        if (prop === "canvas") return { width: 800, height: 600 };
        if (prop === "measureText") return (text: string) => ({ width: text.length * 6 });
        if (prop === "createLinearGradient" || prop === "createRadialGradient") {
          return (...args: unknown[]) => {
            calls.push(["createGradient", prop, ...args]);
            return { addColorStop: (...stop: unknown[]) => calls.push(["addColorStop", ...stop]) };
          };
        }
        if (prop === "setLineDash") {
          return (...args: unknown[]) => calls.push([prop, ...args]);
        }
        return (...args: unknown[]) => calls.push([prop, ...args]);
      },
      set(_target, prop, value) {
        calls.push(["set:" + String(prop), value]);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D,
  };
}

function mixedTrack() {
  const track = {
    ...createTrack(),
    pieces: ["start", "straight-full", "corner-90", "rainbow-changer", "bank-30", "cliff-15", "crossover"].map((id, index) =>
      createPiece(id, { uid: `piece-${index}` }),
    ),
  };
  return buildTrackLayout(buildLayout(track), TRACK_CATALOG);
}

describe("jiangmen 2D draw call lock", () => {
  it("drawTrack2D produces stable canvas calls", () => {
    const { ctx, calls } = createRecordingContext();
    const layout = mixedTrack();
    drawTrack2D(ctx, 800, 600, layout, TRACK_CATALOG, {
      showDifficultyLabels: true,
      selectedModuleId: "piece-2",
      replacementTargetIds: ["piece-3"],
      showConnections: true,
      overlay: true,
      emptyState: false,
      zoom: 1.25,
      viewport: { x: 12, y: -8 },
    });
    expect(calls).toMatchSnapshot();
  }, 20000);

  it("drawTrack2DPreview produces stable canvas calls", () => {
    const { ctx, calls } = createRecordingContext();
    const def = getPieceDef("rainbow-changer")!;
    const layout = buildTrackLayout(buildPiecePreviewLayout(def), PLAN_CATALOG);
    drawTrack2DPreview(ctx, 420, 320, layout, PLAN_CATALOG, {});
    expect(calls).toMatchSnapshot();
  }, 20000);

  it("drawTrack2DDragPreview produces stable canvas calls", () => {
    const { ctx, calls } = createRecordingContext();
    const layout = mixedTrack();
    (drawTrack2DDragPreview as (...args: unknown[]) => unknown)(ctx, 800, 600, layout, TRACK_CATALOG, {}, {
      moduleId: "piece-1",
      x: layout.modules[1]!.pose.x + 20,
      y: layout.modules[1]!.pose.y - 10,
    });
    expect(calls).toMatchSnapshot();
  }, 20000);

  it("geometry helpers stay stable", () => {
    const layout = mixedTrack();
    const bounds = layoutBounds(layout);
    const transform = createFitTransform(800, 600, bounds);
    const base = (drawTrack2DBase as (...args: unknown[]) => { scale: number })(
      new Proxy({} as CanvasRenderingContext2D, {
        get(_target, prop) {
          if (prop === "canvas") return { width: 800, height: 600 };
          if (prop === "measureText") return (text: string) => ({ width: text.length * 6 });
          if (prop === "createLinearGradient") return () => ({ addColorStop() {} });
          return () => {};
        },
        set() { return true; },
      }),
      800,
      600,
      layout,
      TRACK_CATALOG,
      {},
      { transform, overlay: false, showDifficultyLabels: false },
    );
    expect({ bounds, transform, baseScale: base.scale }).toMatchSnapshot();
  }, 20000);
});

import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildVisualScene } from "./adapter";
import { drawTrack3D } from "./draw-3d";
import type { KLDrawOptions } from "./types";

function recordingContext() {
  const calls: unknown[][] = [];
  const target: Record<string, unknown> = { canvas: { width: 800, height: 600 } };
  return {
    calls,
    ctx: new Proxy(target, {
      get(_target, prop) {
        if (prop === "measureText") return (text: string) => ({ width: text.length * 6 });
        return (...args: unknown[]) => {
          calls.push([prop, ...args]);
        };
      },
      set(_target, prop, value) {
        calls.push(["set:" + String(prop), value]);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D,
  };
}

const options: KLDrawOptions = {
  moduleCount: 5,
  showDifficultyLabels: false,
  overlay: false,
  difficultyToggle: false,
  zoomControls: false,
  showConnections: false,
};

describe("drawTrack3D 线段缓存", () => {
  it("同一场景重复绘制（含尺寸变化）输出一致", () => {
    const track = {
      ...createTrack(),
      pieces: getCatalog(5)
        .slice(0, 5)
        .map((def, index) => createPiece(def.id, { uid: `piece-${index}` })),
    };
    const scene = buildVisualScene(buildLayout(track));
    expect(scene.lines.length).toBeGreaterThan(0);

    const first = recordingContext();
    drawTrack3D(first.ctx, 800, 600, scene, options);
    const again = recordingContext();
    drawTrack3D(again.ctx, 800, 600, scene, options);
    expect(again.calls).toEqual(first.calls);

    const resized = recordingContext();
    drawTrack3D(resized.ctx, 900, 500, scene, options);
    expect(resized.calls.length).toBe(first.calls.length);
  });

  it("options.previewYaw 覆盖场景取景角，无需克隆场景", () => {
    const track = {
      ...createTrack(),
      pieces: getCatalog(5)
        .slice(0, 5)
        .map((def, index) => createPiece(def.id, { uid: `piece-${index}` })),
    };
    const scene = buildVisualScene(buildLayout(track));
    const yaw = 1.1;
    const viaOption = recordingContext();
    drawTrack3D(viaOption.ctx, 800, 600, scene, { ...options, previewYaw: yaw });
    const viaClone = recordingContext();
    drawTrack3D(viaClone.ctx, 800, 600, { ...scene, previewYaw: yaw }, options);
    expect(viaOption.calls).toEqual(viaClone.calls);
  });

  it("自动选角按场景缓存，重复绘制与不同尺寸输出一致", () => {
    const track = {
      ...createTrack(),
      pieces: getCatalog(5)
        .slice(0, 5)
        .map((def, index) => createPiece(def.id, { uid: `piece-${index}` })),
    };
    const layout = buildLayout(track);
    const reused = buildVisualScene(layout);
    const fresh = buildVisualScene(layout);

    const warmup = recordingContext();
    drawTrack3D(warmup.ctx, 800, 600, reused, options);
    const cached = recordingContext();
    drawTrack3D(cached.ctx, 800, 600, reused, options);
    expect(cached.calls).toEqual(warmup.calls);

    const viaCache = recordingContext();
    drawTrack3D(viaCache.ctx, 900, 500, reused, options);
    const viaFresh = recordingContext();
    drawTrack3D(viaFresh.ctx, 900, 500, fresh, options);
    expect(viaCache.calls).toEqual(viaFresh.calls);
  });

  it("selectedModuleId 叠加半透明高亮，不影响未选中输出", () => {
    const track = {
      ...createTrack(),
      pieces: getCatalog(5)
        .slice(0, 5)
        .map((def, index) => createPiece(def.id, { uid: `piece-${index}` })),
    };
    const scene = buildVisualScene(buildLayout(track));
    const plain = recordingContext();
    drawTrack3D(plain.ctx, 800, 600, scene, options);
    const noMatch = recordingContext();
    drawTrack3D(noMatch.ctx, 800, 600, scene, { ...options, selectedModuleId: "missing" });
    expect(noMatch.calls).toEqual(plain.calls);

    const selectedUid = scene.faces.find((face) => face.moduleId)?.moduleId as string;
    const selected = recordingContext();
    drawTrack3D(selected.ctx, 800, 600, scene, { ...options, selectedModuleId: selectedUid });
    expect(selected.calls.some((call) => call.includes("rgba(56, 189, 248, 0.6)"))).toBe(true);
  });

  it("selectedModuleIds 高亮其它选中模块，重复 uid 不重复绘制", () => {
    const track = {
      ...createTrack(),
      pieces: getCatalog(5)
        .slice(0, 5)
        .map((def, index) => createPiece(def.id, { uid: `piece-${index}` })),
    };
    const scene = buildVisualScene(buildLayout(track));
    const ids = Array.from(new Set(scene.faces.map((face) => face.moduleId).filter(Boolean))).slice(0, 2) as string[];
    expect(ids.length).toBe(2);

    const multi = recordingContext();
    drawTrack3D(multi.ctx, 800, 600, scene, { ...options, selectedModuleIds: ids });
    const highlightCalls = multi.calls.filter((call) => call.includes("rgba(56, 189, 248, 0.6)"));
    expect(highlightCalls.length).toBeGreaterThan(0);

    const duplicated = recordingContext();
    drawTrack3D(duplicated.ctx, 800, 600, scene, {
      ...options,
      selectedModuleId: ids[0],
      selectedModuleIds: ids,
    });
    expect(duplicated.calls).toEqual(multi.calls);
  });

  it("不同 previewYaw 使用各自的排序缓存，输出不串用", () => {
    const track = {
      ...createTrack(),
      pieces: getCatalog(5)
        .slice(0, 5)
        .map((def, index) => createPiece(def.id, { uid: `piece-${index}` })),
    };
    const scene = buildVisualScene(buildLayout(track));
    const yawA = 0.6;
    const yawB = 1.3;

    const firstA = recordingContext();
    drawTrack3D(firstA.ctx, 800, 600, scene, { ...options, previewYaw: yawA });
    const firstB = recordingContext();
    drawTrack3D(firstB.ctx, 800, 600, scene, { ...options, previewYaw: yawB });
    expect(firstB.calls).not.toEqual(firstA.calls);

    const againA = recordingContext();
    drawTrack3D(againA.ctx, 800, 600, scene, { ...options, previewYaw: yawA });
    expect(againA.calls).toEqual(firstA.calls);
  });

  it("连续切换大量视角不会污染缓存输出", () => {
    const track = {
      ...createTrack(),
      pieces: getCatalog(5)
        .slice(0, 5)
        .map((def, index) => createPiece(def.id, { uid: `piece-${index}` })),
    };
    const scene = buildVisualScene(buildLayout(track));
    const referenceYaw = 0.9;
    const reference = recordingContext();
    drawTrack3D(reference.ctx, 800, 600, scene, { ...options, previewYaw: referenceYaw });

    for (let index = 0; index < 40; index++) {
      const ctx = recordingContext();
      drawTrack3D(ctx.ctx, 800, 600, scene, { ...options, previewYaw: 0.3 + index * 0.05 });
    }

    const after = recordingContext();
    drawTrack3D(after.ctx, 800, 600, scene, { ...options, previewYaw: referenceYaw });
    expect(after.calls).toEqual(reference.calls);
  });
});

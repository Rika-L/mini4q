import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildTrackVisualScene, withKunlunHeightColor, type KLVisualScene } from "@/kunlun";
import { buildKunlunLayout, buildKunlunVisual } from "@/kunlun/adapter";
import { mirrorVisualY } from "@/kunlun/mirror-visual";
import { nativeRenderer } from "@/renderers/native";
import { heightColor } from "@/render2d/height-color";
import { surfaceColor } from "./colors";
import { buildTrackVisualSceneTS } from "./scene";

const round = (value: number) => Math.round(value * 1e6) / 1e6;

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => [key, stable((value as Record<string, unknown>)[key])]),
    );
  }
  return typeof value === "number" ? round(value) : value;
}

function firstDiff(a: unknown, b: unknown, path = ""): string {
  if (typeof a !== typeof b) return `${path}: type ${typeof a} != ${typeof b}`;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return `${path}: length ${a.length} != ${b.length}`;
    for (let i = 0; i < a.length; i++) {
      const diff = firstDiff(a[i], b[i], `${path}[${i}]`);
      if (diff) return diff;
    }
    return "";
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const key of keys) {
      const diff = firstDiff(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
        path ? `${path}.${key}` : key,
      );
      if (diff) return diff;
    }
    return "";
  }
  if (a !== b) return `${path}: ${String(a)} != ${String(b)}`;
  return "";
}

const complexTrack = {
  ...createTrack(),
  pieces: [
    createPiece("start"),
    createPiece("straight-full"),
    createPiece("corner-90", { turn: 0 }),
    createPiece("bank-30"),
    createPiece("rainbow-changer"),
    createPiece("mountain-waterfall"),
  ],
};

describe("昆仑场景构建 TS 移植", () => {
  it("45 个零件的场景与原版一致", () => {
    for (const def of getCatalog(5)) {
      const layout = buildKunlunLayout(buildPiecePreviewLayout(def));
      const original = buildTrackVisualScene(layout);
      const ported = buildTrackVisualSceneTS(layout);
      expect(firstDiff(stable(original), stable(ported)), def.id).toBe("");
    }
  });

  it("复杂赛道的场景与原版一致", () => {
    const layout = buildKunlunLayout(buildLayout(complexTrack));
    const original = buildTrackVisualScene(layout);
    const ported = buildTrackVisualSceneTS(layout);
    expect(firstDiff(stable(original), stable(ported))).toBe("");
  });

  it("TS 移植版渲染器场景与昆仑适配器一致", () => {
    const track = buildLayout(complexTrack);
    for (const colorMode of ["family", "height"] as const) {
      // prepare 会在绘制前镜像 y 以对齐 2D；这里比较的是镜像前的场景构建结果。
      const original = buildKunlunVisual(track, colorMode);
      const ported = mirrorVisualY(nativeRenderer.canvas.prepare(track, colorMode) as KLVisualScene);
      expect(firstDiff(stable(original), stable(ported)), colorMode).toBe("");
    }
  });

  it("高度色注入与原版一致", () => {
    const layout = buildKunlunLayout(buildLayout(complexTrack));
    const original = withKunlunHeightColor(heightColor, () => buildTrackVisualScene(layout));
    const ported = buildTrackVisualSceneTS(layout, undefined, {
      projectHeightColor: (z, shape, localZ, t) => {
        if (shape.key === "start" || shape.kind === "cliff") return surfaceColor(shape, localZ, t);
        return heightColor(z);
      },
    });
    const indices = original.faces
      .map((face, index) => ({ face, index }))
      .filter(({ face }) => face.type === "road" && face.color !== "#F7F6F2")
      .map(({ index }) => index);
    expect(indices.length).toBeGreaterThan(0);
    expect(
      firstDiff(
        stable(indices.map((index) => original.faces[index]!.color)),
        stable(indices.map((index) => ported.faces[index]!.color)),
      ),
    ).toBe("");
  });
});

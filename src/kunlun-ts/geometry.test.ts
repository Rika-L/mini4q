import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { solveTrackLayout } from "@/kunlun";
import { buildKunlunModules, KUNLUN_CATALOG } from "@/kunlun/adapter";
import { solveTrackLayoutTS } from "./geometry";

const round = (value: number) => Math.round(value * 1000) / 1000;

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value as Record<string, unknown>).sort().map((key) => [key, stable((value as Record<string, unknown>)[key])]));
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
      const diff = firstDiff((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path ? `${path}.${key}` : key);
      if (diff) return diff;
    }
    return "";
  }
  if (a !== b) return `${path}: ${String(a)} != ${String(b)}`;
  return "";
}

const compare = (layout: Parameters<typeof buildKunlunModules>[0], label: string) => {
  const modules = buildKunlunModules(layout);
  const request = { laneCount: 5, layoutMode: "spatial", modules, customDefinitions: KUNLUN_CATALOG };
  const original = solveTrackLayout(modules, KUNLUN_CATALOG);
  const ported = solveTrackLayoutTS(request);
  expect(firstDiff(stable(original), stable(ported)), label).toBe("");
};

describe("昆仑几何求解 TS 移植", () => {
  it("45 个零件的单模型布局与原版一致", () => {
    for (const def of getCatalog(5)) {
      compare(buildPiecePreviewLayout(def), def.id);
    }
  });

  it("顺序拼接与自由摆放的赛道布局与原版一致", () => {
    const base = createTrack();
    const track = {
      ...base,
      pieces: [
        createPiece("start"),
        createPiece("straight-full"),
        createPiece("corner-90", { turn: 0 }),
        createPiece("bank-30"),
        createPiece("rainbow-changer"),
        createPiece("mountain-waterfall"),
      ],
    };
    compare(buildLayout(track), "complex track");
  });
});

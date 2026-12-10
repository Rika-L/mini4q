import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "../core/model/factory";
import type { Track } from "../core/model/types";
import { buildLayout } from "../core/geom/layout";
import { findJoinedSeams } from "./jiangmen-2d";
import fixture from "../core/geom/fixtures/track-1111.json";

function track(...specs: Array<{ id: string } & Partial<ReturnType<typeof createPiece>>>): Track {
  const base = createTrack();
  return { ...base, pieces: specs.map(({ id, ...rest }) => createPiece(id, rest)) };
}

describe("已连接端口的视觉缝识别", () => {
  it("起点出口与首段入口相差 3cm 时识别为接缝", () => {
    const layout = buildLayout(fixture as unknown as Track);
    const seams = findJoinedSeams(layout);
    // 起点(末尾)出口 (-502,-234.78) 与首段入口 (-499,-234.56)，gap≈3.008cm
    const seam = seams.find((item) => item.gap > 2.9 && item.gap < 3.1);
    expect(seam).toBeDefined();
    expect(seam!.x).toBeCloseTo(-500.5, 0);
    expect(seam!.heading).toBeCloseTo(0, 5);
  });

  it("精确重合的端口也识别为接缝（gap=0）", () => {
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full" }));
    expect(findJoinedSeams(layout).some((seam) => seam.gap < 0.001)).toBe(true);
  });

  it("真正断开（超过 6cm）的端口不识别为接缝", () => {
    // 起点出口 x=60，把直道放到 x=80，间隙 20cm
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full", free: { x: 80, y: 0, heading: 0 } }));
    expect(findJoinedSeams(layout)).toHaveLength(0);
  });

  it("镜像拼接（同类端反向相接）也算接缝", () => {
    const layout = buildLayout(
      track(
        { id: "start" },
        { id: "bank-20", free: { x: 60, y: 0, heading: 0 } },
        { id: "bank-20", free: { x: 120, y: 0, heading: 180 }, flip: true },
      ),
    );
    expect(findJoinedSeams(layout).length).toBeGreaterThan(0);
  });
});

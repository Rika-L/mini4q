import { describe, expect, it } from "vitest";
import { TRACK_CATALOG } from "./adapter";
import { PLAN_CATALOG } from "./plan-footprint";

const BANK_IDS = [
  "bank-curve-20",
  "bank-curve-30",
  "bank-curve-45",
  "bank-curve-60",
  "bank-straight-20",
  "bank-straight-30",
  "bank-straight-45",
  "bank-straight-60",
];

describe("PLAN_CATALOG", () => {
  it("rebuilds bank footprints with the standard envelope", () => {
    const curve = PLAN_CATALOG["bank-curve-45"]!.databaseShape!.lanes;
    expect(curve[0]!.left[0]!.x).toBeCloseTo(0, 6);
    expect(curve[0]!.left[0]!.y).toBeCloseTo(-35.4, 6);

    const straight = PLAN_CATALOG["bank-straight-60"]!.databaseShape!.lanes;
    expect(straight[0]!.left.at(-1)!.x).toBeCloseTo(72, 6);
    expect(straight[4]!.right.at(-1)!.y).toBeCloseTo(35.4, 6);
  });

  it("bank curve road ends exactly at the declared port", () => {
    for (const id of ["bank-curve-20", "bank-curve-30", "bank-curve-45", "bank-curve-60"]) {
      const def = PLAN_CATALOG[id]!;
      const lanes = def.databaseShape!.lanes;
      const middleRight = lanes[2]!.right.at(-1)!;
      const middleLeft = lanes[2]!.left.at(-1)!;
      const drawnEnd = { x: (middleRight.x + middleLeft.x) / 2, y: (middleRight.y + middleLeft.y) / 2 };
      expect(drawnEnd.x, id).toBeCloseTo(def.outlet.x, 4);
      expect(drawnEnd.y, id).toBeCloseTo(def.outlet.y, 4);
      // 路宽保持标准 590mm，不随端口位移压缩
      expect(lanes[0]!.left[0]!.y!, id).toBeCloseTo(-35.4, 4);
    }
  });

  it("uses one tilted plane for bank height instead of cross-lane height", () => {
    for (const id of BANK_IDS) {
      const angle = Number(id.slice(-2));
      const bankSin = Math.sin((angle * Math.PI) / 180);
      const original = TRACK_CATALOG[id]!.databaseShape!.lanes;
      const planned = PLAN_CATALOG[id]!.databaseShape!.lanes;

      for (let lane = 0; lane < 5; lane++) {
        for (const side of ["left", "right"] as const) {
          planned[lane]![side].forEach((point) => {
            expect(point.z).toBeCloseTo(point.x * bankSin, 6);
          });
        }
      }

      // 直道上同一沿程位置（同一 x）的五条车道必须同高；数据库原始 z 则按车道变化。
      if (id.startsWith("bank-straight")) {
        const index = 48;
        const plannedHeights = planned.map((lane) => lane.left[index]!.z ?? 0);
        expect(Math.max(...plannedHeights) - Math.min(...plannedHeights)).toBeLessThan(1e-9);

        const originalHeights = original.map((lane) => lane.left[index]!.z ?? 0);
        expect(Math.max(...originalHeights) - Math.min(...originalHeights)).toBeGreaterThan(1);
      }

      // 数据库的语义色与基准高度仍由原定义承载，只有足迹和高度场被替换。
      expect(PLAN_CATALOG[id]!.databaseShape!.originZ).toBe(TRACK_CATALOG[id]!.databaseShape!.originZ);
      expect(PLAN_CATALOG[id]!.databaseShape!.heightColor).toBe(false);
    }
  });

  it("keeps non-bank catalog definitions untouched", () => {
    for (const id of ["curve-90", "straight-full", "slope-45"]) {
      expect(PLAN_CATALOG[id]).toBe(TRACK_CATALOG[id]);
    }
  });
});

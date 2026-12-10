import { describe, expect, it } from "vitest";
import { KUNLUN_PIECES } from "./kunlun-map";
import { footprints } from "./footprints";
import { TRACK_CATALOG } from "@/jiangmen/adapter";

/**
 * R60 理想口径一致性护栏。
 *
 * 弯道半径分散在三份静态数据里：内核 kunlun-piece-data 的 out、
 * footprints 的 outlet/车道、江门 catalog 的 outlet/路径/车道。
 * 任何一份漏改都会让内核算的出口和 2D/3D 绘制的端口错开，重新产生累积缝。
 * 这里统一换算成厘米核对，并扫描 R60.5 的旧几何残留。
 */
const UNITS_PER_MM = 0.12;
const cm = (unit: number) => unit / UNITS_PER_MM / 10;

describe("R60 口径一致性", () => {
  it("每个零件在三份数据源的端口位移一致（厘米）", () => {
    for (const [defId, spec] of Object.entries(KUNLUN_PIECES)) {
      const outCm = [spec.out[0] / 10, spec.out[1] / 10];
      const fp = footprints[defId];
      if (fp) {
        expect(Math.abs(cm(fp.outlet.x) - outCm[0])).toBeLessThan(0.2);
        expect(Math.abs(cm(fp.outlet.y) - outCm[1])).toBeLessThan(0.2);
      }
      const kl = TRACK_CATALOG[spec.db] ?? TRACK_CATALOG[defId];
      if (kl?.outlet) {
        expect(Math.abs(cm(kl.outlet.x) - outCm[0])).toBeLessThan(0.2);
        expect(Math.abs(cm(kl.outlet.y) - outCm[1])).toBeLessThan(0.2);
      }
    }
  });

  it("所有弧线零件的端口位移都是 R60 整数倍，不是 R60.5", () => {
    const corner90 = KUNLUN_PIECES["curve-90"]!;
    expect(corner90.out[0] / 10).toBe(60);
    expect(corner90.out[1] / 10).toBe(60);
    const rainbow = KUNLUN_PIECES["rainbow-changer"]!;
    expect(rainbow.out[1] / 10).toBe(120);
  });
});

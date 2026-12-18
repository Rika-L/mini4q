import { describe, expect, it } from "vitest";
import { withinPolylineDistance } from "./polygon";

const line = [{ x: 0, y: 0 }, { x: 1, y: 0 }];

describe("S1268 折线距离范围平方溢出", () => {
  it("极大范围下不再把远超范围的点误判为命中", () => {
    const bigRange = 1e200; // 平方溢出 Infinity
    // 距线段约 1.4e201，远超 1e200，应判 false
    expect(withinPolylineDistance({ x: 1e201, y: 1e201 }, line, bigRange)).toBe(false);
    // 真正落在范围内的点仍命中
    expect(withinPolylineDistance({ x: 0.5, y: 1e199 }, line, bigRange)).toBe(true);
  });

  it("普通范围行为保持不变", () => {
    expect(withinPolylineDistance({ x: 0.5, y: 0 }, line, 1)).toBe(true);
    expect(withinPolylineDistance({ x: 0.5, y: 2 }, line, 1)).toBe(false);
    expect(withinPolylineDistance({ x: 100, y: 0 }, line, 1)).toBe(false);
  });

  it("MAX_VALUE 范围内的极大有限点仍按原口径命中", () => {
    expect(withinPolylineDistance({ x: 1e100, y: 1e100 }, line, Number.MAX_VALUE)).toBe(true);
  });
});

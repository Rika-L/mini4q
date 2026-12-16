import { describe, expect, it } from "vitest";
import { DEG_TO_RAD, degToRad, distance, normalizeAngle, radToDeg, rotate } from "./math";

const near = (a: number, b: number, eps = 1e-12) => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps);

describe("角度换算", () => {
  it("度与弧度互逆", () => {
    near(degToRad(180), Math.PI);
    near(radToDeg(Math.PI), 180);
    near(DEG_TO_RAD * 180, Math.PI);
    for (const deg of [-270, -45, 0, 37, 90, 360]) near(radToDeg(degToRad(deg)), deg);
  });

  it("非有限角度换算回退为 0", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(degToRad(bad)).toBe(0);
      expect(radToDeg(bad)).toBe(0);
    }
  });
});

describe("角度归一化到 (-180, 180]", () => {
  it("区间内保持不变", () => {
    for (const deg of [-179.9, -90, 0, 45, 180]) expect(normalizeAngle(deg)).toBe(deg);
  });

  it("-180 归一到 180，保持区间左开右闭", () => {
    expect(normalizeAngle(-180)).toBe(180);
    expect(normalizeAngle(-540)).toBe(180);
  });

  it("超过一圈的角度折叠到区间内", () => {
    expect(normalizeAngle(181)).toBe(-179);
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(540)).toBe(180);
    expect(normalizeAngle(-181)).toBe(179);
    expect(normalizeAngle(-360)).toBe(0);
  });

  it("大幅角度不会因浮点累积而漂移", () => {
    near(normalizeAngle(360 * 1000 + 30), 30);
    near(normalizeAngle(-(360 * 1000) - 30), -30);
  });

  it("非有限角度回退为 0 而不污染布局", () => {
    for (const deg of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(normalizeAngle(deg)).toBe(0);
    }
  });

  it("整圈折叠返回正零而非负零，避免序列化与比较漂移", () => {
    for (const deg of [-360, -720, 360 * 1000]) {
      expect(Object.is(normalizeAngle(deg), 0)).toBe(true);
    }
  });
});

describe("向量旋转", () => {
  it("零角度保持原坐标", () => {
    expect(rotate(3, 4, 0)).toEqual([3, 4]);
  });

  it("90° 逆时针把 +x 转到 +y", () => {
    const [x, y] = rotate(10, 0, 90);
    near(x, 0);
    near(y, 10);
  });

  it("旋转不改变长度", () => {
    const [x, y] = rotate(3, 4, 37);
    near(Math.hypot(x, y), 5);
  });

  it("相反角度互逆", () => {
    const [x1, y1] = rotate(2, -5, 63);
    const [x2, y2] = rotate(x1, y1, -63);
    near(x2, 2);
    near(y2, -5);
  });

  it("非有限输入回退为有限结果，不产生 NaN 坐标", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const [x, y, heading] of [
        [bad, 1, 0],
        [1, bad, 0],
        [1, 2, bad],
      ]) {
        const [rx, ry] = rotate(x, y, heading);
        expect(Number.isFinite(rx)).toBe(true);
        expect(Number.isFinite(ry)).toBe(true);
      }
    }
  });

  it("极大有限坐标旋转溢出时仍保持有限坐标", () => {
    const max = Number.MAX_VALUE;
    for (const [x, y, heading] of [
      [max, -max, 45],
      [-max, max, -45],
      [max, max, 135],
    ]) {
      const [rx, ry] = rotate(x, y, heading);
      expect(Number.isFinite(rx)).toBe(true);
      expect(Number.isFinite(ry)).toBe(true);
    }
  });
});

describe("距离", () => {
  it("支持任意方向且对称", () => {
    expect(distance(0, 0, 3, 4)).toBe(5);
    expect(distance(3, 4, 0, 0)).toBe(5);
    expect(distance(2, 7, 2, 7)).toBe(0);
  });

  it("非有限坐标的距离视为无穷远，避免把非法几何误判为接上", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(distance(bad, 0, 1, 1)).toBe(Number.POSITIVE_INFINITY);
      expect(distance(1, 2, 3, bad)).toBe(Number.POSITIVE_INFINITY);
    }
  });
});

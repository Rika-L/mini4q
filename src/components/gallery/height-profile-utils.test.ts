import { describe, expect, it } from "vitest";
import type { PieceDef } from "@/core/model/types";
import { formatProfileHeightMm, heightProfileGeometry, PROFILE_BASELINE_Y, PROFILE_HEIGHT, PROFILE_STEPS } from "./height-profile-utils";

const def = (height: PieceDef["height"]): PieceDef => ({
  id: "test",
  name: "测试",
  category: "straight",
  size: { w: 10, h: 10 },
  length: 10,
  lapLength: 0.1,
  source: "spec",
  path: { kind: "line", length: 10 },
  height,
  tone: "base",
});

describe("heightProfileGeometry", () => {
  it("平地的地面线在基准线上", () => {
    const result = heightProfileGeometry(def({ kind: "flat" }));
    expect(result.groundY).toBeCloseTo(PROFILE_BASELINE_Y);
    expect(result.entryHeight).toBe(0);
    expect(result.exitHeight).toBe(0);
  });

  it("上坡的地面线在曲线底端", () => {
    const result = heightProfileGeometry(def({ kind: "slope", rise: 100 }));
    expect(result.groundY).toBeCloseTo(PROFILE_BASELINE_Y);
    expect(result.exitHeight).toBe(100);
  });

  it("波浪低于地面时地面线不在最低点", () => {
    const result = heightProfileGeometry(def({ kind: "wave", amplitude: 50, cycles: 1 }));
    expect(result.groundY).toBeLessThan(PROFILE_BASELINE_Y);
    expect(result.groundY).toBeGreaterThan(0);
  });

  it("点串数量与采样步数一致", () => {
    const result = heightProfileGeometry(def({ kind: "flat" }));
    expect(result.points.split(" ")).toHaveLength(PROFILE_STEPS + 1);
    expect(result.groundY).toBeLessThanOrEqual(PROFILE_HEIGHT);
  });

  it("自定义起伏里的非有限采样回退到地面，不产出 NaN 坐标", () => {
    const result = heightProfileGeometry(def({ kind: "profile", samples: [0, Number.NaN, 50] }));
    expect(result.points).not.toContain("NaN");
    expect(Number.isFinite(result.groundY)).toBe(true);
  });

  it("极端高度差即使传播到坐标计算，也回退到基准线而不是污染整条折线", () => {
    const result = heightProfileGeometry(def({ kind: "slope", rise: Number.MAX_VALUE }));
    for (const coordinate of result.points.split(" ")) {
      const y = Number(coordinate.split(",")[1]);
      expect(Number.isFinite(y)).toBe(true);
    }
    expect(result.groundY).toBe(PROFILE_BASELINE_Y);
  });
});

describe("formatProfileHeightMm", () => {
  it("极大有限高度钳到定点格式可靠范围，不输出科学计数法", () => {
    const text = String(Math.round(formatProfileHeightMm(Number.MAX_VALUE)));
    expect(text).not.toContain("e");
    expect(Number.isFinite(Number(text))).toBe(true);
  });

  it("普通高度取整，非有限高度按地面处理", () => {
    expect(formatProfileHeightMm(123.4)).toBe(123);
    expect(formatProfileHeightMm(-42)).toBe(-42);
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatProfileHeightMm(value)).toBe(0);
    }
  });

  it("普通高度取整到整数毫米，与剖面图的文案一致", () => {
    expect(formatProfileHeightMm(12.6)).toBe(13);
    expect(formatProfileHeightMm(-12.6)).toBe(-13);
  });
});

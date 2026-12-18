import { describe, expect, it } from "vitest";
import { originPose, samplePiece } from "./sample";
import { getPieceDef } from "../catalog";

const def = getPieceDef("straight-full")!;
const huge = Number.MAX_VALUE;

describe("S1225 极大有限入口坐标采样", () => {
  it("中心线坐标溢出时钳到有限极值而非 Infinity", () => {
    const samples = samplePiece(def, { ...originPose(), x: huge }, false, 59);
    for (const sample of samples.centerline) {
      expect(Number.isFinite(sample.x)).toBe(true);
      expect(Number.isFinite(sample.y)).toBe(true);
    }
    expect(samples.centerline[0]!.x).toBe(huge);
  });

  it("左右边缘与轮廓坐标溢出时同样钳到有限极值", () => {
    const samples = samplePiece(def, { ...originPose(), y: huge }, false, 59);
    for (const sample of [...samples.left, ...samples.right]) {
      expect(Number.isFinite(sample.x)).toBe(true);
      expect(Number.isFinite(sample.y)).toBe(true);
    }
    for (const point of samples.outline) {
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
    }
  });

  it("极值相加异号溢出按坐标方向钳到正确的有限极值", () => {
    const samples = samplePiece(def, { ...originPose(), x: -huge }, false, 59);
    expect(samples.centerline[0]!.x).toBe(-huge);
    for (const sample of samples.centerline) expect(Number.isFinite(sample.x)).toBe(true);
  });

  it("普通坐标采样保持原有精度", () => {
    const samples = samplePiece(def, { ...originPose(), x: 123.5, y: -42 }, false, 59);
    expect(samples.centerline[0]!.x).toBeCloseTo(123.5);
    expect(samples.centerline[0]!.y).toBeCloseTo(-42);
    for (const sample of samples.centerline) {
      expect(Number.isFinite(sample.x)).toBe(true);
      expect(Number.isFinite(sample.y)).toBe(true);
    }
  });
});

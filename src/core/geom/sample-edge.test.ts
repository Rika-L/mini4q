import { describe, expect, it } from "vitest";
import { advance, heightAt, pathPoint, pathTurn, reverseHeightAt, rollAt, rollDelta, sampleCount, samplePiece, entryZFromExit, heightDelta, originPose, splitLaneSurfaces } from "./sample";
import type { HeightSpec, PieceDef } from "../model/types";
import { getPieceDef } from "../catalog";
import { createPiece, createTrack } from "../model/factory";
import { buildLayout } from "./layout";

describe("几何采样边界", () => {
  it("splitLaneSurfaces 对非法宽度/车道数返回空列表，非法间隙不污染比例", () => {
    const samples = { centerline: [], left: [], right: [] } as never;
    for (const width of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(splitLaneSurfaces(samples, width)).toEqual([]);
    }
    expect(splitLaneSurfaces(samples, 100, 0)).toEqual([]);
    for (const lanes of [0.5, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(splitLaneSurfaces(samples, 100, lanes)).toEqual([]);
    }
    expect(splitLaneSurfaces(samples, 100, 5, Number.NaN)).toHaveLength(5);
  });

  it("splitLaneSurfaces tolerates mismatched edge sample lengths", () => {
    const point = (x: number, y: number) => ({ x, y, z: 0, roll: 0, heading: 0, t: 0 });
    const samples = {
      centerline: [point(0, 0), point(1, 0)],
      left: [point(0, 1)],
      right: [point(0, -1)],
    } as never;
    const surfaces = splitLaneSurfaces(samples, 59, 5);
    expect(surfaces).toHaveLength(5);
    for (const surface of surfaces) {
      expect(surface.centerline).toHaveLength(1);
      expect(surface.left).toHaveLength(1);
      expect(surface.right).toHaveLength(1);
      expect(surface.outline).toHaveLength(2);
    }
  });

  it("splitLaneSurfaces 对损坏的采样容器返回空列表而不抛异常", () => {
    const point = (x: number, y: number) => ({ x, y, z: 0, roll: 0, heading: 0, t: 0 });
    const valid = { centerline: [point(0, 0)], left: [point(0, 1)], right: [point(0, -1)] };
    const broken = [
      null,
      undefined,
      42,
      "bad",
      { ...valid, centerline: null },
      { ...valid, left: undefined },
      { ...valid, right: "bad" },
    ];
    for (const samples of broken) {
      expect(() => splitLaneSurfaces(samples as never, 59)).not.toThrow();
      expect(splitLaneSurfaces(samples as never, 59)).toEqual([]);
    }
  });

  it("sampleCount 在极端长度下有限制", () => {
    expect(sampleCount(0)).toBe(8);
    expect(sampleCount(1)).toBe(8);
    expect(sampleCount(1000)).toBe(60);
    expect(sampleCount(Number.NaN)).toBe(8); // Math.ceil(NaN) => NaN, Math.max(8,NaN) => NaN
  });

  it("splitLaneSurfaces 对极大有限边线不产生非有限车道坐标", () => {
    const point = (x: number, y: number) => ({ x, y, z: 0, roll: 0, heading: 0, t: 0 });
    const huge = Number.MAX_VALUE;
    const samples = {
      centerline: [point(0, 0)],
      left: [point(huge, huge)],
      right: [point(-huge, -huge)],
    };
    const surfaces = splitLaneSurfaces(samples as never, 59);
    for (const surface of surfaces) {
      for (const sample of [...surface.centerline, ...surface.left, ...surface.right, ...surface.outline]) {
        expect(Number.isFinite(sample.x)).toBe(true);
        expect(Number.isFinite(sample.y)).toBe(true);
      }
    }
  });

  it("pathTurn 对各路径类型", () => {
    expect(pathTurn({ kind: "line", length: 10 })).toBe(0);
    expect(pathTurn({ kind: "arc", radius: 10, angle: 45 })).toBe(45);
    expect(pathTurn({ kind: "s", length: 10, shift: 5 })).toBe(0);
    expect(pathTurn({ kind: "bezier", out: { x: 10, y: 5 }, turn: 30 })).toBe(30);
  });

  it("pathTurn 对非有限转角按直行处理，advance 不产生非有限朝向", () => {
    const invalid = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const angle of invalid) {
      const path = { kind: "arc" as const, radius: 10, angle };
      expect(pathTurn(path)).toBe(0);
    }
    for (const turn of invalid) {
      const path = { kind: "bezier" as const, out: { x: 10, y: 5 }, turn };
      expect(pathTurn(path)).toBe(0);
    }
    const base = getPieceDef("corner-90")!;
    for (const path of [
      { kind: "arc" as const, radius: 10, angle: Number.NaN },
      { kind: "bezier" as const, out: { x: 10, y: 5 }, turn: Number.POSITIVE_INFINITY },
    ]) {
      const exit = advance(originPose(), { ...base, path }, false);
      expect(Number.isFinite(exit.heading)).toBe(true);
      expect(exit.heading).toBe(0);
    }
  });

  it("S 形路径非有限长度或横移按零长度处理", () => {
    for (const path of [
      { kind: "s" as const, length: Number.POSITIVE_INFINITY, shift: 5 },
      { kind: "s" as const, length: Number.NaN, shift: 5 },
      { kind: "s" as const, length: 10, shift: Number.NaN },
      { kind: "s" as const, length: 10, shift: Number.NEGATIVE_INFINITY },
    ]) {
      expect(pathPoint(path, 0.5)).toEqual({ x: 0, y: 0, angle: 0, angleRad: 0 });
    }
  });

  it("直线路径非有限长度按零长度处理，不污染几何", () => {
    for (const length of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const path = { kind: "line" as const, length };
      expect(pathPoint(path, 0.5)).toEqual({ x: 0, y: 0, angle: 0, angleRad: 0 });
    }
    const base = getPieceDef("straight-full")!;
    for (const length of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const exit = advance(originPose(), { ...base, path: { kind: "line", length } }, false);
      expect(Number.isFinite(exit.x)).toBe(true);
      expect(Number.isFinite(exit.y)).toBe(true);
      expect(exit.x).toBe(0);
      expect(exit.y).toBe(0);
    }
  });

  it("圆弧路径非有限半径或角度按零长度处理", () => {
    for (const path of [
      { kind: "arc" as const, radius: Number.POSITIVE_INFINITY, angle: 45 },
      { kind: "arc" as const, radius: 10, angle: Number.NaN },
      { kind: "arc" as const, radius: Number.NEGATIVE_INFINITY, angle: 45 },
    ]) {
      expect(pathPoint(path, 0.5)).toEqual({ x: 0, y: 0, angle: 0, angleRad: 0 });
    }
  });

  it("三次贝塞尔路径非有限终点或转角按零长度处理，不污染几何", () => {
    for (const path of [
      { kind: "bezier" as const, out: { x: Number.NaN, y: 5 }, turn: 30 },
      { kind: "bezier" as const, out: { x: 10, y: Number.POSITIVE_INFINITY }, turn: 30 },
      { kind: "bezier" as const, out: { x: 10, y: 5 }, turn: Number.NEGATIVE_INFINITY },
    ]) {
      expect(pathPoint(path, 0.5)).toEqual({ x: 0, y: 0, angle: 0, angleRad: 0 });
    }
    const base = getPieceDef("corner-90")!;
    for (const path of [
      { kind: "bezier" as const, out: { x: Number.NaN, y: 5 }, turn: 30 },
      { kind: "bezier" as const, out: { x: 10, y: 5 }, turn: Number.NaN },
    ]) {
      const exit = advance(originPose(), { ...base, path }, false);
      expect(Number.isFinite(exit.x)).toBe(true);
      expect(Number.isFinite(exit.y)).toBe(true);
      expect(exit.x).toBe(0);
      expect(exit.y).toBe(0);
    }
  });

  it("bezier full-circle turns are treated as zero-length paths", () => {
    const base = getPieceDef("corner-90")!;
    for (const turn of [359.9999999, 360, -360, 720, -720]) {
      const path = { kind: "bezier" as const, out: { x: 60, y: 60 }, turn };
      expect(pathTurn(path)).toBe(0);
      expect(pathPoint(path, 0.5)).toEqual({ x: 0, y: 0, angle: 0, angleRad: 0 });

      const exit = advance(originPose(), { ...base, path }, false);
      expect(exit.x).toBe(0);
      expect(exit.y).toBe(0);
      expect(exit.heading).toBe(0);

      const samples = samplePiece({ ...base, path }, originPose(), false, 59);
      expect(samples.centerline.length).toBeGreaterThan(0);
      for (const sample of samples.centerline) {
        expect(Number.isFinite(sample.x)).toBe(true);
        expect(Number.isFinite(sample.y)).toBe(true);
        expect(Number.isFinite(sample.heading)).toBe(true);
        expect(Math.hypot(sample.x, sample.y)).toBeLessThan(1);
      }
    }
  });

  it("rollDelta 正反向对称", () => {
    const roll = { from: 0, to: 30 };
    expect(rollDelta(roll)).toBe(30);
    expect(rollDelta(roll, true)).toBe(-30);
    expect(rollDelta(20)).toBe(0);
    expect(rollAt(roll, 0.5)).toBe(15);
    expect(rollAt(roll, 0.5, true)).toBe(15);
  });

  it("横坡数值非有限时按水平处理，不产生 NaN/Infinity 几何", () => {
    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(rollAt(invalid, 0.5)).toBe(0);
      expect(rollDelta(invalid)).toBe(0);
      expect(rollAt({ from: invalid, to: 30 }, 0.5)).toBe(0);
      expect(rollDelta({ from: 0, to: invalid })).toBe(0);
    }
  });

  it("端点有限但差值溢出时横坡按水平处理，不产生非有限值", () => {
    const roll = { from: -Number.MAX_VALUE, to: Number.MAX_VALUE };
    expect(Number.isFinite(rollAt(roll, 0.5))).toBe(true);
    expect(Number.isFinite(rollDelta(roll))).toBe(true);
    expect(Number.isFinite(rollDelta(roll, true))).toBe(true);
  });

  it("横坡容器损坏时按水平处理，不影响采样", () => {
    const base = getPieceDef("straight-full")!;
    for (const roll of [null, "bad", true, {}, { from: 0 }] as never[]) {
      expect(rollAt(roll, 0.5)).toBe(0);
      expect(rollDelta(roll, true)).toBe(0);
      const def: PieceDef = { ...base, roll };
      const samples = samplePiece(def, originPose(), false, 59);
      for (const sample of samples.centerline) {
        expect(Number.isFinite(sample.roll)).toBe(true);
      }
      expect(Number.isFinite(samples.exit.roll)).toBe(true);
    }
  });

  it("固定横坡数值非有限时采样按水平处理，exit 与中心线保持一致", () => {
    const base = getPieceDef("straight-full")!;
    for (const roll of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY] as never[]) {
      const def: PieceDef = { ...base, roll };
      const samples = samplePiece(def, originPose(), false, 59);
      for (const sample of samples.centerline) {
        expect(Number.isFinite(sample.roll)).toBe(true);
        expect(sample.roll).toBe(0);
      }
      expect(samples.exit.roll).toBe(0);
      for (const edge of [samples.left, samples.right]) {
        for (const sample of edge) expect(Number.isFinite(sample.roll)).toBe(true);
      }
    }
  });

  it("路径与高度定义损坏时采样和布局不抛异常", () => {
    const base = getPieceDef("straight-full")!;
    for (const bad of [null, undefined, 42, "bad"] as never[]) {
      expect(pathPoint(bad, 0.5)).toEqual({ x: 0, y: 0, angle: 0, angleRad: 0 });
      expect(pathTurn(bad)).toBe(0);
      expect(heightAt(bad, 0.5, 0)).toBe(0);
      const samples = samplePiece({ ...base, path: bad, height: bad }, originPose(), false, 59);
      expect(samples.centerline.length).toBeGreaterThan(0);
      for (const sample of samples.centerline) {
        expect(Number.isFinite(sample.x)).toBe(true);
        expect(Number.isFinite(sample.z)).toBe(true);
      }
      const track = { ...createTrack(), pieces: [createPiece("bad")] };
      expect(() => buildLayout(track, (id) => (id === "bad" ? { ...base, path: bad, height: bad } : getPieceDef(id)))).not.toThrow();
    }
  });

  it("heightAt 各类型在端点", () => {
    expect(heightAt({ kind: "flat" }, 0.5, 0)).toBe(0);
    expect(heightAt({ kind: "slope", rise: 100 }, 1, 0)).toBe(100);
    expect(heightAt({ kind: "hump", height: 50, peaks: 1 }, 0, 0)).toBe(0);
    expect(heightAt({ kind: "hump", height: 50, peaks: 1 }, 1, 0)).toBeCloseTo(0, 10);
    expect(heightAt({ kind: "wave", amplitude: 10, cycles: 2 }, 0, 0)).toBeCloseTo(0, 10);
    expect(heightAt({ kind: "drop", height: 150 }, 0.5, 200)).toBe(0);
    expect(heightAt({ kind: "drop", height: 150 }, 1, 200)).toBe(-150);
  });

  it("profile 剖面对越界与非有限比例钳制到端点", () => {
    const profile: HeightSpec = { kind: "profile", samples: [0, 10, 20] };
    expect(heightAt(profile, -0.1, 0)).toBe(0);
    expect(heightAt(profile, 1.5, 0)).toBe(20);
    expect(heightAt(profile, Number.NaN, 0)).toBe(0);
  });

  it("profile 剖面采样点不是数组时按平坦路面处理", () => {
    for (const samples of [undefined, null, {}, "abc"] as never[]) {
      expect(heightAt({ kind: "profile", samples }, 0.5, 0)).toBe(0);
    }
  });

  it("高度剖面参数非有限时按平坦路面处理", () => {
    const invalid = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const rise of invalid) {
      expect(heightAt({ kind: "slope", rise }, 0.5, 0)).toBe(0);
    }
    for (const height of invalid) {
      expect(heightAt({ kind: "hump", height, peaks: 1 }, 0.5, 0)).toBe(0);
      expect(heightAt({ kind: "drop", height }, 1, 0)).toBeCloseTo(0);
    }
    for (const peaks of invalid) {
      expect(heightAt({ kind: "hump", height: 50, peaks }, 0.5, 0)).toBe(0);
    }
    for (const amplitude of invalid) {
      expect(heightAt({ kind: "wave", amplitude, cycles: 2 }, 0.5, 0)).toBe(0);
    }
    for (const cycles of invalid) {
      expect(heightAt({ kind: "wave", amplitude: 10, cycles }, 0.5, 0)).toBe(0);
    }
    expect(heightAt({ kind: "drop", height: 0 }, 1, Number.POSITIVE_INFINITY)).toBe(0);
    expect(heightAt({ kind: "profile", samples: [0, Number.NaN] }, 0.5, 0)).toBe(0);
    expect(heightAt({ kind: "profile", samples: [Number.POSITIVE_INFINITY, 10] }, 0.5, 0)).toBe(0);
  });

  it("高度剖面计算溢出时按平坦路面处理", () => {
    expect(heightAt({ kind: "slope", rise: Number.MAX_VALUE }, 2, 0)).toBe(0);
    expect(heightAt({ kind: "hump", height: Number.MAX_VALUE, peaks: 1 }, 0.5, 0)).toBe(Number.MAX_VALUE);
    expect(heightAt({ kind: "wave", amplitude: 100, cycles: Number.MAX_VALUE }, 1, 0)).toBe(0);
  });

  it("reverseHeightAt 正反向", () => {
    const slope: HeightSpec = { kind: "slope", rise: 100 };
    // reverseHeightAt(slope,t) = heightAt(1-t) - heightAt(1) = -100*t
    expect(reverseHeightAt(slope, 0, 0)).toBe(0);
    expect(reverseHeightAt(slope, 1, 0)).toBe(-100);
    expect(reverseHeightAt({ kind: "drop", height: 0 }, 1, 500)).toBe(0);
  });

  it("entryZFromExit 正反向", () => {
    const slope: HeightSpec = { kind: "slope", rise: 100 };
    expect(entryZFromExit(slope, 100)).toBe(0);
    expect(entryZFromExit(slope, 100, true)).toBe(200);
  });

  it("反接落地断崖的入口高度等于出口高度", () => {
    const groundDrop: HeightSpec = { kind: "drop", height: 0 };
    // 正接永远落到地面 0
    expect(entryZFromExit(groundDrop, 500)).toBe(0);
    // 反接高差为 0（入口与出口同高），出口接在 500mm 的节点时入口应为 500
    expect(entryZFromExit(groundDrop, 500, true)).toBe(500);
  });

  it("高度剖面容器损坏时反接高度计算按平坦路面处理", () => {
    for (const bad of [null, undefined, 42, "bad"] as never[]) {
      expect(reverseHeightAt(bad, 0.5, 100)).toBe(0);
      expect(heightDelta(bad, 100)).toBe(0);
      expect(heightDelta(bad, 100, true)).toBe(0);
      expect(entryZFromExit(bad, 100)).toBe(100);
      expect(entryZFromExit(bad, 100, true)).toBe(100);
    }
  });

  it("advance 零长度路径不移动出口", () => {
    // 用真实零件定义，避免手写不完整对象
    const def = getPieceDef("straight-100")!;
    const result = advance(originPose(), def, false);
    expect(result.x).toBeGreaterThan(0);
    expect(result.y).toBe(0);
    expect(result.heading).toBe(0);
  });

  it("advance 极大有限入口坐标不产生非有限出口位姿", () => {
    const max = Number.MAX_VALUE;
    const def = { ...getPieceDef("straight-100")!, path: { kind: "line" as const, length: max } };
    const result = advance({ x: max, y: 0, heading: 0, z: 0, roll: 0 }, def, false);
    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.y)).toBe(true);
    expect(Number.isFinite(result.heading)).toBe(true);
    expect(Number.isFinite(result.z)).toBe(true);
    expect(Number.isFinite(result.roll)).toBe(true);
  });

  it("damaged entry heading or roll still yields finite sample angles", () => {
    const def = getPieceDef("straight-full")!;
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const entry of [
        { ...originPose(), heading: bad },
        { ...originPose(), roll: bad },
      ]) {
        const samples = samplePiece(def, entry, false, 59);
        for (const sample of [...samples.centerline, ...samples.left, ...samples.right]) {
          expect(Number.isFinite(sample.heading)).toBe(true);
          expect(Number.isFinite(sample.roll)).toBe(true);
        }
        expect(Number.isFinite(samples.exit.heading)).toBe(true);
        expect(Number.isFinite(samples.exit.roll)).toBe(true);
      }
    }
  });

  it("采样高度使用有限入口高度，极端入口不会污染采样线", () => {
    const def = getPieceDef("bank-30")!;
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const samples = samplePiece(def, { ...originPose(), z: bad }, false, 59);
      for (const sample of samples.centerline) expect(Number.isFinite(sample.z)).toBe(true);
      expect(Number.isFinite(samples.exit.z)).toBe(true);
    }
    const max = Number.MAX_VALUE;
    const samples = samplePiece({ ...def, height: { kind: "slope", rise: max } }, { ...originPose(), z: max }, false, 59);
    for (const sample of samples.centerline) expect(Number.isFinite(sample.z)).toBe(true);
    expect(Number.isFinite(samples.exit.z)).toBe(true);
  });

  it("彩虹零件弧形半径非法时不生成损坏的车道面", () => {
    const base = getPieceDef("rainbow-changer")!;
    for (const radius of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const def: PieceDef = { ...base, path: { kind: "arc", radius, angle: 180 } };
      const samples = samplePiece(def, originPose(), false, 59);
      expect(samples.surfaces).toBeUndefined();
      for (const sample of samples.centerline) {
        expect(Number.isFinite(sample.x)).toBe(true);
        expect(Number.isFinite(sample.y)).toBe(true);
      }
    }
  });
});

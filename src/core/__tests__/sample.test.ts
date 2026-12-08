import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import type { PieceDef } from "../model/types";
import { advance, heightAt, originPose, pathPoint, samplePiece } from "../geom/sample";

const piece = (id: string): PieceDef => {
  const def = getPieceDef(id);
  if (!def) throw new Error(`目录中没有 ${id}`);
  return def;
};

const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps);

describe("平面路径", () => {
  it("直线沿 +x 方向延伸", () => {
    const end = pathPoint({ kind: "line", length: 120 }, 1);
    near(end.x, 120);
    near(end.y, 0);
    near(end.angle, 0);
  });

  it("90° 弯道的出口在 (60, 60)，朝向变为 90°", () => {
    const end = pathPoint({ kind: "arc", radius: 60, angle: 90 }, 1);
    near(end.x, 60);
    near(end.y, 60);
    near(end.angle, 90);
  });

  it("S 形路径的终点横移 shift，切线回到行进方向", () => {
    const end = pathPoint({ kind: "s", length: 240, shift: 12 }, 1);
    near(end.x, 240);
    near(end.y, 12);
    near(end.angle, 0);
  });
});

describe("高度剖面", () => {
  it("线性坡在出口到达 rise", () => {
    near(heightAt({ kind: "slope", rise: 75 }, 1, 0), 75);
    near(heightAt({ kind: "slope", rise: 75 }, 0.5, 0), 37.5);
  });

  it("单峰在中间最高，两端为 0", () => {
    const h = { kind: "hump" as const, height: 30, peaks: 1 as const };
    near(heightAt(h, 0, 0), 0);
    near(heightAt(h, 0.5, 0), 30);
    near(heightAt(h, 1, 0), 0);
  });

  it("正弦波两端为 0", () => {
    const h = { kind: "wave" as const, amplitude: 10, cycles: 2 };
    near(heightAt(h, 0, 0), 0);
    near(heightAt(h, 0.125, 0), 10);
    near(heightAt(h, 1, 0), 0);
  });

  it("固定落差在末端下降指定高度", () => {
    const h = { kind: "drop" as const, height: 150 };
    near(heightAt(h, 0.5, 200), 0);
    near(heightAt(h, 1, 200), -150);
  });

  it("落到地面的断崖下降当前的全部高度", () => {
    const h = { kind: "drop" as const, height: 0 };
    near(heightAt(h, 1, 230), -230);
    near(heightAt(h, 1, 0), 0);
  });

  it("自定义剖面按采样点线性插值", () => {
    const h = { kind: "profile" as const, samples: [0, 40, 40, 0] };
    near(heightAt(h, 0.25, 0), 30);
    near(heightAt(h, 0.5, 0), 40);
    near(heightAt(h, 1, 0), 0);
  });
});

describe("位姿推进", () => {
  it("直道的出口只前进长度", () => {
    const out = advance(originPose(), piece("straight-full"), false);
    expect(out).toMatchObject({ x: 120, y: 0, heading: 0, z: 0, roll: 0 });
  });

  it("镜像的弯道向右转", () => {
    const left = advance(originPose(), piece("corner-90"), false);
    const right = advance(originPose(), piece("corner-90"), true);
    near(left.x, 60.5);
    near(left.y, 60.5);
    near(left.heading, 90);
    near(right.x, 60.5);
    near(right.y, -60.5);
    near(right.heading, -90);
  });

  it("入口朝向会旋转后续模块", () => {
    const entry = { ...originPose(), x: 10, y: 20, heading: 90 };
    const out = advance(entry, piece("straight-half"), false);
    near(out.x, 10);
    near(out.y, 80);
    near(out.heading, 90);
  });

  it("坡道把出口抬高，高度取自昆仑剖面", () => {
    const top = advance(originPose(), piece("bank-30"), false);
    near(top.z, 160.77);
  });

  it("反接坡道从出口进入，同一块模块变为下坡", () => {
    const def = piece("bank-30");
    const down = advance(originPose(), def, false, true);
    near(down.z, -160.77);
    near(down.x, 60);
    near(down.heading, 0);
    near(advance({ ...originPose(), z: 160.77 }, def, false, true).z, 0);

    const samples = samplePiece(def, originPose(), false, 60, true);
    near(samples.centerline[0]!.z, 0);
    near(samples.centerline.at(-1)!.z, -160.77);
    near(samples.centerline[0]!.roll, 30);
    near(samples.centerline.at(-1)!.roll, 0);
  });

  it("渐变横坡会累计翻滚角，固定横坡不累计", () => {
    const half = advance(originPose(), piece("twist-cw-up"), false);
    near(half.roll, 180);
    const full = advance(half, piece("twist-cw-down"), false);
    near(full.roll, 0);
    const banked = advance(originPose(), piece("bank-straight-45"), false);
    near(banked.roll, 0);
  });

  it("镜像会反转横坡方向", () => {
    const flipped = advance(originPose(), piece("twist-cw-up"), true);
    near(flipped.roll, -180);
  });
});

describe("模块采样", () => {
  it("中心线两端与入口、出口位姿一致", () => {
    const samples = samplePiece(piece("corner-90"), originPose(), false, 60);
    const first = samples.centerline[0];
    const last = samples.centerline[samples.centerline.length - 1];
    expect(first).toMatchObject({ x: 0, y: 0, z: 0, t: 0 });
    near(last.x, samples.exit.x);
    near(last.y, samples.exit.y);
    expect(last.t).toBe(1);
  });

  it("五轨的左右边缘相距 59 cm", () => {
    const samples = samplePiece(piece("straight-full"), originPose(), false, 59);
    near(samples.left[0].y, 29.5);
    near(samples.right[0].y, -29.5);
    near(samples.left[0].x, 0);
  });

  it("弯道的边缘是同心圆弧", () => {
    const samples = samplePiece(piece("corner-90"), originPose(), false, 59);
    const inner = samples.left[samples.left.length - 1];
    const outer = samples.right[samples.right.length - 1];
    near(Math.hypot(inner.x, inner.y - 60.5), 31);
    near(Math.hypot(outer.x, outer.y - 60.5), 90);
  });

  it("轮廓由左边缘正向和右边缘反向拼成", () => {
    const samples = samplePiece(piece("straight-full"), originPose(), false, 60);
    const n = samples.centerline.length;
    expect(samples.outline).toHaveLength(2 * n);
    expect(samples.outline[0]).toEqual({ x: samples.left[0].x, y: samples.left[0].y });
    expect(samples.outline[2 * n - 1]).toEqual({ x: samples.right[0].x, y: samples.right[0].y });
  });

  it("坡道采样点的高度逐渐上升", () => {
    const samples = samplePiece(piece("bank-30"), originPose(), false, 60);
    const zs = samples.centerline.map((s) => s.z);
    for (let i = 1; i < zs.length; i++) expect(zs[i]).toBeGreaterThanOrEqual(zs[i - 1]);
    near(zs[zs.length - 1], 160.77);
  });
});

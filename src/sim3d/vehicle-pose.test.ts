import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { VehiclePose, poseQuaternion } from "./vehicle-pose";

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

function headingOf(q: THREE.Quaternion): THREE.Vector3 {
  const h = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  h.y = 0;
  return h.lengthSq() > 1e-12 ? h.normalize() : h;
}

function upOf(q: THREE.Quaternion): THREE.Vector3 {
  return new THREE.Vector3(0, 1, 0).applyQuaternion(q);
}

function yawDeg(q: THREE.Quaternion): number {
  return deg(Math.atan2(headingOf(q).x, headingOf(q).z));
}

function angleDiff(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

function assertUpright(q: THREE.Quaternion, maxTiltDeg = 25): void {
  expect(upOf(q).y).toBeGreaterThanOrEqual(Math.cos(rad(maxTiltDeg)) - 1e-6);
  const fullHeading = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  expect(Math.abs(fullHeading.dot(upOf(q)))).toBeLessThan(1e-6);
  expect(new THREE.Matrix4().makeRotationFromQuaternion(q).determinant()).toBeCloseTo(1, 5);
}

/** 沿固定水平方向连续走 n 帧，返回最后一帧姿态 */
function walk(pose: VehiclePose, dirX: number, dirZ: number, n: number, start = { x: 0, y: 0, z: 0 }) {
  let prev = start;
  let q = pose.quaternion;
  for (let i = 0; i < n; i++) {
    const cur = { x: prev.x + dirX * 0.05, y: prev.y, z: prev.z + dirZ * 0.05 };
    q = pose.update({ position: cur, previousPosition: prev, deltaTime: 1 / 60 });
    prev = cur;
  }
  return { q, prev };
}

describe("vehicle-pose 稳健车身姿态", () => {
  it("起步：无历史位移时用 initialYaw / 几何切线兜底，车身保持竖直", () => {
    const pose = new VehiclePose({ initialYaw: rad(90) });
    const q = pose.update({
      position: { x: 1, y: 0.05, z: 2 },
      previousPosition: null,
      deltaTime: 1 / 60,
    });
    expect(yawDeg(q)).toBeCloseTo(90, 4);
    expect(upOf(q).y).toBeCloseTo(1, 5);
    assertUpright(q);

    // 没有 initialYaw 时，几何切线只作为兜底（不是模块 entry/exit）
    const q2 = poseQuaternion({
      position: { x: 0, y: 0, z: 0 },
      previousPosition: null,
      laneTangent: { x: -1, y: 0, z: 0 },
      deltaTime: 1 / 60,
    });
    expect(yawDeg(q2)).toBeCloseTo(-90, 4);

    // 有真实位移时，位移方向优先于切线（不受模块出入口/路径点顺序影响）
    const pose3 = new VehiclePose({ maxYawRate: 100 });
    const q3 = pose3.update({
      position: { x: 0.1, y: 0, z: 0 },
      previousPosition: { x: 0, y: 0, z: 0 },
      laneTangent: { x: 0, y: 0, z: -1 },
      deltaTime: 1 / 60,
    });
    expect(yawDeg(q3)).toBeCloseTo(90, 4);
  });

  it("低速/暂停：位移低于阈值时完全保持上一帧朝向，零跳变", () => {
    const pose = new VehiclePose({ initialYaw: 0 });
    const first = pose.update({
      position: { x: 0, y: 0, z: 0 },
      previousPosition: { x: 0, y: 0, z: -1 },
      deltaTime: 1 / 60,
    });
    expect(yawDeg(first)).toBeCloseTo(0, 5);

    // 连续 30 帧微位移（< 1e-4 m），四元数必须逐位相同
    for (let i = 0; i < 30; i++) {
      const q = pose.update({
        position: { x: i * 1e-6, y: 0, z: 0 },
        previousPosition: { x: (i - 1) * 1e-6, y: 0, z: 0 },
        deltaTime: 1 / 60,
      });
      expect(q.equals(first)).toBe(true);
      assertUpright(q);
    }

    // 恢复可靠位移后才开始转向，且单帧受限速
    const resumed = walk(pose, 1, 0, 10, { x: 29e-6, y: 0, z: 0 });
    expect(yawDeg(resumed.q)).toBeCloseTo(90, 3);
  });

  it("急弯：单帧角变化受 maxYawRate 限制，最终仍对齐实际位移", () => {
    const pose = new VehiclePose({ initialYaw: 0, maxYawRate: rad(720) }); // 60fps 下 12°/帧
    // 先沿 +z 走一帧建立朝向（第一帧直接对齐，不受限速约束）
    const warm = { x: 0, y: 0, z: 0.05 };
    pose.update({ position: warm, previousPosition: { x: 0, y: 0, z: 0 }, deltaTime: 1 / 60 });
    let prev = warm;
    let lastYaw = 0;
    let q = pose.quaternion;
    for (let i = 0; i < 3; i++) {
      const cur = { x: prev.x + 0.05, y: 0, z: prev.z }; // 相对 +z 突然 90° 的弯
      q = pose.update({ position: cur, previousPosition: prev, deltaTime: 1 / 60 });
      const yaw = yawDeg(q);
      expect(angleDiff(yaw, lastYaw)).toBeLessThanOrEqual(12.5);
      expect(yaw).toBeGreaterThan(lastYaw);
      lastYaw = yaw;
      prev = cur;
      assertUpright(q);
    }
    expect(lastYaw).toBeGreaterThan(30);

    // 后续同方向继续走，追上目标方向
    const settled = walk(pose, 1, 0, 10, prev);
    expect(yawDeg(settled.q)).toBeCloseTo(90, 3);
    assertUpright(settled.q);
  });

  it("位移方向反转：平滑掉头，up 始终朝上，不出现横置/翻滚", () => {
    const pose = new VehiclePose({ initialYaw: 0 });
    const forward = walk(pose, 1, 0, 10);
    expect(yawDeg(forward.q)).toBeCloseTo(90, 3);

    let prev = forward.prev;
    let lastYaw = yawDeg(forward.q);
    let maxJump = 0;
    let q = forward.q;
    for (let i = 0; i < 20; i++) {
      const cur = { x: prev.x - 0.05, y: 0, z: prev.z }; // 车头目标翻到 -x
      q = pose.update({ position: cur, previousPosition: prev, deltaTime: 1 / 60 });
      const yaw = yawDeg(q);
      maxJump = Math.max(maxJump, angleDiff(yaw, lastYaw));
      expect(upOf(q).y).toBeGreaterThan(0.99);
      assertUpright(q);
      lastYaw = yaw;
      prev = cur;
    }
    expect(maxJump).toBeLessThanOrEqual(12.5);
    expect(Math.abs(lastYaw)).toBeCloseTo(90, 3);
    expect(headingOf(q).x).toBeCloseTo(-1, 3);
  });

  it("上坡：车头按水平位移定向，路面法线只带来有限俯仰", () => {
    const slopeNormal = { x: 0, y: Math.cos(rad(20)), z: -Math.sin(rad(20)) };
    const pose = new VehiclePose({ initialYaw: 0, maxYawRate: rad(3600) });
    let prev = { x: 0, y: 0, z: 0 };
    let q = pose.quaternion;
    for (let i = 0; i < 3; i++) {
      // 水平位移 (0.05, 0.1) -> 偏航 26.565°，同时高度上升
      const cur = { x: prev.x + 0.05, y: prev.y + 0.02, z: prev.z + 0.1 };
      q = pose.update({
        position: cur,
        previousPosition: prev,
        surfaceNormal: slopeNormal,
        deltaTime: 1 / 60,
      });
      prev = cur;
    }
    expect(yawDeg(q)).toBeCloseTo(deg(Math.atan2(0.05, 0.1)), 3);
    expect(upOf(q).y).toBeGreaterThan(Math.cos(rad(25)));
    expect(upOf(q).y).toBeLessThan(1);
    assertUpright(q);

    // 向下/过陡的法线一律忽略，车身仍竖直
    for (const badNormal of [{ x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]) {
      const qb = poseQuaternion({
        position: { x: 0.1, y: 5, z: 0.1 },
        previousPosition: { x: 0, y: 0, z: 0 },
        surfaceNormal: badNormal,
        deltaTime: 1 / 60,
      });
      expect(upOf(qb).y).toBeCloseTo(1, 5);
      assertUpright(qb);
    }
  });

  it("全程不横置：任意转向序列下 up 竖直附近、车头与 up 正交、矩阵 det=+1", () => {
    const pose = new VehiclePose({ initialYaw: 0, maxYawRate: rad(7200) });
    let prev = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 36; i++) {
      const theta = rad(i * 37);
      const cur = {
        x: prev.x + Math.sin(theta) * 0.08,
        y: prev.y + 0.01,
        z: prev.z + Math.cos(theta) * 0.08,
      };
      const q = pose.update({
        position: cur,
        previousPosition: prev,
        surfaceNormal: { x: Math.sin(theta) * 0.1, y: 0.99, z: 0 },
        deltaTime: 1 / 60,
      });
      assertUpright(q);
      prev = cur;
    }
  });

  it("根因回归说明：同一个 q 同时作用于父子节点会得到 q²，45° 目标变成 90° 横置", () => {
    const q = new VehiclePose({ initialYaw: 0, maxYawRate: 100 }).update({
      position: { x: Math.sin(rad(45)) * 0.1, y: 0, z: Math.cos(rad(45)) * 0.1 },
      previousPosition: { x: 0, y: 0, z: 0 },
      deltaTime: 1 / 60,
    });
    const single = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const appliedTwice = new THREE.Vector3(0, 0, 1).applyQuaternion(q).applyQuaternion(q);
    expect(deg(Math.atan2(single.x, single.z))).toBeCloseTo(45, 3);
    expect(Math.abs(deg(Math.atan2(appliedTwice.x, appliedTwice.z)))).toBeCloseTo(90, 3);
  });
});

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { orientationFromVectors } from "./orientation";

describe("车身姿态", () => {
  it("朝 +z 前进时车头（局部 +z）仍指向 +z，不横过来", () => {
    const q = orientationFromVectors([0, 1, 0], [0, 0, 1]);
    const heading = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(heading.x).toBeCloseTo(0, 5);
    expect(heading.z).toBeCloseTo(1, 5);
  });

  it("朝 +x 前进时车头指向 +x", () => {
    const q = orientationFromVectors([0, 1, 0], [1, 0, 0]);
    const heading = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(heading.x).toBeCloseTo(1, 5);
    expect(heading.z).toBeCloseTo(0, 5);
  });

  it("朝 -x 前进时车头指向 -x", () => {
    const q = orientationFromVectors([0, 1, 0], [-1, 0, 0]);
    const heading = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(heading.x).toBeCloseTo(-1, 5);
  });

  it("旋转矩阵是右手系（det=+1），不是镜像矩阵", () => {
    const q = orientationFromVectors([0, 1, 0], [1, 0, 0]);
    const matrix = new THREE.Matrix4().makeRotationFromQuaternion(q);
    expect(matrix.determinant()).toBeCloseTo(1, 5);
  });

  it("彩虹拱桥翻顶：法线朝下时车身随路面上下面倒置", () => {
    const q = orientationFromVectors([0, -1, 0], [0, 0, 1]);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    expect(up.y).toBeCloseTo(-1, 5);
  });

  it("上坡：法线倾斜时车身随坡度俯仰", () => {
    const q = orientationFromVectors([0, Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)], [0, 0, 1]);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    expect(up.y).toBeGreaterThan(0.8);
    expect(up.z).toBeGreaterThan(0.4);
  });
});

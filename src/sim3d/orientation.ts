import * as THREE from "three";

/**
 * 由路面法线与前进方向构造车身姿态（three.js 右手坐标系）。
 *
 * 关键点：makeBasis(x, y, z) 要求三个轴构成右手系（det = +1）。
 * 车模型的长轴是局部 +z（车头朝前），所以第三基向量 = forward。
 * 于是 x = y × z = up × forward，绝不能写成 forward × up（那会得到镜像矩阵 det=-1，四元数错乱、车身横过来）。
 */
export function orientationFromVectors(
  normal: readonly [number, number, number],
  forwardVector: readonly [number, number, number],
  fallbackYaw = 0,
): THREE.Quaternion {
  const up = new THREE.Vector3(normal[0], normal[1], normal[2]);
  if (up.lengthSq() < 1e-10) up.set(0, 1, 0);
  up.normalize();

  let forward = new THREE.Vector3(forwardVector[0], forwardVector[1], forwardVector[2]);
  if (forward.lengthSq() < 1e-10) forward.set(Math.sin(fallbackYaw), 0, Math.cos(fallbackYaw));
  forward.normalize();

  // 正交化：先把 forward 投影到与 up 垂直的平面
  forward.addScaledVector(up, -forward.dot(up));
  if (forward.lengthSq() < 1e-10) forward.set(Math.sin(fallbackYaw), 0, Math.cos(fallbackYaw));
  forward.normalize();

  // 右手系：x = y × z = up × forward
  const right = new THREE.Vector3().crossVectors(up, forward).normalize();
  // 重新正交化 forward = x × y，确保严格正交
  forward = new THREE.Vector3().crossVectors(right, up).normalize();

  const matrix = new THREE.Matrix4().makeBasis(right, up, forward);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}

import * as THREE from "three";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildCollisionMesh } from "./colliders";

/**
 * 路面高度查询：用 three.js Raycaster 对可见路面网格求交。
 *
 * 背景：Rapier 的 castRay 在多层拱桥/边缘车道有大量 miss（峡谷 L1 达 55%），
 * 且 miss 时无法给出可靠高度。这里直接用渲染用的同一份三角网格做 CPU 射线，
 * 查询是确定性的，不受物理 query pipeline 影响。
 *
 * 只读场景几何，不修改任何渲染代码。
 */
export interface RoadHeightHit {
  /** 路面高度（米，three.js 世界坐标） */
  y: number;
  /** 路面法线（世界坐标，朝上） */
  normal: [number, number, number];
}

export class RoadHeightProbe {
  private readonly mesh: THREE.Mesh;
  private readonly raycaster = new THREE.Raycaster();
  private readonly origin = new THREE.Vector3();
  private readonly down = new THREE.Vector3(0, -1, 0);

  constructor(scene: KLVisualScene) {
    const collision = buildCollisionMesh(scene);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(collision.vertices, 3));
    geometry.setIndex(new THREE.BufferAttribute(collision.indices, 1));
    geometry.computeVertexNormals();
    // MeshBasicMaterial 仅用于射线求交，不参与渲染
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    this.mesh.updateMatrixWorld(true);
  }

  /**
   * 查询 (x,z) 处最接近期望高度的可见路面层。
   * 多层赛道（拱桥上下）同一 (x,z) 有多个面，用期望高度选正确的一层。
   */
  queryNearest(x: number, z: number, expectedY: number, maxDistance = 12): RoadHeightHit | null {
    this.origin.set(x, expectedY + maxDistance / 2, z);
    this.raycaster.set(this.origin, this.down);
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObject(this.mesh, false);
    let best: RoadHeightHit | null = null;
    let bestDiff = Infinity;
    for (const hit of hits) {
      const diff = Math.abs(hit.point.y - expectedY);
      if (diff < bestDiff) {
        bestDiff = diff;
        const n = hit.face?.normal;
        let normal: [number, number, number] = [0, 1, 0];
        if (n) {
          const sign = n.y < 0 ? -1 : 1;
          normal = [n.x * sign, n.y * sign, n.z * sign];
        }
        best = { y: hit.point.y, normal };
      }
    }
    return best;
  }

  /**
   * 查询 (x,z) 正下方的路面高度。
   * @param x 世界 x（米）
   * @param z 世界 z（米）
   * @param fromY 射线起点高度（米），应高于该点路面
   * @param maxDistance 最大向下距离（米）
   */
  query(x: number, z: number, fromY: number, maxDistance = 6): RoadHeightHit | null {
    this.origin.set(x, fromY, z);
    this.raycaster.set(this.origin, this.down);
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObject(this.mesh, false);
    if (hits.length === 0) return null;
    const hit = hits[0]!;
    const n = hit.face?.normal;
    let normal: [number, number, number] = [0, 1, 0];
    if (n) {
      const sign = n.y < 0 ? -1 : 1;
      normal = [n.x * sign, n.y * sign, n.z * sign];
    }
    return { y: hit.point.y, normal };
  }
}

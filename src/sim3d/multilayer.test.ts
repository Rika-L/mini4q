import { it } from "vitest";
import * as THREE from "three";
import { analyzeTrack } from "@/core/geom";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildVisualScene } from "@/jiangmen/adapter";
import { buildCollisionMesh } from "./colliders";

it("多层路面高度分布", () => {
  const core = analyzeTrack(BUILTIN_TRACKS[2]!).layout;
  const scene = buildVisualScene(core, "height");
  const mesh = buildCollisionMesh(scene);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(mesh.vertices, 3));
  geo.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  const obj = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  obj.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  // 从高空向下，收集所有命中（逐次抬高起点）
  for (const [x, z] of [[0.82, -0.28], [1.48, -0.27], [5.4, 5.9]]) {
    const ys: number[] = [];
    let fromY = 3.0;
    for (let k = 0; k < 8; k++) {
      rc.set(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0));
      rc.far = 10;
      const hits = rc.intersectObject(obj, false);
      if (!hits.length) break;
      const y = hits[0]!.point.y;
      ys.push(+y.toFixed(3));
      fromY = y - 0.02;
    }
    console.log(`(${x},${z}) layers:`, ys.join(', '));
  }
}, 60000);

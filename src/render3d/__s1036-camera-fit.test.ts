import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { boundsCenter, initialCamera } from "./track-scene";

describe("S1036 tall track camera fit", () => {
  it("frames the full vertical extent of a tall track", () => {
    const bounds = { minX: -1, maxX: 1, minZ: -1, maxZ: 1, maxY: 6 };
    const target = boundsCenter(bounds);
    const cameraPosition = initialCamera(bounds, target);

    for (const aspect of [1, 16 / 9, 4 / 3]) {
      const camera = new THREE.PerspectiveCamera(45, aspect, 0.05, 500);
      camera.position.set(...cameraPosition);
      camera.lookAt(new THREE.Vector3(...target));
      camera.updateMatrixWorld();

      for (const x of [bounds.minX, bounds.maxX]) {
        for (const y of [0, bounds.maxY]) {
          for (const z of [bounds.minZ, bounds.maxZ]) {
            const projected = new THREE.Vector3(x, y, z).project(camera);
            expect(Math.abs(projected.x), `aspect=${aspect} x=${x} y=${y} z=${z}`).toBeLessThanOrEqual(1);
            expect(Math.abs(projected.y), `aspect=${aspect} x=${x} y=${y} z=${z}`).toBeLessThanOrEqual(1);
            expect(projected.z, `aspect=${aspect} x=${x} y=${y} z=${z}`).toBeGreaterThan(-1);
            expect(projected.z, `aspect=${aspect} x=${x} y=${y} z=${z}`).toBeLessThan(1);
          }
        }
      }
    }
  });

  it("keeps an elevated target inside the view", () => {
    const bounds = { minX: -1, maxX: 1, minZ: -1, maxZ: 1, maxY: 6 };
    const target = boundsCenter(bounds);
    target[1] = bounds.maxY * 0.45;
    const cameraPosition = initialCamera(bounds, target);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 500);
    camera.position.set(...cameraPosition);
    camera.lookAt(new THREE.Vector3(...target));
    camera.updateMatrixWorld();

    const projected = new THREE.Vector3(target[0], bounds.maxY, target[2]).project(camera);
    expect(Math.abs(projected.y)).toBeLessThanOrEqual(1);
    expect(projected.z).toBeGreaterThan(-1);
    expect(projected.z).toBeLessThan(1);
  });

  it("keeps a tall arch inside the view from its side camera", () => {
    const bounds = { minX: -1, maxX: 1, minZ: -1, maxZ: 1, maxY: 6 };
    const target = boundsCenter(bounds);
    target[1] = bounds.maxY * 0.45;
    const cameraPosition = initialCamera(bounds, target, 0);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 500);
    camera.position.set(...cameraPosition);
    camera.lookAt(new THREE.Vector3(...target));
    camera.updateMatrixWorld();

    const projected = new THREE.Vector3(target[0], bounds.maxY, target[2]).project(camera);
    expect(Math.abs(projected.y)).toBeLessThanOrEqual(1);
    expect(projected.z).toBeGreaterThan(-1);
    expect(projected.z).toBeLessThan(1);
  });
});

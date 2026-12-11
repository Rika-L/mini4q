import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualScene } from "@/jiangmen/adapter";
import { colorChannels } from "./geometry";
import { buildVisualGeometry } from "./visual-geometry";

/**
 * 铁律：3D 模型必须严格来自江门 Canvas 正在使用的场景。
 * 逐零件检查 three.js 几何的每个面点与颜色都能在 Canvas 场景中找到，
 * 不允许 3D 层私自改高度、配色或增删造型。
 */
const SCALE = 0.01;
const GRID = 0.02;
const colorKey = (r: number, g: number, b: number) => `${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)}`;
const cellKey = (x: number, y: number, z: number) =>
  `${Math.floor(x / GRID)},${Math.floor(y / GRID)},${Math.floor(z / GRID)}`;

function hasPointNear(
  cells: Map<string, Array<[number, number, number]>>,
  target: [number, number, number],
): boolean {
  const [x, y, z] = target;
  const cx = Math.floor(x / GRID);
  const cy = Math.floor(y / GRID);
  const cz = Math.floor(z / GRID);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const [px, py, pz] of cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
          if (Math.hypot(px - x, py - y, pz - z) < 0.01) return true;
        }
      }
    }
  }
  return false;
}

function colorToLinearKey(color: string): string {
  const rgba = /^rgba?\(([^)]+)\)$/i.exec(color);
  const rgb = rgba
    ? rgba[1]!.split(/[\s,/]+/).filter(Boolean).slice(0, 3).map((part) => Number(part) / 255)
    : colorChannels(color);
  return colorKey(rgb[0]!, rgb[1]!, rgb[2]!);
}

describe("逐零件：three.js 几何严格复刻江门 Canvas 场景", () => {
  for (const def of getCatalog(5)) {
    it(`${def.id}: 面点与颜色均来自 Canvas 场景`, () => {
      const layout = buildPiecePreviewLayout(def);
      const scene = buildVisualScene(layout);
      const geometry = buildVisualGeometry(scene);

      expect(geometry.meshes.length, `${def.id} 无网格`).toBeGreaterThan(0);
      for (const value of Object.values(geometry.bounds)) expect(Number.isFinite(value), def.id).toBe(true);

      const positions = new Map<string, Array<[number, number, number]>>();
      const colors = new Set<string>();
      for (const mesh of geometry.meshes) {
        expect(mesh.positions.length % 3, `${def.id} 顶点`).toBe(0);
        expect(mesh.colors.length, `${def.id} 颜色长度`).toBe(mesh.positions.length);
        for (let i = 0; i < mesh.positions.length; i += 3) {
          const point: [number, number, number] = [mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!];
          const cell = cellKey(...point);
          const list = positions.get(cell) ?? [];
          list.push(point);
          positions.set(cell, list);
          colors.add(colorKey(mesh.colors[i]!, mesh.colors[i + 1]!, mesh.colors[i + 2]!));
        }
        const vertices = mesh.positions.length / 3;
        for (const index of mesh.indices) expect(index, `${def.id} 索引越界`).toBeLessThan(vertices);
      }

      const faces = scene.faces.filter((face) => (face.points?.length ?? 0) >= 3);
      expect(faces.length, `${def.id} Canvas 无面`).toBeGreaterThan(0);
      for (const face of faces) {
        const expected = colorToLinearKey(face.color || "#d7d9d7");
        expect(colors.has(expected), `${def.id} 缺少 Canvas 面颜色 ${face.color}`).toBe(true);
        for (const point of face.points) {
          const world: [number, number, number] = [point.x * SCALE, (point.z ?? 0) * SCALE, point.y * SCALE];
          expect(hasPointNear(positions, world), `${def.id} 缺少 Canvas 面点 ${world.join(",")}`).toBe(true);
        }
      }
    });
  }
}, 30000);

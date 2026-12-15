import { describe, expect, it } from "vitest";
import { getCatalog, getPieceDef } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualScene } from "@/jiangmen/adapter";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry, buildVisualHighlight, VISUAL_UNIT_SCALE, type VisualGeometry, type VisualMeshBuffer } from "./visual-geometry";

const PREVIEW_IDS = ["start", "bank-corner-20", "rainbow-changer", "bank-20", "cliff-15"];

function makeScene(partial: Partial<KLVisualScene> = {}): KLVisualScene {
  return {
    faces: [],
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    extents: {},
    moduleCount: 1,
    crossings: [],
    cliffCuts: [],
    ...partial,
  } as KLVisualScene;
}

function geometryForPreview(defId: string): { scene: KLVisualScene; geometry: VisualGeometry } {
  const def = getPieceDef(defId);
  expect(def, `缺少零件 ${defId}`).toBeDefined();
  const scene = buildVisualScene(buildPiecePreviewLayout(def!));
  return { scene, geometry: buildVisualGeometry(scene) };
}

function hasNonFinite(array: ArrayLike<number>): boolean {
  for (let index = 0; index < array.length; index++) {
    if (!Number.isFinite(array[index])) return true;
  }
  return false;
}

function assertGeometry(geometry: VisualGeometry): void {
  expect(geometry.meshes.length).toBeGreaterThan(0);
  const keys = geometry.meshes.map((mesh) => mesh.key);
  expect(new Set(keys).size, "mesh key 必须唯一").toBe(keys.length);
  for (const mesh of geometry.meshes) {
    expect(mesh.positions.length % 3, `${mesh.key} 顶点`).toBe(0);
    expect(mesh.colors.length, `${mesh.key} 颜色长度`).toBe(mesh.positions.length);
    expect(mesh.indices.length % 3, `${mesh.key} 索引`).toBe(0);
    expect(hasNonFinite(mesh.positions), `${mesh.key} 位置含非有限值`).toBe(false);
    expect(hasNonFinite(mesh.colors), `${mesh.key} 颜色含非有限值`).toBe(false);
    for (let index = 0; index < mesh.colors.length; index++) {
      expect(mesh.colors[index]!).toBeGreaterThanOrEqual(0);
      expect(mesh.colors[index]!).toBeLessThanOrEqual(1);
    }
    const vertices = mesh.positions.length / 3;
    for (const index of mesh.indices) {
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(vertices);
    }
  }
  for (const value of Object.values(geometry.bounds)) expect(Number.isFinite(value)).toBe(true);
  expect(geometry.bounds.minX).toBeLessThanOrEqual(geometry.bounds.maxX);
  expect(geometry.bounds.minY).toBeLessThanOrEqual(geometry.bounds.maxY);
  expect(geometry.bounds.minZ).toBeLessThanOrEqual(geometry.bounds.maxZ);
}

function distinctColors(mesh: VisualMeshBuffer): number {
  const colors = new Set<string>();
  for (let index = 0; index < mesh.colors.length; index += 3) {
    colors.add(`${mesh.colors[index]},${mesh.colors[index + 1]},${mesh.colors[index + 2]}`);
  }
  return colors.size;
}

// 每条用例都要构造一份完整江门视觉场景（单独跑约 1～9s），全量并行时受机器负载影响可能更慢。
// 30s 仍远低于死循环级别，只用于消除慢机器上的偶发超时。
describe("Canvas 场景 → three.js 顶点色几何", () => {
  it("起点、20° 弯道、彩虹换道器、坡道、断崖都在五轨目录中", () => {
    const ids = new Set(getCatalog(5).map((def) => def.id));
    for (const id of PREVIEW_IDS) expect(ids.has(id), id).toBe(true);
  });

  it.each(PREVIEW_IDS)("%s 预览生成有面、有顶点色、有限 bounds 的网格", (defId) => {
    const { geometry } = geometryForPreview(defId);
    assertGeometry(geometry);
    const faces = geometry.meshes.filter((mesh) => mesh.key === "faces" || mesh.key.startsWith("faces-"));
    expect(faces.length, `${defId} 面组`).toBeGreaterThan(0);
    expect(faces.every((mesh) => mesh.indices.length > 0), `${defId} 面组索引`).toBe(true);
    expect(faces.every((mesh) => mesh.colors.length === mesh.positions.length), `${defId} 面组颜色长度`).toBe(true);
    const colors = new Set(faces.flatMap((mesh) => {
      const unique: string[] = [];
      for (let index = 0; index < mesh.colors.length; index += 3) {
        unique.push(`${mesh.colors[index]},${mesh.colors[index + 1]},${mesh.colors[index + 2]}`);
      }
      return unique;
    }));
    expect(colors.size, `${defId} 逐面颜色`).toBeGreaterThan(1);
    const ground = geometry.meshes.find((mesh) => mesh.key === "ground");
    expect(ground, `${defId} 地台`).toBeDefined();
    expect(ground!.indices.length).toBeGreaterThan(0);
    const rails = geometry.meshes.find((mesh) => mesh.key === "rail");
    expect(rails, `${defId} 线组`).toBeDefined();
    expect(rails!.indices.length).toBeGreaterThan(0);
  });

  it("彩虹换道器保留不同车道的多种顶点色", () => {
    const { geometry } = geometryForPreview("rainbow-changer");
    const faces = geometry.meshes.find((mesh) => mesh.key === "faces")!;
    expect(distinctColors(faces)).toBeGreaterThanOrEqual(3);
  });

  it("坐标按 (x, z, y) × VISUAL_UNIT_SCALE 映射，高度上升对应世界 y 上升", () => {
    const scene = makeScene({
      ground: [],
      faces: [{
        type: "road",
        color: "#ffffff",
        points: [
          { x: 100, y: -200, z: 12 },
          { x: 200, y: -200, z: 24 },
          { x: 200, y: -100, z: 24 },
        ],
      }],
    });
    const geometry = buildVisualGeometry(scene);
    const mesh = geometry.meshes.find((item) => item.key === "faces")!;
    expect(mesh.positions[0]).toBeCloseTo(100 * VISUAL_UNIT_SCALE, 6);
    expect(mesh.positions[1]).toBeCloseTo(12 * VISUAL_UNIT_SCALE, 6);
    expect(mesh.positions[2]).toBeCloseTo(-200 * VISUAL_UNIT_SCALE, 6);
    expect(mesh.positions[4]).toBeCloseTo(24 * VISUAL_UNIT_SCALE, 6);
    expect(mesh.positions[4]).toBeGreaterThan(mesh.positions[1]);
    expect(geometry.bounds.minY).toBeCloseTo(12 * VISUAL_UNIT_SCALE, 6);
    expect(geometry.bounds.maxY).toBeCloseTo(24 * VISUAL_UNIT_SCALE, 6);
  });

  it("含断崖的赛道把 drop-face 单独转成透明分组且不写入深度", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("bank-30"), createPiece("cliff-15"), createPiece("straight-full")],
    };
    const scene = buildVisualScene(buildLayout(track));
    expect(scene.cliffCuts.length, "测试赛道应含断崖切线").toBeGreaterThan(0);
    // 断崖切线由 Canvas 场景提供；把同一语义的落差面注入场景，验证透明分组转换
    const cut = scene.cliffCuts[0] as { x: number; y: number; z: number };
    const sceneWithDrop = {
      ...scene,
      faces: [
        ...scene.faces,
        {
          type: "drop-face",
          color: "rgba(201,71,76,0.55)",
          points: [
            { x: cut.x - 5, y: cut.y, z: cut.z + 10 },
            { x: cut.x + 5, y: cut.y, z: cut.z + 10 },
            { x: cut.x + 5, y: cut.y, z: cut.z },
            { x: cut.x - 5, y: cut.y, z: cut.z },
          ],
        },
      ],
    } as KLVisualScene;
    const geometry = buildVisualGeometry(sceneWithDrop);
    assertGeometry(geometry);
    const drop = geometry.meshes.find((mesh) => mesh.key === "drop-face");
    expect(drop).toBeDefined();
    expect(drop!.indices.length).toBeGreaterThan(0);
    expect(drop!.transparent).toBe(true);
    expect(drop!.opacity).toBeCloseTo(0.55, 6);
    expect(drop!.depthWrite).toBe(false);
  });

  it("8 位 #rrggbbaa 颜色的透明面与等价 rgba 有相同透明度", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("bank-30"), createPiece("cliff-15"), createPiece("straight-full")],
    };
    const scene = buildVisualScene(buildLayout(track));
    const cut = scene.cliffCuts[0] as { x: number; y: number; z: number } | undefined;
    expect(cut, "测试赛道应含断崖切线").toBeDefined();
    const facePoints = [
      { x: cut!.x - 5, y: cut!.y, z: cut!.z + 10 },
      { x: cut!.x + 5, y: cut!.y, z: cut!.z + 10 },
      { x: cut!.x + 5, y: cut!.y, z: cut!.z },
      { x: cut!.x - 5, y: cut!.y, z: cut!.z },
    ];
    const geometry = buildVisualGeometry({
      ...scene,
      faces: [...scene.faces, { type: "drop-face", color: "#c9474c8c", points: facePoints }],
    } as KLVisualScene);
    const drop = geometry.meshes.find((mesh) => mesh.key === "drop-face");
    expect(drop).toBeDefined();
    expect(drop!.transparent).toBe(true);
    expect(drop!.opacity).toBeCloseTo(0x8c / 255, 6);
    expect(drop!.depthWrite).toBe(false);
  });

  it("不同 alpha 的 drop-face 分为不同透明网格，不被最后一个面覆盖", () => {
    const points = [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 0, z: 10 },
      { x: 0, y: 0, z: 10 },
    ];
    const geometry = buildVisualGeometry(makeScene({
      faces: [
        { type: "drop-face", color: "rgba(201,71,76,0.25)", points },
        { type: "drop-face", color: "rgba(201,71,76,0.75)", points },
      ],
    }));
    const drops = geometry.meshes.filter((mesh) => mesh.key.startsWith("drop-face"));
    expect(drops).toHaveLength(2);
    const opacities = drops.map((mesh) => mesh.opacity).sort((a, b) => a! - b!);
    expect(opacities[0]).toBeCloseTo(0.25, 6);
    expect(opacities[1]).toBeCloseTo(0.75, 6);
    for (const drop of drops) {
      expect(drop.transparent).toBe(true);
      expect(drop.depthWrite).toBe(false);
      expect(drop.indices.length).toBeGreaterThan(0);
    }
    assertGeometry(geometry);
  });

  it("空场景返回空网格与有限 bounds", () => {
    const geometry = buildVisualGeometry(makeScene());
    expect(geometry.meshes).toHaveLength(0);
    for (const value of Object.values(geometry.bounds)) expect(value).toBe(0);
  });

  it("面中的空点不会中断场景构建", () => {
    const geometry = buildVisualGeometry(makeScene({
      faces: [
        { type: "road", color: "#ffffff", points: [
          { x: 0, y: 0, z: 0 },
          null,
          { x: 100, y: 100, z: 0 },
          { x: 0, y: 100, z: 0 },
        ] } as never,
        { type: "road", color: "#ffffff", points: [
          { x: 200, y: 0, z: 0 },
          { x: 300, y: 0, z: 0 },
          { x: 300, y: 100, z: 0 },
        ] },
      ],
    }));
    assertGeometry(geometry);
    const faces = geometry.meshes.find((mesh) => mesh.key === "faces");
    expect(faces, "损坏点被跳过后仍生成有效网格").toBeDefined();
    // 损坏面的 3 个有效点组成一个三角形，后续有效面再贡献一个三角形。
    expect(faces!.positions.length).toBe(18);
  });

  it("非有限 paintLayer 回退为 0 层，不产生无限 renderOrder", () => {
    const points = [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 10, z: 0 },
    ];
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const scene = makeScene({
        faces: [{ type: "road", color: "#ffffff", paintLayer: bad, points }] as never,
      });
      const geometry = buildVisualGeometry(scene);
      const mesh = geometry.meshes.find((item) => item.key === "faces");
      expect(mesh, `${bad}`).toBeDefined();
      expect(Number.isFinite(mesh!.renderOrder!), `${bad}`).toBe(true);
      expect(Number.isFinite(mesh!.polygonOffsetFactor!), `${bad}`).toBe(true);
      assertGeometry(geometry);
    }
  });

  it("原型链同名面类型按未知类型回退到稳定层级", () => {
    const points = [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 10, z: 0 },
    ];
    for (const type of ["constructor", "__proto__", "toString"]) {
      const geometry = buildVisualGeometry(makeScene({
        faces: [{ type, color: "#ffffff", points }] as never,
      }));
      const mesh = geometry.meshes.find((item) => item.key === "faces-0-" + type);
      expect(mesh, type).toBeDefined();
      expect(mesh!.renderOrder).toBe(3);
      expect(mesh!.polygonOffsetFactor).toBe(-3);
      assertGeometry(geometry);
    }
  });

  it("跳过非有限点、退化面与零长度折线", () => {
    const scene = makeScene({
      ground: [{ x: NaN, y: 0, z: 0 }, { x: Infinity, y: 1, z: 0 }],
      faces: [
        { type: "road", color: "#ff0000", points: [{ x: 0, y: 0, z: 0 }, { x: NaN, y: 1, z: 0 }] },
        {
          type: "drop-face",
          color: "rgba(201,71,76,0.55)",
          points: [
            { x: 0, y: 0, z: 10 },
            { x: 10, y: 0, z: 10 },
            { x: 10, y: 10, z: 0 },
            { x: 0, y: 10, z: 0 },
          ],
        },
      ],
      lines: [
        { type: "rail", color: "#ffffff", points: [{ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 1 }] },
        { type: "seam", color: "#C6C3BD", points: [{ x: 0, y: 0, z: 1 }, { x: 10, y: 0, z: 1 }] },
      ],
      supports: [
        { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: NaN } },
        { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 10 } },
      ],
    });
    const geometry = buildVisualGeometry(scene);
    assertGeometry(geometry);
    expect(geometry.meshes.find((mesh) => mesh.key === "ground")).toBeUndefined();
    expect(geometry.meshes.find((mesh) => mesh.key === "faces")).toBeUndefined();
    expect(geometry.meshes.find((mesh) => mesh.key === "drop-face")).toBeDefined();
    expect(geometry.meshes.find((mesh) => mesh.key === "rail")).toBeDefined();
    expect(geometry.meshes.find((mesh) => mesh.key === "supports")).toBeDefined();
  });
  it("非数组面与线容器不会中断三维网格构建", () => {
    const brokenContainer = new Proxy({}, {
      get: (_target, property) => {
        if (property === "length") return 1;
        throw new TypeError(`unexpected access: ${String(property)}`);
      },
    });
    const scene = makeScene({
      faces: brokenContainer as unknown as KLVisualScene["faces"],
      lines: brokenContainer as unknown as KLVisualScene["lines"],
    });

    expect(() => buildVisualGeometry(scene)).not.toThrow();
    expect(() => buildVisualHighlight(scene, ["piece-1"])).not.toThrow();
    expect(buildVisualGeometry(scene).meshes).toHaveLength(0);
    expect(buildVisualHighlight(scene, ["piece-1"])).toBeNull();
  });
}, 30000);

describe("选中高亮", () => {
  it("空字符串 moduleId 作为合法 uid 时仍能生成高亮网格", () => {
    const scene = makeScene({
      faces: [{
        type: "road",
        color: "#ffffff",
        moduleId: "",
        points: [
          { x: 0, y: 0, z: 0 },
          { x: 100, y: 0, z: 0 },
          { x: 100, y: 100, z: 0 },
          { x: 0, y: 100, z: 0 },
        ],
      }],
    });
    const highlight = buildVisualHighlight(scene, [""]);
    expect(highlight).not.toBeNull();
    expect(highlight!.positions.length).toBe(12);
    expect(highlight!.key).toBe("selection-highlight");
  });
});

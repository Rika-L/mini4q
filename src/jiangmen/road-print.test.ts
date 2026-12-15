import { describe, expect, it, vi } from "vitest";
import { roadPrintFaces, roadPrintLabelsFor, ROAD_PRINT_LABELS } from "./road-print";

describe("路面标注查找", () => {
  it("已知模块取到标注，未知模块返回 undefined", () => {
    for (const key of Object.keys(ROAD_PRINT_LABELS)) expect(roadPrintLabelsFor(key)).toBe(ROAD_PRINT_LABELS[key]);
    expect(roadPrintLabelsFor("not-a-module")).toBeUndefined();
  });

  it("原型链键不会误命中继承成员", () => {
    for (const key of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(roadPrintLabelsFor(key), key).toBeUndefined();
    }
  });
});

describe("路面标注字形生成", () => {
  it("损坏的网格容器按无路印处理而不抛错", () => {
    for (const meshes of [null, undefined, 42, { length: 2 }, [null], [{ left: null, right: [] }]] as never[]) {
      expect(() => roadPrintFaces("local-ab", meshes)).not.toThrow();
      expect(roadPrintFaces("local-ab", meshes)).toEqual([]);
    }
  });

  it("跳过非法的静态字形矩形而不产生 NaN 几何", async () => {
    vi.resetModules();
    vi.doMock("./data/road-print-glyphs.json", () => ({
      default: { A: [[0, 0, 0.4, 0.4], Number.NaN, [0.5, Number.POSITIVE_INFINITY, 1, 1]] },
    }));
    const { roadPrintFaces: loadFaces } = await import("./road-print");
    const meshes = [
      {
        left: [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }],
        right: [{ x: 0, y: 50, z: 0 }, { x: 100, y: 50, z: 0 }],
      },
    ];
    const faces = loadFaces("local-ab", meshes);
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) {
      for (const point of face.points) {
        expect(Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)).toBe(true);
      }
    }
  });

  it("车道网格点数不足时跳过路印而不抛错", () => {
    const meshes = [
      {
        left: [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }],
        right: [{ x: 0, y: 50, z: 0 }, { x: 100, y: 50, z: 0 }],
      },
      {
        left: [{ x: 0, y: 10, z: 0 }],
        right: [{ x: 0, y: 60, z: 0 }],
      },
    ];
    expect(() => roadPrintFaces("local-ab", meshes as never)).not.toThrow();
    for (const face of roadPrintFaces("local-ab", meshes as never)) {
      for (const point of face.points) {
        expect(Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)).toBe(true);
      }
    }
  });
});

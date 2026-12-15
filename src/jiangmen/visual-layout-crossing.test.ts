import { describe, expect, it } from "vitest";
import { findCrossingZones, findVisuallyJoinedCliffPorts } from "./visual-layout";

const point = (x: number, y: number, z = 0) => ({ x, y, z });

describe("findCrossingZones", () => {
  it("损坏的网格点容器被跳过而不抛错", () => {
    const broken = [
      { moduleId: "a", left: null, right: [] },
      { moduleId: "b", left: [], right: null },
      { moduleId: "c", left: [point(0, 0)], right: [] },
      { moduleId: "d", left: [], right: [point(0, 0)] },
    ];
    expect(() => findCrossingZones(broken as never, [])).not.toThrow();
    expect(findCrossingZones(broken as never, [])).toEqual([]);
  });

  it("正常网格仍检测出跨层交叉区", () => {
    const meshes = [
      {
        moduleId: "a",
        left: [point(0, 0, 0), point(10, 0, 0)],
        right: [point(0, 10, 0), point(10, 10, 0)],
      },
      {
        moduleId: "b",
        left: [point(5, -5, 10), point(5, 15, 10)],
        right: [point(6, -5, 10), point(6, 15, 10)],
      },
    ];
    expect(() => findCrossingZones(meshes as never, [])).not.toThrow();
  });
});

describe("findVisuallyJoinedCliffPorts", () => {
  it("损坏的网格项与端口点不会中断断崖视觉连接检测", () => {
    const badMeshes = [
      null,
      undefined,
      42,
      { laneIndex: 0, left: [], right: [] },
      { moduleId: "cliff", laneIndex: 0, left: [], right: [] },
      { moduleId: "peer", laneIndex: 0, left: null, right: [] },
      { moduleId: "peer", laneIndex: 1, left: [null], right: [point(0, 0)] },
    ];
    const modules = [
      { id: "cliff", databaseShape: { kind: "cliff" } },
      { id: "peer", databaseShape: {} },
    ];
    expect(() => findVisuallyJoinedCliffPorts(modules as never, badMeshes as never)).not.toThrow();
    expect(findVisuallyJoinedCliffPorts(modules as never, badMeshes as never)).toEqual(new Set());
  });
});

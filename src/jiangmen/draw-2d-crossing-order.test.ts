import { describe, expect, it } from "vitest";
import { orderCrossingFaces } from "./draw-2d";

describe("orderCrossingFaces", () => {
  it("损坏的面点容器与非有限坐标不中断排序", () => {
    const faces = [
      { moduleId: "upper", points: null as never },
      { moduleId: "upper", points: [{ x: Number.NaN, y: 0 }] },
      { moduleId: "lower", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
    ];
    const crossings = [{ lower: "lower", upper: "upper", minX: -1, maxX: 2, minY: -1, maxY: 2 }];
    expect(() => orderCrossingFaces(faces, crossings)).not.toThrow();
    expect(orderCrossingFaces(faces, crossings)).toHaveLength(3);
  });

  it("正常交叠面仍被上层面重排到下层面之后", () => {
    const faces = [
      { moduleId: "upper", points: [{ x: 0.5, y: 0.5 }] },
      { moduleId: "lower", points: [{ x: 0.5, y: 0.5 }] },
    ];
    const crossings = [{ lower: "lower", upper: "upper", minX: -1, maxX: 2, minY: -1, maxY: 2 }];
    expect(orderCrossingFaces(faces, crossings).map((face) => face.moduleId)).toEqual(["lower", "upper"]);
  });
});

import { describe, expect, it } from "vitest";
import { fitCamera } from "./camera";
import { jiangmenOrigin } from "./jiangmen-2d";

describe("江门 2D 原点偏移", () => {
  it("fitCamera 的中心必须落在画布中心，不能被单位换算重复缩放", () => {
    const size = { width: 361, height: 320 };
    const bounds = { minX: 0, maxX: 360, minY: -29.5, maxY: 29.5 };
    const camera = fitCamera(bounds, size.width, size.height, 10, 1.6);
    const origin = jiangmenOrigin(camera, size);
    const centerX = origin.x + ((bounds.minX + bounds.maxX) / 2) * camera.scale;
    const centerY = origin.y + ((bounds.minY + bounds.maxY) / 2) * camera.scale;
    expect(centerX).toBeCloseTo(size.width / 2, 5);
    expect(centerY).toBeCloseTo(size.height / 2, 5);
  });
});

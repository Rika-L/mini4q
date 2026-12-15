import { describe, expect, it } from "vitest";
import { roadPrintLabelsFor, ROAD_PRINT_LABELS } from "./road-print";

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

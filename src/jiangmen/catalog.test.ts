import { describe, expect, it } from "vitest";
import { catalogIds, getDefinition } from "./catalog";

describe("江门目录查找", () => {
  it("按 id 取到定义，未知 id 返回 undefined", () => {
    for (const id of catalogIds) expect(getDefinition(id), id).toBeDefined();
    expect(getDefinition("not-a-piece")).toBeUndefined();
  });

  it("原型链键不会误命中继承成员", () => {
    for (const key of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(getDefinition(key), key).toBeUndefined();
    }
  });
});

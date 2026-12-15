import { describe, expect, it } from "vitest";
import { extraSelectedUids } from "./selection";

const pieces = [{ uid: "a" }, { uid: "b" }, { uid: "c" }, { uid: "d" }] as never;

describe("extraSelectedUids", () => {
  it("无选区时返回空数组", () => {
    expect(extraSelectedUids(null, pieces, "a")).toEqual([]);
  });

  it("连续区间与额外点去重，并排除主选中", () => {
    expect(extraSelectedUids({ anchor: 0, head: 2, extra: [1, 3, 99] }, pieces, "b")).toEqual(["a", "c", "d"]);
  });

  it("忽略非整数的额外点，避免读取越界模块", () => {
    const selection = { anchor: 0, head: 0, extra: [2, Number.NaN, 1.5, Number.POSITIVE_INFINITY] };
    expect(extraSelectedUids(selection as never, pieces, "a")).toEqual(["c"]);
  });
});

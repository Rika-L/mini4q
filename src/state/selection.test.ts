import { describe, expect, it } from "vitest";
import { clampPieceIndex, extraSelectedUids } from "./selection";

const pieces = [{ uid: "a" }, { uid: "b" }, { uid: "c" }, { uid: "d" }] as never;

describe("clampPieceIndex", () => {
  it("非法与非有限值回退到 0", () => {
    expect(clampPieceIndex(Number.NaN, 4)).toBe(0);
    expect(clampPieceIndex(Number.POSITIVE_INFINITY, 4)).toBe(0);
    expect(clampPieceIndex(Number.NEGATIVE_INFINITY, 4)).toBe(0);
  });

  it("越界值钳制到端点，小数四舍五入", () => {
    expect(clampPieceIndex(-3, 4)).toBe(0);
    expect(clampPieceIndex(99, 4)).toBe(3);
    expect(clampPieceIndex(1.6, 4)).toBe(2);
  });

  it("空列表始终返回 0", () => {
    expect(clampPieceIndex(2, 0)).toBe(0);
  });
});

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

  it("忽略越界的有限额外点，避免读取空模块抛错", () => {
    const selection = { anchor: 0, head: 0, extra: [1, -1, 4, 999] };
    expect(extraSelectedUids(selection as never, pieces, "a")).toEqual(["b"]);
  });

  it("连续区间端点非法或越界时钳制到模块范围，不读取空项", () => {
    expect(extraSelectedUids({ anchor: -50, head: 2.4 }, pieces, null)).toEqual(["a", "b", "c"]);
    expect(extraSelectedUids({ anchor: 1.2, head: 99 }, pieces, null)).toEqual(["b", "c", "d"]);
    expect(extraSelectedUids({ anchor: Number.NaN, head: Number.POSITIVE_INFINITY, extra: [2] }, pieces, "a")).toEqual(["c"]);
  });

  it("反向区间按端点顺序无关处理，与 store 的选中下标口径一致", () => {
    expect(extraSelectedUids({ anchor: 3, head: 1 }, pieces, null)).toEqual(["b", "c", "d"]);
    expect(extraSelectedUids({ anchor: 2, head: -5 }, pieces, "b")).toEqual(["a", "c"]);
    expect(extraSelectedUids({ anchor: 99, head: 1 }, pieces, null)).toEqual(["b", "c", "d"]);
  });

  it("小数选区端点与 clampPieceIndex 的四舍五入口径一致，不让高亮与编辑集合错位", () => {
    expect(extraSelectedUids({ anchor: 0.6, head: 2.4 }, pieces, null)).toEqual(["b", "c"]);
    expect(extraSelectedUids({ anchor: 2.4, head: 0.6 }, pieces, null)).toEqual(["b", "c"]);
  });

  it("损坏的选区容器安全降级，不让编辑操作抛错", () => {
    for (const selection of [42 as never, "all" as never, { anchor: 1, head: 2, extra: "bad" } as never]) {
      expect(() => extraSelectedUids(selection, pieces, null)).not.toThrow();
    }
    expect(extraSelectedUids({ anchor: 1, head: 2, extra: "bad" } as never, pieces, null)).toEqual(["b", "c"]);
    expect(extraSelectedUids({ anchor: 1, head: 2 }, null as never, null)).toEqual([]);
  });

  it("损坏的模块项被跳过，不让 uid 读取抛错", () => {
    const damaged = [pieces[0], null, undefined, { uid: "d" }, 42, "bad"] as never;
    expect(() => extraSelectedUids({ anchor: 0, head: 5, extra: [2, 4] } as never, damaged, "a")).not.toThrow();
    expect(extraSelectedUids({ anchor: 0, head: 5, extra: [2, 4] } as never, damaged, "a")).toEqual(["d"]);
  });
});

import { describe, expect, it } from "vitest";
import { getPieceDef } from "@/core/catalog";
import { categoryLabel, heightLabel, heightRollLabel, lengthLabel, pairingHint, pieceSearchIndex, pieceSearchText, rollLabel, sizeLabel, toneLabel } from "./piece-format";

describe("零件文字格式化", () => {
  it("类别与家族标签", () => {
    expect(categoryLabel("straight")).toBe("直道");
    expect(categoryLabel("corner")).toBe("弯道");
    expect(categoryLabel("challenge")).toBe("难点");
    expect(toneLabel("bank")).toBe("横坡");
  });

  it("原型链键不会误命中继承成员", () => {
    for (const key of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(categoryLabel(key as never), key).toBe("");
      expect(toneLabel(key as never), key).toBe("");
    }
  });

  it("尺寸与长度", () => {
    const def = getPieceDef("straight-full")!;
    expect(sizeLabel(def)).toContain("cm");
    expect(lengthLabel(def)).toMatch(/cm$/);
  });

  it("负数与非有限尺寸长度显示占位符，不出现负厘米文案", () => {
    const make = (w: number, h: number, length: number) => ({ size: { w, h }, length }) as never;
    for (const def of [make(-5, 10, 20), make(5, -10, 20), make(5, 10, -20)]) {
      expect(sizeLabel(def)).not.toMatch(/-/);
      expect(lengthLabel(def)).not.toMatch(/-/);
    }
    expect(sizeLabel(make(Number.NaN, 10, 20))).toBe("—");
    expect(lengthLabel(make(5, 10, Number.POSITIVE_INFINITY))).toBe("—");
  });

  it("高度描述各类型", () => {
    // 昆仑坡道带 97 点精确剖面，归为 profile 类型
    expect(heightLabel(getPieceDef("bank-30")!)).toBe("自定义起伏");
    expect(heightLabel(getPieceDef("cliff-15")!)).toContain("落差");
    expect(heightLabel(getPieceDef("straight-full")!)).toBe("平");
  });

  it("零高差的坡道描述为平", () => {
    expect(heightLabel({ height: { kind: "slope", rise: 0 } } as never)).toBe("平");
    expect(heightLabel({ height: { kind: "slope", rise: 75 } } as never)).toBe("上坡 75 mm");
    expect(heightLabel({ height: { kind: "slope", rise: -75 } } as never)).toBe("下坡 75 mm");
  });

  it("横坡描述", () => {
    expect(rollLabel(getPieceDef("bank-straight-30")!)).toBe("横坡 30°");
    expect(rollLabel(getPieceDef("bank-30")!)).toContain("→");
    expect(rollLabel(getPieceDef("straight-full")!)).toBeNull();
    expect(rollLabel({ roll: { from: Number.NaN, to: 30 } } as never)).toBeNull();
  });

  it("数值横坡里的非有限值不产生 NaN/Infinity 文案", () => {
    expect(rollLabel({ roll: Number.NaN } as never)).toBeNull();
    expect(rollLabel({ roll: Number.POSITIVE_INFINITY } as never)).toBeNull();
    expect(rollLabel({ roll: Number.NEGATIVE_INFINITY } as never)).toBeNull();
  });

  it("损坏的横坡容器返回 null 而不是抛错", () => {
    for (const roll of [null, "bank", [], true] as never[]) {
      expect(rollLabel({ roll } as never)).toBeNull();
    }
  });

  it("高度特征里的非有限数值不产生 NaN 文案", () => {
    for (const height of [
      { kind: "slope", rise: Number.NaN },
      { kind: "hump", height: Number.NaN, peaks: 1 },
      { kind: "wave", amplitude: Number.NaN, cycles: 1 },
      { kind: "drop", height: Number.NaN },
    ] as never[]) {
      expect(heightLabel({ height } as never)).not.toContain("NaN");
    }
  });

  it("高度特征缺失或非对象时降级为自定义起伏而不抛错", () => {
    for (const height of [null, undefined, 42, "flat", []] as never[]) {
      expect(() => heightLabel({ height } as never)).not.toThrow();
      expect(heightLabel({ height } as never)).toBe("自定义起伏");
    }
  });

  it("尺寸与长度里的非有限数值回退占位符", () => {
    expect(sizeLabel({ size: { w: Number.NaN, h: 10 } } as never)).toBe("—");
    expect(lengthLabel({ length: Number.POSITIVE_INFINITY } as never)).toBe("—");
  });

  it("尺寸容器缺失或非对象时降级为占位符而不抛错", () => {
    for (const size of [null, undefined, 42, "big", []]) {
      expect(() => sizeLabel({ size } as never)).not.toThrow();
      expect(sizeLabel({ size } as never)).toBe("—");
    }
  });

  it("高度与横坡合并按分隔符拼接，横坡缺失时只保留高度", () => {
    const withRoll = getPieceDef("bank-straight-30")!;
    expect(heightRollLabel(withRoll, " · ")).toBe(`${heightLabel(withRoll)} · 横坡 30°`);
    expect(heightRollLabel(getPieceDef("straight-full")!, "，")).toBe("平");
  });

  it("坡道提示覆盖全部昆仑坡度模块", () => {
    for (const id of ["bank-20", "bank-30", "bank-45", "bank-60"]) {
      expect(pairingHint(getPieceDef(id)!)).toContain("反接");
    }
    // slope-20 与 ramp-half 同属 20 度坡道家族，也应有反接提示。
    expect(pairingHint({ kunlunId: "slope-20" } as never)).toContain("反接");
  });

  it("有昆仑 id 的坡道优先给反接提示，不重复给横坡配对提示", () => {
    const hint = pairingHint(getPieceDef("bank-30")!);
    expect(hint).toContain("反接");
    expect(hint).not.toContain("横坡引入");
  });

  it("统一搜索文本覆盖名称、id、家族、类别与高度特征", () => {
    const def = getPieceDef("bank-30")!;
    const text = pieceSearchText(def);
    expect(text).toContain(def.name.toLocaleLowerCase());
    expect(text).toContain(def.id.toLocaleLowerCase());
    expect(text).toContain(toneLabel(def.tone));
    expect(text).toContain(categoryLabel(def.category));
    expect(text).toContain(def.category);
    expect(text).toContain(heightLabel(def));
  });
});

describe("pieceSearchIndex", () => {
  it("按 id 索引统一搜索文本，零件库与图鉴口径一致", () => {
    const def = getPieceDef("bank-30")!;
    const index = pieceSearchIndex([def]);
    expect(index.get(def.id)).toBe(pieceSearchText(def));
    expect(index.size).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { categoryLabel, heightLabel, toneLabel } from "@/lib/piece-format";
import { addPieceCommandSearchText, clampActiveIndex, filterPaletteCommands, hoverEnabledIndex, nextEnabledIndex } from "./command-palette-utils";

describe("addPieceCommandSearchText", () => {
  it("覆盖动作名、类别、家族与高度特征关键词", () => {
    const def = getCatalog(5)[0]!;
    const text = addPieceCommandSearchText(def);
    expect(text).toContain(`添加 ${def.name}`.toLocaleLowerCase());
    expect(text).toContain(def.id.toLocaleLowerCase());
    expect(text).toContain(toneLabel(def.tone));
    expect(text).toContain(categoryLabel(def.category));
    expect(text).toContain(heightLabel(def));
    const command = { id: `add-${def.id}`, searchText: text };
    expect(filterPaletteCommands([command], categoryLabel(def.category))).toEqual([command]);
    expect(filterPaletteCommands([command], heightLabel(def))).toEqual([command]);
  });
});

describe("clampActiveIndex", () => {
  it("范围内保持不变", () => {
    expect(clampActiveIndex(0, 5)).toBe(0);
    expect(clampActiveIndex(3, 5)).toBe(3);
    expect(clampActiveIndex(4, 5)).toBe(4);
  });

  it("越界时钳制到末项或 0", () => {
    expect(clampActiveIndex(9, 5)).toBe(4);
    expect(clampActiveIndex(-1, 5)).toBe(0);
    expect(clampActiveIndex(3, 0)).toBe(0);
  });

  it("非有限与小数下标回退为合法整数", () => {
    expect(clampActiveIndex(Number.NaN, 5)).toBe(0);
    expect(clampActiveIndex(Number.POSITIVE_INFINITY, 5)).toBe(0);
    expect(clampActiveIndex(Number.NEGATIVE_INFINITY, 5)).toBe(0);
    expect(clampActiveIndex(2.7, 5)).toBe(2);
  });

  it("非有限或小数长度按整数钳制，避免返回小数下标", () => {
    for (const length of [Number.NaN, Number.POSITIVE_INFINITY, -5, 2.7]) {
      const result = clampActiveIndex(99, length);
      expect(Number.isInteger(result)).toBe(true);
      expect(result).toBeGreaterThanOrEqual(0);
    }
    expect(clampActiveIndex(99, 2.7)).toBe(1);
  });
});

describe("filterPaletteCommands", () => {
  const commands = [
    { id: "disabled", searchText: "保存 图片 save image", disabled: true },
    { id: "enabled", searchText: "保存赛道 save" },
    { id: "searchOnly", searchText: "导出文件 export", searchOnly: true },
    { id: "other", searchText: "撤销 undo" },
  ];

  it("空查询只显示常用可用命令", () => {
    expect(filterPaletteCommands(commands, "").map((command) => command.id)).toEqual(["enabled", "other"]);
  });

  it("空查询且常用命令全禁用时不回退到禁用或搜索专用命令", () => {
    const unavailable = [
      { id: "disabled", searchText: "undo", disabled: true },
      { id: "searchOnly", searchText: "export", searchOnly: true },
    ];
    expect(filterPaletteCommands(unavailable, "")).toEqual([]);
  });

  it("搜索时把首个可用项提到最前", () => {
    expect(filterPaletteCommands(commands, "save").map((command) => command.id)).toEqual(["enabled", "disabled"]);
  });

  it("搜索词大小写与空白不敏感", () => {
    expect(filterPaletteCommands(commands, "  UNDO  ").map((command) => command.id)).toEqual(["other"]);
  });

  it("无匹配时返回空数组", () => {
    expect(filterPaletteCommands(commands, "不存在")).toEqual([]);
  });

  it("非法搜索文本被忽略，不会中断结果过滤", () => {
    const broken = [
      { id: "bad", searchText: 42 },
      { id: "good", searchText: "保存 save" },
      { id: "null", searchText: null },
    ];
    expect(() => filterPaletteCommands(broken as never, "save")).not.toThrow();
    expect(filterPaletteCommands(broken as never, "save").map((command) => command.searchText)).toEqual(["保存 save"]);
  });

  it("损坏的查询按空查询处理，不让命令面板崩溃", () => {
    for (const bad of [null, undefined, 42, {}, { trim: 1 }]) {
      let result: ReturnType<typeof filterPaletteCommands> | undefined;
      expect(() => { result = filterPaletteCommands(commands, bad as never); }).not.toThrow();
      expect(result).toEqual(filterPaletteCommands(commands, ""));
    }
  });

  it("空查询忽略损坏命令项，避免面板渲染读取属性时抛错", () => {
    const commands = [
      null,
      undefined,
      42,
      { id: "usable", searchText: "撤销 undo" },
    ] as never;
    expect(() => filterPaletteCommands(commands, "")).not.toThrow();
    expect(filterPaletteCommands(commands, "")).toEqual([{ id: "usable", searchText: "撤销 undo" }]);
  });

  it("可用项排在 20 个禁用项之后时仍被提到首位，避免回车无效", () => {
    const many: Array<{ id: string; searchText: string; disabled?: boolean }> = [
      ...Array.from({ length: 20 }, (_, index) => ({ id: `disabled-${index}`, searchText: "保存", disabled: true })),
      { id: "usable", searchText: "保存" },
    ];
    const result = filterPaletteCommands(many, "保存");
    expect(result[0].id).toBe("usable");
    expect(result).toHaveLength(20);
  });
});

describe("nextEnabledIndex", () => {
  const items = [
    { id: "a" },
    { id: "b", disabled: true },
    { id: "c" },
    { id: "d", disabled: true },
  ];

  it("跳过禁用项并在两端回绕", () => {
    expect(nextEnabledIndex(0, 1, items)).toBe(2);
    expect(nextEnabledIndex(2, 1, items)).toBe(0);
    expect(nextEnabledIndex(2, -1, items)).toBe(0);
    expect(nextEnabledIndex(0, -1, items)).toBe(2);
  });

  it("旧下标越界时先钳制再移动", () => {
    expect(nextEnabledIndex(99, 1, items)).toBe(0);
    expect(nextEnabledIndex(-1, 1, items)).toBe(2);
  });

  it("列表为空或全部禁用时返回安全下标", () => {
    expect(nextEnabledIndex(3, 1, [])).toBe(0);
    const allDisabled = items.map((item) => ({ ...item, disabled: true }));
    expect(nextEnabledIndex(0, 1, allDisabled)).toBe(0);
  });

  it("非有限步长按向下处理，不依赖 NaN 索引的偶然回绕", () => {
    const mixed = [
      { id: "first", disabled: true },
      { id: "second" },
      { id: "third", disabled: true },
      { id: "fourth" },
    ];
    expect(nextEnabledIndex(0, Number.NaN, mixed)).toBe(1);
    expect(nextEnabledIndex(0, Number.POSITIVE_INFINITY, mixed)).toBe(1);
    expect(nextEnabledIndex(0, Number.NEGATIVE_INFINITY, mixed)).toBe(1);
  });
});

describe("hoverEnabledIndex", () => {
  const items = [
    { label: "可用" },
    { label: "禁用", disabled: true },
  ];

  it("移入禁用项不改变高亮，移入可用项才更新", () => {
    expect(hoverEnabledIndex(0, 1, items)).toBe(0);
    expect(hoverEnabledIndex(1, 0, items)).toBe(0);
    // 键盘高亮恰好落在禁用项时，移入同一个禁用项也不清除它
    expect(hoverEnabledIndex(1, 1, items)).toBe(1);
  });
});

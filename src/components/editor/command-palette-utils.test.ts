import { describe, expect, it } from "vitest";
import { clampActiveIndex, filterPaletteCommands } from "./command-palette-utils";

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

  it("搜索时把首个可用项提到最前", () => {
    expect(filterPaletteCommands(commands, "save").map((command) => command.id)).toEqual(["enabled", "disabled"]);
  });

  it("搜索词大小写与空白不敏感", () => {
    expect(filterPaletteCommands(commands, "  UNDO  ").map((command) => command.id)).toEqual(["other"]);
  });

  it("无匹配时返回空数组", () => {
    expect(filterPaletteCommands(commands, "不存在")).toEqual([]);
  });
});

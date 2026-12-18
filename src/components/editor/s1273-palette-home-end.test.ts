import { describe, expect, it } from "vitest";
import { edgeEnabledIndex } from "./command-palette-utils";

describe("edgeEnabledIndex", () => {
  const items = [{ disabled: true }, { label: "a" }, { disabled: true }, { label: "z" }];

  it("Home/End 跳到首个/末个可用命令，跳过禁用项", () => {
    expect(edgeEnabledIndex(items, "home", 2)).toBe(1);
    expect(edgeEnabledIndex(items, "end", 0)).toBe(3);
  });

  it("全是禁用项时保持当前高亮", () => {
    const disabled = [{ disabled: true }, { disabled: true }];
    expect(edgeEnabledIndex(disabled, "home", 1)).toBe(1);
    expect(edgeEnabledIndex(disabled, "end", 0)).toBe(0);
  });

  it("空容器与损坏容器安全降级", () => {
    for (const bad of [null, undefined, 42, []]) {
      expect(() => edgeEnabledIndex(bad as never, "home", 5)).not.toThrow();
      expect(edgeEnabledIndex(bad as never, "end", 5)).toBe(0);
    }
  });
});

import { describe, expect, it } from "vitest";
import { modalPresenceSelector } from "./modal-presence";

describe("modalPresenceSelector", () => {
  const selector = modalPresenceSelector();

  function includes(part: string): boolean {
    return selector.split(", ").includes(part);
  }

  it("覆盖 Base UI 的 dialog、alertdialog 与 menu 打开态", () => {
    expect(includes('[role="dialog"][data-open]')).toBe(true);
    expect(includes('[role="dialog"][data-state="open"]')).toBe(true);
    expect(includes('[role="alertdialog"][data-open]')).toBe(true);
    expect(includes('[role="menu"]')).toBe(true);
  });

  it("保留导入确认使用的原生 dialog[open]", () => {
    expect(includes("dialog[open]")).toBe(true);
    expect(includes("dialog")).toBe(false);
  });

  it("不把关闭态对话框当成模态", () => {
    expect(selector).not.toContain('data-state="closed"');
    expect(includes('[role="dialog"]')).toBe(false);
  });
});

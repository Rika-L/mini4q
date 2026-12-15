import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./copy-text";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("copyText", () => {
  it("Clipboard API 可用时直接写入", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyText("hello")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hello");
  });

  it("Clipboard API 拒绝时回退到 execCommand", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    const execCommand = vi.fn().mockReturnValue(true);
    const select = vi.fn();
    const remove = vi.fn();
    const focus = vi.fn();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    vi.stubGlobal("document", {
      createElement: () => ({ setAttribute: vi.fn(), select, remove, style: {} }),
      body: { appendChild: vi.fn() },
      activeElement: { focus },
      execCommand,
    });
    expect(await copyText("hello")).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(select).toHaveBeenCalled();
    expect(remove).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });

  it("没有可用复制通道时返回 false", async () => {
    vi.stubGlobal("navigator", {});
    const execCommand = vi.fn(() => { throw new Error("unsupported"); });
    vi.stubGlobal("document", {
      createElement: () => ({ setAttribute: vi.fn(), select: vi.fn(), remove: vi.fn(), style: {} }),
      body: { appendChild: vi.fn() },
      execCommand,
    });
    expect(await copyText("hello")).toBe(false);
  });
});

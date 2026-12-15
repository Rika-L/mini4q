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
    const setSelectionRange = vi.fn();
    const remove = vi.fn();
    const focus = vi.fn();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    vi.stubGlobal("document", {
      createElement: () => ({ setAttribute: vi.fn(), select, setSelectionRange, remove, style: {} }),
      body: { appendChild: vi.fn() },
      activeElement: { focus },
      execCommand,
    });
    expect(await copyText("hello")).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(select).toHaveBeenCalled();
    expect(setSelectionRange).toHaveBeenCalledWith(0, 5);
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

  it("navigator 为 null 或非对象时降级到回退路径而不抛错", async () => {
    const execCommand = vi.fn().mockReturnValue(true);
    vi.stubGlobal("document", {
      createElement: () => ({ setAttribute: vi.fn(), select: vi.fn(), setSelectionRange: vi.fn(), remove: vi.fn(), style: {} }),
      body: { appendChild: vi.fn() },
      execCommand,
    });
    for (const bad of [null, 42, "navigator"]) {
      vi.stubGlobal("navigator", bad);
      await expect(copyText("hello")).resolves.toBe(true);
      expect(execCommand).toHaveBeenCalledWith("copy");
    }
  });

  it("select 抛错时仍移除临时节点并恢复焦点", async () => {
    vi.stubGlobal("navigator", {});
    const remove = vi.fn();
    const focus = vi.fn();
    vi.stubGlobal("document", {
      createElement: () => ({ setAttribute: vi.fn(), select: () => { throw new Error("blocked"); }, remove, style: {} }),
      body: { appendChild: vi.fn() },
      activeElement: { focus },
      execCommand: vi.fn(),
    });
    expect(await copyText("hello")).toBe(false);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("appendChild 抛错时仍清理临时节点并恢复焦点", async () => {
    vi.stubGlobal("navigator", {});
    const remove = vi.fn();
    const focus = vi.fn();
    vi.stubGlobal("document", {
      createElement: () => ({ setAttribute: vi.fn(), select: vi.fn(), remove, style: {} }),
      body: { appendChild: () => { throw new Error("detached"); } },
      activeElement: { focus },
      execCommand: vi.fn(),
    });
    expect(await copyText("hello")).toBe(false);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
  });
});

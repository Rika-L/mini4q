import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./copy-text";

afterEach(() => {
  vi.unstubAllGlobals();
});

function fallbackDom(execCommand = vi.fn().mockReturnValue(true)) {
  const focus = vi.fn();
  vi.stubGlobal("document", {
    createElement: () => ({ setAttribute: vi.fn(), select: vi.fn(), setSelectionRange: vi.fn(), remove: vi.fn(), style: {} }),
    body: { appendChild: vi.fn() },
    activeElement: { focus },
    execCommand,
  });
  return { execCommand, focus };
}

describe("copyText 容忍损坏浏览器能力", () => {
  it("clipboard 属性 getter 抛错时继续走兼容路径", async () => {
    const dom = fallbackDom();
    const hostile = {} as Navigator;
    Object.defineProperty(hostile, "clipboard", {
      get() {
        throw new Error("blocked getter");
      },
    });
    vi.stubGlobal("navigator", hostile);
    await expect(copyText("hello")).resolves.toBe(true);
    expect(dom.execCommand).toHaveBeenCalledWith("copy");
  });

  it("writeText 被解构调用丢失 this 时仍绑定原 clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const clipboard = { marker: 1, writeText() { return writeText(this.marker); } };
    vi.stubGlobal("navigator", { clipboard });
    await expect(copyText("hello")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith(1);
  });

  it("createElement 抛错时仍恢复原焦点", async () => {
    const focus = vi.fn();
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("document", {
      createElement: () => { throw new Error("no dom"); },
      activeElement: { focus },
    });
    await expect(copyText("hello")).resolves.toBe(false);
    expect(focus).toHaveBeenCalledTimes(1);
  });
});

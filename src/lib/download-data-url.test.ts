import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadBlob, downloadDataUrl } from "./download-data-url";

afterEach(() => vi.unstubAllGlobals());

function stubDom() {
  const click = vi.fn();
  const remove = vi.fn();
  const appendChild = vi.fn();
  const link = { click, remove, href: "", download: "" } as unknown as HTMLAnchorElement;
  vi.stubGlobal("document", {
    createElement: () => link,
    body: { appendChild },
  });
  return { click, remove, appendChild, link };
}

describe("download helpers", () => {
  it("data URL 下载会挂载、点击并移除临时链接", () => {
    const dom = stubDom();
    downloadDataUrl("data:image/png;base64,AAA", "shot.png");
    expect(dom.appendChild).toHaveBeenCalledWith(dom.link);
    expect(dom.click).toHaveBeenCalledTimes(1);
    expect(dom.remove).toHaveBeenCalledTimes(1);
  });

  it("data URL 下载即使 click 抛错也会移除临时链接", () => {
    const dom = stubDom();
    dom.click.mockImplementation(() => { throw new Error("blocked"); });
    expect(() => downloadDataUrl("data:image/png;base64,AAA", "shot.png")).toThrow("blocked");
    expect(dom.remove).toHaveBeenCalledTimes(1);
  });

  it("blob 下载即使 click 抛错也会移除链接", () => {
    const dom = stubDom();
    const revoke = vi.fn();
    vi.useFakeTimers();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:test", revokeObjectURL: revoke });
    dom.click.mockImplementation(() => { throw new Error("blocked"); });
    expect(() => downloadBlob(new Blob(["x"]), "track.json")).toThrow("blocked");
    expect(dom.remove).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith("blob:test");
    vi.useRealTimers();
  });

  it("挂载失败时仍调用 remove 清理临时链接", () => {
    const dom = stubDom();
    dom.appendChild.mockImplementation(() => { throw new Error("detached"); });
    expect(() => downloadDataUrl("data:image/png;base64,AAA", "shot.png")).toThrow("detached");
    expect(dom.remove).toHaveBeenCalledTimes(1);
  });

  it("创建链接失败时仍释放 blob object URL，避免内存泄漏", () => {
    const revoke = vi.fn();
    vi.useFakeTimers();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:test", revokeObjectURL: revoke });
    vi.stubGlobal("document", {
      createElement: () => { throw new Error("no dom"); },
    });
    expect(() => downloadBlob(new Blob(["x"]), "track.json")).toThrow("no dom");
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith("blob:test");
    vi.useRealTimers();
  });

  it("损坏的下载地址与文件名被降级为空字符串", () => {
    const dom = stubDom();
    downloadDataUrl(null as never, null as never);
    expect(dom.link.href).toBe("");
    expect(dom.link.download).toBe("");

    vi.useFakeTimers();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:test", revokeObjectURL: vi.fn() });
    dom.link.download = "unset";
    downloadBlob(new Blob(["x"]), 42 as never);
    expect(dom.link.href).toBe("blob:test");
    expect(dom.link.download).toBe("");
    vi.runAllTimers();
    vi.useRealTimers();
  });
});

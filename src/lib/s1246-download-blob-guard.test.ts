import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadBlob } from "./download-data-url";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function stubDom() {
  const click = vi.fn();
  const appendChild = vi.fn();
  vi.stubGlobal("document", {
    createElement: () => ({ click, remove: vi.fn(), href: "", download: "" }),
    body: { appendChild },
  });
  return { click, appendChild };
}

describe("downloadBlob 容忍损坏下载环境", () => {
  it("createObjectURL 抛错时不传播异常且不创建临时链接", () => {
    const dom = stubDom();
    vi.stubGlobal("URL", {
      createObjectURL: () => { throw new Error("blocked"); },
      revokeObjectURL: vi.fn(),
    });
    expect(() => downloadBlob(new Blob(["x"]), "track.json")).not.toThrow();
    expect(dom.appendChild).not.toHaveBeenCalled();
  });

  it("createObjectURL 缺失或返回空串时静默跳过", () => {
    const dom = stubDom();
    vi.stubGlobal("URL", {});
    expect(() => downloadBlob(new Blob(["x"]), "track.json")).not.toThrow();
    vi.stubGlobal("URL", { createObjectURL: () => "", revokeObjectURL: vi.fn() });
    expect(() => downloadBlob(new Blob(["x"]), "track.json")).not.toThrow();
    expect(dom.appendChild).not.toHaveBeenCalled();
  });

  it("损坏 blob 容器不触发 object URL 创建", () => {
    stubDom();
    const createObjectURL = vi.fn(() => "blob:test");
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL: vi.fn() });
    for (const bad of [null, undefined, 42, "blob"]) {
      expect(() => downloadBlob(bad as never, "track.json")).not.toThrow();
    }
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});

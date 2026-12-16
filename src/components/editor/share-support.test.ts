import { describe, expect, it, vi } from "vitest";
import { canShareFiles, shouldDownloadAfterShareError } from "./share-support";

const file = new File(["x"], "track.png", { type: "image/png" });

describe("canShareFiles", () => {
  it("能力探测容器缺失或非法时返回 false，不让保存流程抛错", () => {
    for (const bad of [null, undefined, 42, "navigator"]) {
      expect(() => canShareFiles(bad as never, file)).not.toThrow();
      expect(canShareFiles(bad as never, file)).toBe(false);
    }
  });

  const share = () => undefined;

  it("缺少 share 或 canShare 时返回 false", () => {
    expect(canShareFiles({}, file)).toBe(false);
    expect(canShareFiles({ share }, file)).toBe(false);
    expect(canShareFiles({ canShare: () => true }, file)).toBe(false);
  });

  it("canShare 返回 true 时可用", () => {
    expect(canShareFiles({ share, canShare: () => true }, file)).toBe(true);
    expect(canShareFiles({ share, canShare: () => false }, file)).toBe(false);
  });

  it("canShare 抛异常时吞掉并退化到不可用", () => {
    const canShare = vi.fn(() => { throw new Error("WebView 不支持能力探测"); });
    expect(canShareFiles({ share, canShare }, file)).toBe(false);
    expect(canShare).toHaveBeenCalledOnce();
  });

  it("读取 share/canShare 属性抛异常时退化为不可用", () => {
    const broken = Object.defineProperties({}, {
      share: { get: () => { throw new Error("WebView 能力探测失败"); } },
    });
    expect(() => canShareFiles(broken as never, file)).not.toThrow();
    expect(canShareFiles(broken as never, file)).toBe(false);

    const brokenCanShare = Object.defineProperties(
      { share },
      { canShare: { get: () => { throw new Error("WebView 能力探测失败"); } } },
    );
    expect(() => canShareFiles(brokenCanShare as never, file)).not.toThrow();
    expect(canShareFiles(brokenCanShare as never, file)).toBe(false);
  });
});

describe("shouldDownloadAfterShareError", () => {
  it("用户取消分享时不重复下载", () => {
    expect(shouldDownloadAfterShareError(new DOMException("cancelled", "AbortError"))).toBe(false);
  });

  it("WebView 跨平台抛出的 AbortError 即使不是 DOMException 实例也不重复下载", () => {
    const plain = { name: "AbortError", message: "用户取消分享" };
    expect(shouldDownloadAfterShareError(plain)).toBe(false);
    expect(shouldDownloadAfterShareError({ name: "AbortError" })).toBe(false);
  });

  it("其它分享失败仍需下载兜底", () => {
    expect(shouldDownloadAfterShareError(new Error("share failed"))).toBe(true);
    expect(shouldDownloadAfterShareError(new DOMException("invalid", "NotAllowedError"))).toBe(true);
    expect(shouldDownloadAfterShareError("unknown failure")).toBe(true);
  });
});

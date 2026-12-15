import { describe, expect, it, vi } from "vitest";
import { canShareFiles } from "./share-support";

const file = new File(["x"], "track.png", { type: "image/png" });

describe("canShareFiles", () => {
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
});

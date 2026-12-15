import { describe, expect, it, vi } from "vitest";
import { prefersReducedMotion, REDUCED_MOTION_QUERY } from "./reduced-motion";

describe("prefersReducedMotion", () => {
  it("无 matchMedia（内嵌 WebView / SSR）时返回 false，不抛异常", () => {
    expect(prefersReducedMotion(undefined)).toBe(false);
    expect(prefersReducedMotion({})).toBe(false);
    expect(prefersReducedMotion({ matchMedia: undefined })).toBe(false);
  });

  it("matchMedia 抛异常时降级为 false，不中断入场动画 effect", () => {
    expect(prefersReducedMotion({ matchMedia: () => { throw new Error("blocked"); } })).toBe(false);
  });

  it("按共享查询读取偏好，只有 matches 为 true 才减少动态", () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    expect(prefersReducedMotion({ matchMedia })).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith(REDUCED_MOTION_QUERY);
    expect(prefersReducedMotion({ matchMedia: () => ({ matches: false }) })).toBe(false);
  });
});

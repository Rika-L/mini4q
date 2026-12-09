import { describe, expect, it } from "vitest";
import { getRenderer, RENDERERS } from ".";

describe("渲染器注册表", () => {
  it("默认使用昆仑渲染器", () => {
    expect(getRenderer(undefined).id).toBe("kunlun");
    expect(RENDERERS.kunlun.capabilities.freeView).toBe(true);
  });

  it("两个渲染器都提供 2D 与 Canvas 绘制入口", () => {
    for (const renderer of Object.values(RENDERERS)) {
      expect(typeof renderer.draw2D).toBe("function");
      expect(typeof renderer.canvas.prepare).toBe("function");
      expect(typeof renderer.canvas.draw).toBe("function");
    }
  });
});

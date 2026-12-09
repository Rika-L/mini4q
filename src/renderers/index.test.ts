import { describe, expect, it } from "vitest";
import { getRenderer, RENDERERS } from ".";

describe("渲染器注册表", () => {
  it("默认使用江门四驱联盟渲染器", () => {
    expect(getRenderer(undefined).id).toBe("jiangmen");
    expect(RENDERERS.jiangmen.capabilities.freeView).toBe(true);
    expect(RENDERERS.jiangmen.label).toBe("江门四驱联盟");
  });

  it("渲染器提供 2D 与 Canvas 绘制入口", () => {
    for (const renderer of Object.values(RENDERERS)) {
      expect(typeof renderer.draw2D).toBe("function");
      expect(typeof renderer.canvas.prepare).toBe("function");
      expect(typeof renderer.canvas.draw).toBe("function");
    }
  });
});

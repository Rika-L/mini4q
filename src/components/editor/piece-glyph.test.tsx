import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PieceDef } from "@/core/model/types";
import { PieceGlyph } from "./piece-glyph";

function fallbackDef(path: PieceDef["path"]): PieceDef {
  return {
    id: "no-mapping-test-piece",
    name: "测试",
    category: "straight",
    size: { w: 10, h: 10 },
    length: 10,
    lapLength: 0.1,
    source: "spec",
    path,
    height: { kind: "flat" },
    tone: "base",
  };
}

describe("PieceGlyph 兼容画法", () => {
  it("损坏的贝塞尔控制点不会让零件库缩略图抛错", () => {
    const def = fallbackDef({ kind: "bezier", out: null as never, turn: 30 });
    expect(() => renderToStaticMarkup(PieceGlyph({ def }))).not.toThrow();
    const html = renderToStaticMarkup(PieceGlyph({ def }));
    expect(html).toContain("<svg");
    expect(html).not.toContain("NaN");
  });

  it("损坏的横坡定义不会让零件库缩略图抛错或产生 NaN 坐标", () => {
    for (const roll of [null, undefined, 42, "roll", {}, { from: null, to: Number.NaN }]) {
      const def = { ...fallbackDef({ kind: "line", length: 10 }), roll } as never;
      let html = "";
      expect(() => { html = renderToStaticMarkup(PieceGlyph({ def })); }).not.toThrow();
      expect(html).toContain("<svg");
      expect(html).not.toContain("NaN");
    }
  });

  it("缺失的家族色与高度定义按安全的默认值绘制兼容缩略图", () => {
    const malformed = [
      { tone: undefined, height: undefined },
      { tone: 42, height: null },
      { tone: "unknown", height: {} },
      { tone: "constructor", height: {} },
      { tone: "__proto__", height: {} },
    ];
    for (const patch of malformed) {
      const def = { ...fallbackDef({ kind: "line", length: 10 }), ...patch } as never;
      let html = "";
      expect(() => { html = renderToStaticMarkup(PieceGlyph({ def })); }).not.toThrow();
      expect(html).toContain("<svg");
      expect(html).not.toContain("undefined");
      expect(html).not.toContain("NaN");
    }
  });

  it("损坏的弯道角度不会让兼容缩略图产生 NaN 坐标", () => {
    for (const angle of [Number.NaN, Number.POSITIVE_INFINITY, 400]) {
      const def = fallbackDef({ kind: "arc", angle } as never);
      let html = "";
      expect(() => { html = renderToStaticMarkup(PieceGlyph({ def })); }).not.toThrow();
      expect(html).toContain("<svg");
      expect(html).not.toContain("NaN");
    }
  });

  it("skips malformed path definitions without crashing the fallback glyph", () => {
    for (const path of [null, undefined, 42, "line", {}]) {
      const def = { ...fallbackDef({ kind: "line", length: 10 }), path } as never;
      let html = "";
      expect(() => { html = renderToStaticMarkup(PieceGlyph({ def })); }).not.toThrow();
      expect(html).toContain("<svg");
      expect(html).not.toContain("NaN");
    }
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PieceDef } from "@/core/model/types";
import { PieceGlyph } from "./piece-glyph";

const base: PieceDef = {
  id: "no-mapping-test-piece",
  name: "测试",
  category: "straight",
  size: { w: 10, h: 10 },
  length: 10,
  lapLength: 0.1,
  source: "spec",
  path: { kind: "line", length: 10 },
  height: { kind: "flat" },
  tone: "base",
};

function bankEnds(roll: number | { from: number; to: number }): string[] {
  const html = renderToStaticMarkup(PieceGlyph({ def: { ...base, roll } }));
  return [...html.matchAll(/<line x1="(?:6|38)"[^>]*y2="([\d.-]+)"/g)].map((match) => match[1]!);
}

describe("PieceGlyph 兼容画法横坡方向", () => {
  it("正负横坡画出相反方向，缩略图能区分抬高的是哪一侧", () => {
    // y 越小越高：正横坡抬高左端，负横坡压低左端，取绝对值会让两者画成一样。
    expect(bankEnds(30)).toEqual(["23.5", "23.5"]);
    expect(bankEnds(-30)).toEqual(["28.5", "28.5"]);
  });

  it("渐变横坡的两端按各自角度绘制，方向不会被绝对值抹平", () => {
    expect(bankEnds({ from: 30, to: -30 })).toEqual(["23.5", "28.5"]);
  });
});

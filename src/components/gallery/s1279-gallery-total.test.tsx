import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PieceDef } from "@/core/model/types";
import { getCatalog } from "@/core/catalog";
import { ModelGallery } from "./model-gallery";

describe("图鉴结果总数一致性", () => {
  it("正常目录的显示总数等于零件数", () => {
    const defs = getCatalog(5);
    const html = renderToStaticMarkup(createElement(ModelGallery, { defs }));
    expect(html).toContain(`显示 ${defs.length} / ${defs.length} 个零件`);
  });

  it("损坏项不计入可浏览总数，避免显示 N / M 分母虚高", () => {
    const defs = [getCatalog(5)[0]!, null, 42, { id: "bad" }] as PieceDef[];
    const html = renderToStaticMarkup(createElement(ModelGallery, { defs }));
    expect(html).not.toContain("显示 1 / 4 个零件");
    expect(html).toContain("显示 1 / 1 个零件");
  });
});

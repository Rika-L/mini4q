import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ModelGallery } from "./model-gallery";
import { galleryFilterButtons } from "./gallery-filter-labels";
import type { PieceDef } from "@/core/model/types";

describe("galleryFilterButtons", () => {
  it("为筛选按钮生成带数量的无障碍名称，钳制损坏计数", () => {
    const buttons = galleryFilterButtons({ all: 12, straight: 7.9, corner: Number.NaN, challenge: -1 });
    expect(buttons.map((item) => item.accessibleName)).toEqual([
      "全部筛选，12 个零件",
      "直道筛选，7 个零件",
      "弯道筛选，0 个零件",
      "难点筛选，0 个零件",
    ]);
  });
});

describe("ModelGallery 筛选按钮可访问性", () => {
  it("每个按钮都有可读的 aria-label 且保留按下态", () => {
    const html = renderToStaticMarkup(createElement(ModelGallery, { defs: [] as PieceDef[] }));
    expect(html).toContain('aria-label="全部筛选，0 个零件"');
    expect(html).toContain('aria-label="直道筛选，0 个零件"');
    expect(html).toContain('aria-pressed="true"');
  });
});

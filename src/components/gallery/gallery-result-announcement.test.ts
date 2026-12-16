import { describe, expect, it } from "vitest";
import { galleryResultAnnouncement } from "./gallery-result-announcement";

describe("galleryResultAnnouncement", () => {
  it("汇总当前筛选结果与图鉴总数", () => {
    expect(galleryResultAnnouncement(7, 42)).toBe("显示 7 / 42 个零件");
  });

  it("无结果时给出可操作的说明", () => {
    expect(galleryResultAnnouncement(0, 42)).toBe("显示 0 / 42 个零件，没有匹配的零件");
  });

  it("小数计数取整并把大于总数的显示数钳到总数", () => {
    expect(galleryResultAnnouncement(7.8, 42.9)).toBe("显示 7 / 42 个零件");
    expect(galleryResultAnnouncement(99, 42)).toBe("显示 42 / 42 个零件");
  });

  it("损坏的计数回退为 0，不宣布 NaN", () => {
    for (const count of [Number.NaN, Number.POSITIVE_INFINITY, undefined, null, "7"]) {
      const text = galleryResultAnnouncement(count as never, 42);
      expect(text).not.toContain("NaN");
      expect(text).toContain("显示 0 / 42 个零件");
    }
  });
});

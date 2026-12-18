import { describe, expect, it } from "vitest";
import type { SavedTrackMeta } from "@/storage/repository";
import { quickLoadTrack } from "./saved-track-quick-load";

const items = [
  { id: "1", name: "星轨杯", updatedAt: "2026-01-01T00:00:00Z" },
  { id: "2", name: "霓虹回廊", updatedAt: "2026-01-02T00:00:00Z" },
] as SavedTrackMeta[];

describe("quickLoadTrack", () => {
  it("唯一命中时返回该赛道，可直接回车载入", () => {
    expect(quickLoadTrack([items[1]!], "霓虹")?.id).toBe("2");
  });

  it("空查询、多命中与无命中都不返回，不猜测目标", () => {
    expect(quickLoadTrack(items, "")).toBeNull();
    expect(quickLoadTrack(items, "  ")).toBeNull();
    expect(quickLoadTrack(items, "不存在的赛道")).toBeNull();
  });

  it("损坏容器与坏项安全降级", () => {
    for (const bad of [null, undefined, 42, {}, [null, 42]]) {
      expect(() => quickLoadTrack(bad as never, "x")).not.toThrow();
      expect(quickLoadTrack(bad as never, "x")).toBeNull();
    }
  });
});

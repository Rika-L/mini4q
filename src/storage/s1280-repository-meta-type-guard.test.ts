import { describe, expect, it } from "vitest";
import { createTrack } from "@/core/model/factory";
import { MemoryTrackRepository } from "./memory-repository";
import { toTrackMeta } from "./local-repository";

describe("S1280 赛道摘要过滤损坏元数据", () => {
  it("IndexedDB 记录的非字符串缩略图不进入摘要", () => {
    const rows = [
      { id: "text", name: "文本", updatedAt: "2026-12-01T00:00:00Z", thumbnail: 42 },
      { id: "object", name: "对象", updatedAt: "2026-12-01T00:00:00Z", thumbnail: {} },
      { id: "ok", name: "有效", updatedAt: "2026-12-01T00:00:00Z", thumbnail: "data:img" },
    ];
    expect(toTrackMeta(rows)).toEqual([
      { id: "text", name: "文本", updatedAt: "2026-12-01T00:00:00Z" },
      { id: "object", name: "对象", updatedAt: "2026-12-01T00:00:00Z" },
      { id: "ok", name: "有效", updatedAt: "2026-12-01T00:00:00Z", thumbnail: "data:img" },
    ]);
  });

  it("内存仓储跳过缺少字符串名称或时间的条目并忽略损坏缩略图", async () => {
    const repo = new MemoryTrackRepository();
    const base = createTrack({ name: "有效" });
    await repo.save(base, "data:image/png;base64,AAA");
    await repo.save({ ...base, id: "bad-name", name: 42 } as never);
    await repo.save({ ...base, id: "bad-time", updatedAt: null } as never);
    await repo.save({ ...base, id: "bad-thumb" }, 42 as never);

    const listed = await repo.list();
    expect(listed.map((item) => item.id)).toEqual([base.id, "bad-thumb"]);
    expect(listed[0]?.thumbnail).toBe("data:image/png;base64,AAA");
    expect(listed[1]).toEqual({
      id: "bad-thumb",
      name: "有效",
      updatedAt: base.updatedAt,
    });
  });
});

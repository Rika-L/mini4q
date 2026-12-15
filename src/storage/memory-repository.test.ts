import { beforeEach, describe, expect, it } from "vitest";
import { createTrack } from "@/core/model/factory";
import { trackSchema } from "@/core/model/schema";
import { insertPiece } from "@/core/edit";
import { MemoryTrackRepository } from "./memory-repository";

const repo = new MemoryTrackRepository();

async function named(name: string, day: number) {
  const base = createTrack({ name });
  return { ...base, updatedAt: `2026-12-${String(day).padStart(2, "0")}T08:00:00.000Z` };
}

describe("内存存储", () => {
  beforeEach(async () => {
    for (const item of await repo.list()) await repo.remove(item.id);
    await repo.clearDraft();
  });

  it("保存后可以读取，按更新时间从新到旧列出", async () => {
    const older = await named("旧赛道", 1);
    const newer = await named("新赛道", 2);
    await repo.save(older, "data:image/png;base64,AAA");
    await repo.save(newer);
    expect(await repo.get(newer.id)).toEqual(newer);
    expect((await repo.list()).map((item) => item.name)).toEqual(["新赛道", "旧赛道"]);
    expect((await repo.list())[1].thumbnail).toBe("data:image/png;base64,AAA");
  });

  it("同一个赛道再次保存会覆盖", async () => {
    const track = await named("原名", 1);
    await repo.save(track);
    await repo.save({ ...track, name: "新名" });
    expect(await repo.list()).toHaveLength(1);
    expect((await repo.get(track.id))?.name).toBe("新名");
  });

  it("删除后不再列出", async () => {
    const track = await named("待删除", 1);
    await repo.save(track);
    await repo.remove(track.id);
    expect(await repo.list()).toHaveLength(0);
  });

  it("草稿可以保存、读取和清除", async () => {
    expect(await repo.getDraft()).toBeUndefined();
    const track = insertPiece(await named("草稿", 1), "wave")!.track;
    await repo.saveDraft(track);
    expect(await repo.getDraft()).toEqual(track);
    await repo.clearDraft();
    expect(await repo.getDraft()).toBeUndefined();
  });

  it("保存的赛道能通过数据校验", async () => {
    const track = insertPiece(await named("校验", 1), "corner-90", null, { autoTurn: true })!.track;
    await repo.save(track);
    expect(trackSchema.parse(await repo.get(track.id))).toEqual(track);
  });

  it("保存损坏的赛道条目时忽略而不污染列表", async () => {
    const good = await named("有效", 4);
    await repo.save(good);
    for (const bad of [null, undefined, 42, {}, { id: 5 }]) {
      await expect(repo.save(bad as never)).resolves.toBeUndefined();
    }
    expect((await repo.list()).map((item) => item.id)).toEqual([good.id]);
  });
});

describe("保存时保留缩略图", () => {
  beforeEach(async () => {
    for (const item of await repo.list()) await repo.remove(item.id);
    await repo.clearDraft();
  });

  it("只更新赛道内容时不清空已有缩略图（重命名场景）", async () => {
    const track = await named("带缩略图", 3);
    const thumb = "data:image/png;base64,THUMB";
    await repo.save(track, thumb);
    // 重命名时只传 track，不传 thumbnail
    await repo.save({ ...track, name: "改名后" });
    expect((await repo.list())[0]?.thumbnail).toBe(thumb);
  });
});

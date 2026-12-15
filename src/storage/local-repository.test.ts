import { afterEach, describe, expect, it, vi } from "vitest";
import { createTrack } from "@/core/model/factory";
import { getRepository, LocalTrackRepository, setRepository, toTrackMeta } from "./local-repository";

afterEach(() => {
  setRepository(undefined);
  vi.unstubAllGlobals();
});

describe("IndexedDB 不可用时的降级", () => {
  it("浏览器里没有 indexedDB 时退回内存仓储，保存与草稿仍可读写", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("indexedDB", undefined);

    const repository = getRepository();
    const track = createTrack();
    await repository.save(track);

    expect(await repository.get(track.id)).toEqual(track);
    expect((await repository.list()).map((item) => item.id)).toEqual([track.id]);
    await repository.saveDraft(track);
    expect(await repository.getDraft()).toEqual(track);
    await repository.clearDraft();
    expect(await repository.getDraft()).toBeUndefined();
  });

  it("直接构造的 LocalTrackRepository 在无 IndexedDB 时写入抛错而非静默成功", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const repository = new LocalTrackRepository();

    await expect(repository.save(createTrack())).rejects.toThrow(/IndexedDB 不可用/);
    await expect(repository.saveDraft(createTrack())).rejects.toThrow(/IndexedDB 不可用/);
    await expect(repository.clearDraft()).rejects.toThrow(/IndexedDB 不可用/);
  });
});

describe("赛道记录转摘要", () => {
  it("损坏的记录被忽略，保留其余有效摘要", () => {
    const good = { id: "ok", name: "赛道", updatedAt: "2026-12-01T00:00:00Z", thumbnail: "data:img" };
    const rows = [null, undefined, good, 42, { id: "bad" }, "text"] as never[];
    expect(() => toTrackMeta(rows)).not.toThrow();
    expect(toTrackMeta(rows)).toEqual([{ id: "ok", name: "赛道", updatedAt: "2026-12-01T00:00:00Z", thumbnail: "data:img" }]);
  });
});

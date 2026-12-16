import { describe, expect, it, vi } from "vitest";
import { createTrack } from "@/core/model/factory";
import { hasDraftChanges, importTrackFile, isDraftAlreadySaved, stripUtf8Bom } from "./use-track-persistence";

describe("stripUtf8Bom", () => {
  it("去掉开头的 BOM", () => {
    expect(stripUtf8Bom("\uFEFF{\"a\":1}")).toBe('{"a":1}');
  });

  it("没有 BOM 时原样返回", () => {
    expect(stripUtf8Bom('{"a":1}')).toBe('{"a":1}');
  });

  it("不处理正文中的零宽字符", () => {
    expect(stripUtf8Bom('{"a":"\uFEFF值"}')).toBe('{"a":"\uFEFF值"}');
  });

  it("只去掉开头的一个 BOM", () => {
    expect(stripUtf8Bom("\uFEFF\uFEFF{}")).toBe("\uFEFF{}");
  });
});

describe("isDraftAlreadySaved", () => {
  const saved = createTrack({ name: "T" });

  it("id / name / updatedAt 都一致才认定草稿已经保存", () => {
    expect(isDraftAlreadySaved({ ...saved }, saved)).toBe(true);
  });

  it("仅 updatedAt 一致但名称不同（改名草稿）不算已保存", () => {
    expect(isDraftAlreadySaved({ ...saved, name: "T2" }, saved)).toBe(false);
  });

  it("id 不同不算已保存", () => {
    expect(isDraftAlreadySaved({ ...saved, id: "other" }, saved)).toBe(false);
  });

  it("updatedAt 不同不算已保存", () => {
    expect(isDraftAlreadySaved({ ...saved, updatedAt: "2026-12-11T00:00:00.000Z" }, saved)).toBe(false);
  });
});

describe("hasDraftChanges", () => {
  const current = createTrack({ name: "新建赛道" });

  it("只有一块模块的草稿也算变化，需要恢复", () => {
    const draft = { ...current, pieces: [{ uid: "u1", defId: "start", turn: 0, flip: false }] };
    expect(hasDraftChanges(draft, current)).toBe(true);
  });

  it("仅改名的草稿也算变化", () => {
    expect(hasDraftChanges({ ...current, name: "改名后" }, current)).toBe(true);
  });

  it("id 不同的草稿算变化", () => {
    expect(hasDraftChanges({ ...current, id: "other" }, current)).toBe(true);
  });

  it("同一 id、同一名称的空草稿跳过，即使时间戳不同", () => {
    const empty = { ...current, pieces: [], updatedAt: "2026-12-11T00:00:00.000Z" };
    expect(hasDraftChanges(empty, current)).toBe(false);
  });

  it("内容完全相同的草稿不恢复", () => {
    expect(hasDraftChanges({ ...current }, current)).toBe(false);
  });

  it("模块名称不变但形状不同的草稿需要恢复，即使 id、时间戳和模块数都相同", () => {
    const saved = {
      ...current,
      pieces: [{ uid: "u1", defId: "start", turn: 0, flip: false }],
    };
    const draft = {
      ...saved,
      pieces: [{ uid: "u1", defId: "corner-90", turn: 15, flip: true }],
    };
    expect(hasDraftChanges(draft, saved)).toBe(true);
  });

  it("仅时间戳不同但内容相同的草稿不恢复", () => {
    const saved = {
      ...current,
      pieces: [
        { uid: "u1", defId: "start", turn: 15, flip: true, reverse: true, autoTurn: true },
        { uid: "u2", defId: "corner-90", turn: -15, flip: false, free: { x: 10, y: 20, heading: 30 } },
      ],
    };
    const draft = { ...saved, updatedAt: "2026-12-11T00:00:00.000Z" };
    expect(hasDraftChanges(draft, saved)).toBe(false);
  });

  it("草稿的模块容器损坏时不抛错，也不把坏草稿当成可恢复内容", () => {
    for (const pieces of [null, undefined, 42, { length: 1 }]) {
      const draft = { ...current, pieces } as never;
      expect(() => hasDraftChanges(draft, current)).not.toThrow();
      expect(hasDraftChanges(draft, current)).toBe(false);
    }
  });

  it("草稿中的单个坏模块项不抛错，且被视为有变化需要恢复", () => {
    const good = { uid: "u1", defId: "start", turn: 0, flip: false };
    const good2 = { uid: "u2", defId: "straight-full", turn: 0, flip: false };
    const withCurrent = { ...current, pieces: [good, good2] };
    for (const bad of [null, undefined, 42, "piece"]) {
      const draft = { ...withCurrent, pieces: [good, bad] } as never;
      expect(() => hasDraftChanges(draft, withCurrent)).not.toThrow();
      expect(hasDraftChanges(draft, withCurrent)).toBe(true);
    }
  });

  it("当前赛道的模块容器损坏时不抛错，草稿仍被视为可恢复", () => {
    const draft = { ...current, pieces: [{ uid: "u1", defId: "start", turn: 0, flip: false }] };
    for (const pieces of [null, undefined, 42, { length: 1 }]) {
      const broken = { ...current, pieces } as never;
      expect(() => hasDraftChanges(draft, broken)).not.toThrow();
      expect(hasDraftChanges(draft, broken)).toBe(true);
    }
  });
});

describe("importTrackFile", () => {
  it("文件大小非有限时拒绝导入，不绕过 5 MB 上限", async () => {
    const read = vi.fn(() => Promise.resolve("{}"));
    for (const size of [Number.NaN, Number.POSITIVE_INFINITY, undefined, null]) {
      const badFile = { size, text: read } as unknown as File;
      await expect(importTrackFile(badFile)).rejects.toThrow("文件过大");
    }
    expect(read).not.toHaveBeenCalled();
  });

  it("文本读取失败时抛出可读错误，而非泄漏原始异常", async () => {
    const badFile = { size: 10, text: () => Promise.reject(new DOMException("read failed")) } as unknown as File;
    await expect(importTrackFile(badFile)).rejects.toThrow("文件读取失败，请重试");
  });

  it("读取成功时仍按 JSON 内容正常导入", async () => {
    const track = createTrack({ name: "导入测试" });
    const file = { size: 100, text: vi.fn(() => Promise.resolve(JSON.stringify(track))) } as unknown as File;
    const imported = await importTrackFile(file);
    expect(file.text).toHaveBeenCalledOnce();
    expect(imported.name).toBe(track.name);
    expect(imported.id).not.toBe(track.id);
  });
});

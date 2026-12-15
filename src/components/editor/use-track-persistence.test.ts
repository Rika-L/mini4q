import { describe, expect, it } from "vitest";
import { createTrack } from "@/core/model/factory";
import { hasDraftChanges, isDraftAlreadySaved, stripUtf8Bom } from "./use-track-persistence";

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
});

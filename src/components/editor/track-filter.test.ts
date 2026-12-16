import { describe, expect, it } from "vitest";
import type { SavedTrackMeta } from "@/storage/repository";
import { filterSavedTracks } from "./track-filter";

const items: SavedTrackMeta[] = [
  { id: "1", name: "霓虹回廊", updatedAt: "2026-01-01T00:00:00Z" },
  { id: "2", name: "星轨 Speedway", updatedAt: "2026-01-02T00:00:00Z" },
  { id: "3", name: "沙漠赛道", updatedAt: "2026-01-03T00:00:00Z" },
];

describe("filterSavedTracks", () => {
  it("空查询返回原数组", () => {
    expect(filterSavedTracks(items, "  ")).toBe(items);
  });

  it("按名称子串匹配且大小写不敏感", () => {
    expect(filterSavedTracks(items, "speedway").map((item) => item.id)).toEqual(["2"]);
    expect(filterSavedTracks(items, "SPEED").map((item) => item.id)).toEqual(["2"]);
  });

  it("中文名称匹配，无结果返回空数组", () => {
    expect(filterSavedTracks(items, "赛道").map((item) => item.id)).toEqual(["3"]);
    expect(filterSavedTracks(items, "不存在")).toEqual([]);
  });

  it("按保存日期匹配赛道", () => {
    expect(filterSavedTracks(items, "2026-01-02").map((item) => item.id)).toEqual(["2"]);
    expect(filterSavedTracks(items, "2026/01/03").map((item) => item.id)).toEqual(["3"]);
    expect(filterSavedTracks(items, "01/03").map((item) => item.id)).toEqual(["3"]);
  });

  it("日期按本地时间口径，与列表显示一致", () => {
    const localTrack: SavedTrackMeta = { id: "4", name: "本地日期", updatedAt: "2026-01-04T00:30:00" };
    expect(filterSavedTracks([localTrack], "2026-01-04").map((item) => item.id)).toEqual(["4"]);
    expect(filterSavedTracks([localTrack], "01/04").map((item) => item.id)).toEqual(["4"]);
  });

  it("列表上显示的完整本地时间可以直接作为搜索词", () => {
    const localTrack: SavedTrackMeta = { id: "4", name: "本地日期", updatedAt: "2026-01-04T00:30:00" };
    expect(filterSavedTracks([localTrack], "01-04 00:30").map((item) => item.id)).toEqual(["4"]);
  });

  it("损坏记录的非字符串名称与时间戳不会让搜索抛错", () => {
    const damaged = [
      { id: "null-name", name: null, updatedAt: "2026-01-05T00:30:00" },
      { id: "numeric-time", name: "数字时间", updatedAt: 123456 },
      { id: "both-bad", name: undefined, updatedAt: null },
    ] as unknown as SavedTrackMeta[];
    expect(() => filterSavedTracks(damaged, "2026-01-05")).not.toThrow();
    expect(filterSavedTracks(damaged, "2026-01-05").map((item) => item.id)).toEqual(["null-name"]);
    expect(filterSavedTracks(damaged, "数字时间").map((item) => item.id)).toEqual(["numeric-time"]);
  });

  it("损坏记录里的空项不会让搜索抛错，也不会匹配出幽灵结果", () => {
    const damaged = [null, undefined, { id: "ok", name: "正常", updatedAt: "2026-01-06T00:30:00" }] as unknown as SavedTrackMeta[];
    expect(() => filterSavedTracks(damaged, "正常")).not.toThrow();
    expect(filterSavedTracks(damaged, "正常").map((item) => item.id)).toEqual(["ok"]);
  });

  it("空查询也过滤掉损坏记录，避免列表渲染到空项", () => {
    const damaged = [null, undefined, { id: "ok", name: "正常", updatedAt: "2026-01-06T00:30:00" }] as unknown as SavedTrackMeta[];
    expect(() => filterSavedTracks(damaged, "")).not.toThrow();
    expect(filterSavedTracks(damaged, "  ").map((item) => item.id)).toEqual(["ok"]);
  });

  it("赛道列表或查询容器损坏时按空结果与空查询处理，不让搜索抛错", () => {
    for (const bad of [null, undefined, 42, "items"]) {
      let result: SavedTrackMeta[] | undefined;
      expect(() => { result = filterSavedTracks(bad as never, "赛道"); }).not.toThrow();
      expect(result).toEqual([]);
    }
    for (const bad of [null, undefined, 42, {}]) {
      expect(() => filterSavedTracks(items, bad as never)).not.toThrow();
      expect(filterSavedTracks(items, bad as never)).toBe(items);
    }
  });
});

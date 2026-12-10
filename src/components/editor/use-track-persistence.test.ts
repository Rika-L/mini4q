import { describe, expect, it } from "vitest";
import { createTrack } from "@/core/model/factory";
import { isDraftAlreadySaved } from "./use-track-persistence";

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

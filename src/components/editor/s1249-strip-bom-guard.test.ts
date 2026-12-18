import { describe, expect, it, vi } from "vitest";
import { createTrack } from "@/core/model/factory";
import { importTrackFile, stripUtf8Bom } from "./use-track-persistence";

describe("stripUtf8Bom 容忍损坏文本", () => {
  it("非字符串输入返回空串而不是抛 TypeError", () => {
    for (const bad of [null, undefined, 42, {}, ["{}"]]) {
      expect(() => stripUtf8Bom(bad as never)).not.toThrow();
      expect(stripUtf8Bom(bad as never)).toBe("");
    }
  });

  it("合法字符串行为不变", () => {
    expect(stripUtf8Bom("\uFEFF{}")).toBe("{}");
    expect(stripUtf8Bom("{}")).toBe("{}");
  });
});

describe("importTrackFile 损坏文本负载", () => {
  it("File.text 返回非字符串时抛出可读的 JSON 错误", async () => {
    for (const payload of [null, 42, {}]) {
      const file = { size: 10, text: vi.fn(() => Promise.resolve(payload)) } as unknown as File;
      await expect(importTrackFile(file)).rejects.toThrow("文件不是有效的 JSON");
    }
  });

  it("合法的赛道 JSON 仍能导入", async () => {
    const track = createTrack({ name: "导入测试" });
    const file = { size: 100, text: () => Promise.resolve(JSON.stringify(track)) } as unknown as File;
    await expect(importTrackFile(file)).resolves.toMatchObject({ name: track.name });
  });
});

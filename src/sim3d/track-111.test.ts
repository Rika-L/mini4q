import { describe, expect, it } from "vitest";
import { trackSchema } from "@/core/model/schema";
import track111 from "./fixtures/track-111.json";

describe("111 默认赛道", () => {
  it("使用用户指定的基线刷新测试赛道", () => {
    const track = trackSchema.parse(track111);
    expect(track.id).toBe("67e64721-bc8c-4f31-880f-479c906ef512");
    expect(track.name).toBe("基线刷新测试");
    expect(track.rails).toBe(5);
    expect(track.pieces).toHaveLength(32);
    expect(track.pieces.some((piece) => piece.defId === "rainbow-changer")).toBe(true);
    expect(track.pieces.some((piece) => piece.defId === "start-120")).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { pairingHint } from "./piece-format";

describe("pairingHint 容忍损坏零件定义", () => {
  it("损坏容器与非法 kunlunId 不再抛错或误命中坡道提示", () => {
    for (const damaged of [null, undefined, 42, "slope-20", true, { kunlunId: {} }, { kunlunId: 20 }]) {
      expect(() => pairingHint(damaged as never)).not.toThrow();
      expect(pairingHint(damaged as never)).toBeNull();
    }
  });

  it("合法坡道与横坡定义仍给出原有提示", () => {
    expect(pairingHint({ kunlunId: "ramp-half" } as never)).toContain("反接");
    expect(pairingHint({ kunlunId: "slope-45" } as never)).toContain("反接");
    expect(pairingHint({ roll: { from: 0, to: 20 } } as never)).toContain("横坡引入段");
  });
});

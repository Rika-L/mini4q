import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "../model/factory";
import { buildLayout } from "./layout";

function rectangle() {
  const side = [createPiece("corner-90"), createPiece("straight-full"), createPiece("straight-full")];
  return { ...createTrack(), pieces: [createPiece("start"),createPiece("straight-full"),createPiece("straight-half"),...side,...side,...side,createPiece("corner-90")] };
}

describe("R60 理想口径", () => {
  it("90°弯端口位移精确 60cm", () => {
    const p = buildLayout({ ...createTrack(), pieces:[createPiece("corner-90")] }).pieces[0]!;
    expect(p.exit.x).toBeCloseTo(60, 6);
    expect(p.exit.y).toBeCloseTo(60, 6);
  });
  it("标准矩形闭环零误差", () => {
    const { closure } = buildLayout(rectangle());
    expect(closure.closed).toBe(true);
    expect(closure.offset).toBeLessThan(1e-6);
  });
});

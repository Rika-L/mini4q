import { describe, expect, it } from "vitest";
import { getCatalog } from "../catalog";
import { createPiece, createTrack } from "../model/factory";
import type { Piece, Track } from "../model/types";
import { buildLayout, TRACK_WIDTH } from "./layout";
import { samplePiece } from "./sample";
import { snapFreePose } from "./snap";

/** 逐件验证吸附：目录里每个零件的入口与出口都要能精确接到目标端口 */
type Spec = { id: string } & Partial<Omit<Piece, "uid" | "defId">>;

function track(...specs: Spec[]): Track {
  const base = createTrack();
  return { ...base, pieces: specs.map(({ id, ...rest }) => createPiece(id, rest)) };
}

const width = TRACK_WIDTH[5];
const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps);

describe("全零件端口吸附", () => {
  for (const def of getCatalog(5)) {
    it(`${def.id}：入口吸附到起点出口`, () => {
      const layout = buildLayout(track({ id: "start" }, { id: def.id, free: { x: 1000, y: 1000, heading: 0 } }));
      const target = layout.pieces[0]!.exit;
      const entry = { x: target.x + 4, y: target.y + 2, heading: target.heading + 5, z: 0, roll: 0 };
      const exit = samplePiece(def, entry, false, width).exit;
      const result = snapFreePose(layout, { index: 1, turn: 0, entry, exit });
      expect(result.target).toMatchObject({ index: 0, end: "entry" });

      const after = buildLayout(track({ id: "start" }, { id: def.id, free: result.pose })).pieces[1]!;
      near(after.entry.x, target.x);
      near(after.entry.y, target.y);
      near(after.entry.heading, target.heading);
    });

    it(`${def.id}：出口吸附到同朝向的端口`, () => {
      // 目标端口的朝向与模块出口一致，否则超过 SNAP_HEADING 时不应吸附
      const heading = 5;
      const base = samplePiece(def, { x: 0, y: 0, heading, z: 0, roll: 0 }, false, width);
      const targetHeading = base.exit.heading;
      const layout = buildLayout(
        track(
          { id: "start" },
          { id: "straight-full", free: { x: 500, y: 500, heading: targetHeading } },
          { id: def.id, free: { x: 1000, y: 1000, heading } },
        ),
      );
      const target = layout.pieces[1]!.entry;
      const entry = {
        ...base.entry,
        x: target.x - (base.exit.x - base.entry.x) + 3,
        y: target.y - (base.exit.y - base.entry.y) + 2,
      };
      const exit = samplePiece(def, entry, false, width).exit;
      const result = snapFreePose(layout, { index: 2, turn: 0, entry, exit });
      expect(result.target).toMatchObject({ index: 1, end: "exit" });

      const after = buildLayout(
        track(
          { id: "start" },
          { id: "straight-full", free: { x: 500, y: 500, heading: targetHeading } },
          { id: def.id, free: result.pose },
        ),
      ).pieces[2]!;
      near(after.exit.x, target.x);
      near(after.exit.y, target.y);
      near(after.exit.heading, target.heading);
    });
  }
});

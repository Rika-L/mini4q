import { createId } from "./model/factory";
import { trackSchema } from "./model/schema";
import type { Piece, Track } from "./model/types";
import { normalizeAngle } from "./geom/math";

/** 内置赛道：从用户提供的测试赛道 JSON 转换而来。 */

const demoTrack: Track = trackSchema.parse({
  "version": 1,
  "id": "demo-test-track",
  "name": "测试赛道",
  "rails": 5,
  "createdAt": "2026-12-11T00:00:00.000Z",
  "updatedAt": "2026-12-11T00:00:00.000Z",
  "pieces": [
    {
      "uid": "demo-test-track-0",
      "defId": "start-120",
      "turn": -90,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1375,
        "y": -565,
        "heading": 0
      }
    },
    {
      "uid": "demo-test-track-1",
      "defId": "straight-full",
      "turn": 0,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1375,
        "y": -445,
        "heading": -90
      }
    },
    {
      "uid": "demo-test-track-2",
      "defId": "straight-full",
      "turn": 0,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1375,
        "y": -325,
        "heading": -90
      }
    },
    {
      "uid": "demo-test-track-3",
      "defId": "straight-full",
      "turn": 0,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1375,
        "y": -205,
        "heading": -90
      }
    },
    {
      "uid": "demo-test-track-4",
      "defId": "straight-half",
      "turn": 0,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1375,
        "y": -145,
        "heading": -90
      }
    },
    {
      "uid": "demo-test-track-5",
      "defId": "bank-45",
      "turn": 0,
      "flip": false,
      "reverse": true,
      "autoTurn": false,
      "free": {
        "x": -1375,
        "y": -85,
        "heading": -90
      }
    },
    {
      "uid": "demo-test-track-6",
      "defId": "bank-corner-45",
      "turn": 180,
      "flip": true,
      "reverse": false,
      "autoTurn": false,
      "free": {
        "x": -1375,
        "y": -85,
        "heading": -90
      }
    },
    {
      "uid": "demo-test-track-7",
      "defId": "bank-corner-45",
      "turn": 90,
      "flip": false,
      "reverse": false,
      "autoTurn": false,
      "free": {
        "x": -1135,
        "y": -85,
        "heading": 0
      }
    },
    {
      "uid": "demo-test-track-8",
      "defId": "corner-90",
      "turn": -90,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1135,
        "y": -145,
        "heading": 0
      }
    },
    {
      "uid": "demo-test-track-9",
      "defId": "straight-half",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-10",
      "defId": "corner-90",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-11",
      "defId": "corner-90",
      "turn": -90,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -955,
        "y": -625,
        "heading": 0
      }
    },
    {
      "uid": "demo-test-track-12",
      "defId": "corner-90",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-13",
      "defId": "start-120",
      "turn": 0,
      "flip": true,
      "autoTurn": false,
    },
    {
      "uid": "demo-test-track-14",
      "defId": "mantou",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-15",
      "defId": "straight-half",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-16",
      "defId": "saddle-9",
      "turn": 0,
      "flip": false,
      "reverse": true,
      "autoTurn": false,
    },
    {
      "uid": "demo-test-track-17",
      "defId": "straight-full",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-18",
      "defId": "straight-half",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-19",
      "defId": "rainbow-changer",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-20",
      "defId": "corner-90",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-21",
      "defId": "corner-90",
      "turn": 0,
      "flip": true,
      "autoTurn": false,
    },
    {
      "uid": "demo-test-track-22",
      "defId": "corner-90",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-23",
      "defId": "straight-half",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-24",
      "defId": "corner-90",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-25",
      "defId": "start-120",
      "turn": 0,
      "flip": true,
      "autoTurn": false,
    },
    {
      "uid": "demo-test-track-26",
      "defId": "straight-half",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-27",
      "defId": "corner-90",
      "turn": 0,
      "flip": false,
      "autoTurn": false,
    },
    {
      "uid": "demo-test-track-28",
      "defId": "corner-digital",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-29",
      "defId": "small-ab",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-30",
      "defId": "small-ab",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-31",
      "defId": "straight-full",
      "turn": 0,
      "flip": false,
    },
    {
      "uid": "demo-test-track-32",
      "defId": "corner-digital",
      "turn": 0,
      "flip": false,
      "autoTurn": true,
    },
    {
      "uid": "demo-test-track-33",
      "defId": "start-120",
      "turn": 0,
      "flip": true,
      "autoTurn": false,
    },
    {
      "uid": "demo-test-track-34",
      "defId": "corner-90",
      "turn": 0,
      "flip": true,
      "autoTurn": false,
    },
    {
      "uid": "demo-test-track-35",
      "defId": "straight-full",
      "turn": 0,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -955,
        "y": -625,
        "heading": 90
      }
    },
    {
      "uid": "demo-test-track-36",
      "defId": "saddle-9",
      "turn": 0,
      "flip": false,
      "reverse": true,
      "autoTurn": false,
      "free": {
        "x": -955,
        "y": -505,
        "heading": 90
      }
    },
    {
      "uid": "demo-test-track-37",
      "defId": "start-120",
      "turn": 180,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -955,
        "y": -385,
        "heading": -90
      }
    },
    {
      "uid": "demo-test-track-38",
      "defId": "bank-45",
      "turn": -90,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1135,
        "y": -145,
        "heading": 180
      }
    },
    {
      "uid": "demo-test-track-39",
      "defId": "straight-full",
      "turn": 90,
      "flip": false,
      "autoTurn": false,
      "free": {
        "x": -1195,
        "y": -25,
        "heading": 90
      }
    }
  ],
  "competition": "内置测试赛道",
});

export const BUILTIN_TRACKS: readonly Track[] = Object.freeze([demoTrack]);

/** 按 UTF-16 码元上限截断，但不切断 emoji 的代理对，避免留下非法孤立代理。 */
function truncateName(text: string, limit: number): string {
  let cut = text.slice(0, limit);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut;
}

export function copyBuiltinTrack(track: Track): Track {
  const now = new Date().toISOString();
  const pieces: Piece[] = new Array(track.pieces.length);
  for (let index = 0; index < track.pieces.length; index++) {
    const source = track.pieces[index]!;
    const free = source.free
      ? {
          x: Number.isFinite(source.free.x) ? source.free.x : 0,
          y: Number.isFinite(source.free.y) ? source.free.y : 0,
          heading: normalizeAngle(source.free.heading),
        }
      : undefined;
    pieces[index] = {
      ...source,
      uid: createId(),
      turn: Number.isFinite(source.turn) ? source.turn : 0,
      flip: source.flip === true,
      reverse: source.reverse === true,
      autoTurn: source.autoTurn === true,
      free,
    };
  }
  // 赛道名上限 40 字符；副本后缀必须完整保留，超长模板先截断基名。
  const suffix = "（副本）";
  const name = typeof track.name === "string" ? track.name : "";
  const baseName = truncateName(name, Math.max(1, 40 - suffix.length));
  return trackSchema.parse({
    ...track,
    id: createId(),
    name: `${baseName}${suffix}`,
    createdAt: now,
    updatedAt: now,
    pieces,
  });
}

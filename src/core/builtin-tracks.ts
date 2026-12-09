import { createId } from "./model/factory";
import { trackSchema } from "./model/schema";
import type { Piece, Track } from "./model/types";

/** 内置原创赛道：合计覆盖全部 38 个难点模块。 */

const original_neon_orbit: Track = trackSchema.parse({
  "version": 1,
  "id": "original-neon-orbit",
  "name": "星轨杯 · 霓虹回廊",
  "rails": 5,
  "createdAt": "2026-12-09T09:11:18.750Z",
  "updatedAt": "2026-12-09T09:11:18.750Z",
  "pieces": [
    {
      "uid": "original-neon-orbit-0",
      "defId": "start",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-1",
      "defId": "corner-digital",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-2",
      "defId": "small-ab",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-3",
      "defId": "bank-20",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-neon-orbit-4",
      "defId": "bank-corner-20",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-5",
      "defId": "bank-30",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-6",
      "defId": "bank-corner-30",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-7",
      "defId": "wave",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-8",
      "defId": "bank-corner-45",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-9",
      "defId": "saddle-9",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-10",
      "defId": "bank-straight-20",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-11",
      "defId": "bank-corner-60",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-12",
      "defId": "mountain-waterfall",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-13",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-neon-orbit-14",
      "defId": "cliff-15",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-neon-orbit-15",
      "defId": "cliff-30",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-neon-orbit-16",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-17",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-18",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-neon-orbit-19",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-20",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-neon-orbit-21",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-22",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-23",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-24",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-neon-orbit-25",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-26",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-27",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-28",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-29",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-30",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-31",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-32",
      "defId": "straight-half",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-33",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-neon-orbit-34",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-35",
      "defId": "straight-half",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-36",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    }
  ],
  "competition": "原创赛事 · 星轨杯",
  "prototypeImage": "/builtin-tracks/original-neon-orbit.png"
});

const original_spiral_labyrinth: Track = trackSchema.parse({
  "version": 1,
  "id": "original-spiral-labyrinth",
  "name": "幻影杯 · 螺旋迷宫",
  "rails": 5,
  "createdAt": "2026-12-09T09:11:18.955Z",
  "updatedAt": "2026-12-09T09:11:18.955Z",
  "pieces": [
    {
      "uid": "original-spiral-labyrinth-0",
      "defId": "start",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-1",
      "defId": "overpass-changer",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-2",
      "defId": "twist-cw-up",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-3",
      "defId": "big-ab",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-4",
      "defId": "twist-cw-down",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-5",
      "defId": "lightning",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-6",
      "defId": "xl-saddle",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-7",
      "defId": "twist-ccw-up",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-8",
      "defId": "mountain",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-9",
      "defId": "twist-ccw-down",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-10",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-11",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-12",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-13",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-14",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-15",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-16",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-17",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-spiral-labyrinth-18",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-19",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-spiral-labyrinth-20",
      "defId": "bank-45",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-spiral-labyrinth-21",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-22",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-23",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-spiral-labyrinth-24",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-25",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-spiral-labyrinth-26",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-27",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-28",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-29",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-spiral-labyrinth-30",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-31",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-32",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-33",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-spiral-labyrinth-34",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-35",
      "defId": "bank-60",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-36",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-spiral-labyrinth-37",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-38",
      "defId": "bank-straight-30",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-39",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    }
  ],
  "competition": "原创赛事 · 幻影杯",
  "prototypeImage": "/builtin-tracks/original-spiral-labyrinth.png"
});

const original_canyon_echo: Track = trackSchema.parse({
  "version": 1,
  "id": "original-canyon-echo",
  "name": "峡谷杯 · 千折回响",
  "rails": 5,
  "createdAt": "2026-12-09T09:11:19.230Z",
  "updatedAt": "2026-12-09T09:11:19.230Z",
  "pieces": [
    {
      "uid": "original-canyon-echo-0",
      "defId": "start",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-1",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-2",
      "defId": "lightning-dragon-changer",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-3",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-4",
      "defId": "gourd",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-5",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-6",
      "defId": "saddle-11",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-7",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-8",
      "defId": "dragonback",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-9",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-10",
      "defId": "stereo-wave",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-11",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-12",
      "defId": "mantou",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-13",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-14",
      "defId": "cliff-ground",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-canyon-echo-15",
      "defId": "stereo-wave-1-3",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-16",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-17",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-18",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-19",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-20",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-21",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-22",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-23",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-24",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-25",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-26",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-27",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-28",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-29",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-30",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-31",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-32",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-33",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-34",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-35",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-36",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-canyon-echo-37",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-38",
      "defId": "bank-straight-45",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-39",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-40",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-41",
      "defId": "straight-half",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-42",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    }
  ],
  "competition": "原创赛事 · 峡谷杯",
  "prototypeImage": "/builtin-tracks/original-canyon-echo.png"
});

const original_cloud_summit: Track = trackSchema.parse({
  "version": 1,
  "id": "original-cloud-summit",
  "name": "巅峰杯 · 云端阶梯",
  "rails": 5,
  "createdAt": "2026-12-09T09:11:19.389Z",
  "updatedAt": "2026-12-09T09:11:19.389Z",
  "pieces": [
    {
      "uid": "original-cloud-summit-0",
      "defId": "start",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-1",
      "defId": "bank-straight-60",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-cloud-summit-2",
      "defId": "rainbow-changer",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-3",
      "defId": "straight-half",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-4",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-5",
      "defId": "s-slope",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-cloud-summit-6",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-7",
      "defId": "cliff-30",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-cloud-summit-8",
      "defId": "straight-half",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-9",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-10",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-11",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-cloud-summit-12",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-13",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-cloud-summit-14",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-15",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-cloud-summit-16",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-17",
      "defId": "straight-half",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-18",
      "defId": "corner-90",
      "turn": 0,
      "flip": true
    },
    {
      "uid": "original-cloud-summit-19",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-20",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-21",
      "defId": "straight-full",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-22",
      "defId": "rainbow-changer",
      "turn": 0,
      "flip": false
    }
  ],
  "competition": "原创赛事 · 巅峰杯",
  "prototypeImage": "/builtin-tracks/original-cloud-summit.png"
});

export const BUILTIN_TRACKS: readonly Track[] = Object.freeze([
  original_neon_orbit,
  original_spiral_labyrinth,
  original_canyon_echo,
  original_cloud_summit,
]);

export function copyBuiltinTrack(track: Track): Track {
  const now = new Date().toISOString();
  const pieces: Piece[] = track.pieces.map((piece) => ({ ...piece, uid: createId() }));
  return trackSchema.parse({
    ...track,
    id: createId(),
    name: `${track.name}（副本）`,
    createdAt: now,
    updatedAt: now,
    pieces,
  });
}
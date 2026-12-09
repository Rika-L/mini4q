import { createId } from "./model/factory";
import { trackSchema } from "./model/schema";
import type { Piece, Track } from "./model/types";

/** 内置原创赛道：四条赛道平面闭合、无重叠，覆盖绝大多数难点模块；断崖、彩虹桥等极特殊几何未纳入。 */

const original_neon_orbit: Track = trackSchema.parse({
  "version": 1,
  "id": "original-neon-orbit",
  "name": "星轨杯 · 霓虹回廊",
  "rails": 5,
  "createdAt": "2026-12-09T09:22:33.518Z",
  "updatedAt": "2026-12-09T09:22:33.518Z",
  "pieces": [
    {
      "uid": "original-neon-orbit-0",
      "defId": "start",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-1",
      "defId": "small-ab",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-2",
      "defId": "wave",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-3",
      "defId": "saddle-9",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-neon-orbit-4",
      "defId": "corner-digital",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-5",
      "defId": "bank-45",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-neon-orbit-6",
      "defId": "bank-30",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-neon-orbit-7",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-8",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-9",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-10",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-11",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-12",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-13",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-14",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-15",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-16",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-17",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-18",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-19",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-20",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-21",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-22",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-23",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-24",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-25",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-26",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-27",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-28",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-29",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-30",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-31",
      "defId": "bank-corner-20",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-32",
      "defId": "mountain",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-33",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-34",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-35",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-36",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-37",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-38",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-39",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-40",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-41",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-42",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-43",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-44",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-45",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-46",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-47",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-48",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-49",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-50",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-51",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-52",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-53",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-54",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-55",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-56",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-57",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-58",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-59",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-60",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-61",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-62",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-63",
      "defId": "bank-corner-30",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-64",
      "defId": "bank-straight-20",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-neon-orbit-65",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-66",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-67",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-68",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-69",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-70",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-71",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-72",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-73",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-74",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-75",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-76",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-77",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-78",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-79",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-80",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-81",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-82",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-83",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-84",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-85",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-86",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-87",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-88",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-89",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-90",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-91",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-92",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-93",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-94",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-neon-orbit-95",
      "defId": "twist-cw-up",
      "turn": 0,
      "flip": false,
      "reverse": false
    }
  ],
  "prototypeImage": "/builtin-tracks/original-neon-orbit.png",
  "competition": "原创赛事 · 星轨杯"
});

const original_spiral_labyrinth: Track = trackSchema.parse({
  "version": 1,
  "id": "original-spiral-labyrinth",
  "name": "幻影杯 · 螺旋迷宫",
  "rails": 5,
  "createdAt": "2026-12-09T09:22:34.164Z",
  "updatedAt": "2026-12-09T09:22:34.164Z",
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
      "defId": "big-ab",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-3",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-4",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-5",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-6",
      "defId": "bank-corner-45",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-7",
      "defId": "bank-20",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-spiral-labyrinth-8",
      "defId": "bank-60",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-spiral-labyrinth-9",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-10",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-11",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-12",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-13",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-14",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-15",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-16",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-17",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-18",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-19",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-20",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-21",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-22",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-23",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-24",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-25",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-26",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-27",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-28",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-29",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-30",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-31",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-32",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-33",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-34",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-35",
      "defId": "bank-corner-60",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-36",
      "defId": "lightning",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-37",
      "defId": "mountain-waterfall",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-spiral-labyrinth-38",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-39",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-40",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-41",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-42",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-43",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-44",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-45",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-46",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-47",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-48",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-49",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-50",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-51",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-52",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-53",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-54",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-55",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-56",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-57",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-58",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-59",
      "defId": "twist-ccw-up",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-60",
      "defId": "bank-straight-30",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-spiral-labyrinth-61",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-62",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-63",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-64",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-65",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-66",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-67",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-68",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-69",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-70",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-71",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-72",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-73",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-74",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-75",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-76",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-77",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-78",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-79",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-80",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-81",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-82",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-83",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-84",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-85",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-86",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-87",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-88",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-89",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-spiral-labyrinth-90",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    }
  ],
  "prototypeImage": "/builtin-tracks/original-spiral-labyrinth.png",
  "competition": "原创赛事 · 幻影杯"
});

const original_canyon_echo: Track = trackSchema.parse({
  "version": 1,
  "id": "original-canyon-echo",
  "name": "峡谷杯 · 千折回响",
  "rails": 5,
  "createdAt": "2026-12-09T09:22:34.642Z",
  "updatedAt": "2026-12-09T09:22:34.642Z",
  "pieces": [
    {
      "uid": "original-canyon-echo-0",
      "defId": "start",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-1",
      "defId": "lightning-dragon-changer",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-2",
      "defId": "gourd",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-3",
      "defId": "twist-cw-down",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-4",
      "defId": "saddle-11",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-5",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-6",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-7",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-8",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-9",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-10",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-11",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-12",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-13",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-14",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-15",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-16",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-17",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-18",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-19",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-20",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-21",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-22",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-23",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-24",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-25",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-26",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-27",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-28",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-29",
      "defId": "twist-ccw-down",
      "turn": 0,
      "flip": true,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-30",
      "defId": "dragonback",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-31",
      "defId": "stereo-wave",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-32",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-33",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-34",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-35",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-36",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-37",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-38",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-39",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-40",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-41",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-42",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-43",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-44",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-45",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-46",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-47",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-48",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-49",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-50",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-51",
      "defId": "mantou",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-52",
      "defId": "stereo-wave-1-3",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-53",
      "defId": "bank-straight-45",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-canyon-echo-54",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-55",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-56",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-57",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-58",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-59",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-60",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-61",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-62",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-63",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-64",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-65",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-66",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-67",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-canyon-echo-68",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    }
  ],
  "prototypeImage": "/builtin-tracks/original-canyon-echo.png",
  "competition": "原创赛事 · 峡谷杯"
});

const original_cloud_summit: Track = trackSchema.parse({
  "version": 1,
  "id": "original-cloud-summit",
  "name": "巅峰杯 · 云端阶梯",
  "rails": 5,
  "createdAt": "2026-12-09T09:22:35.108Z",
  "updatedAt": "2026-12-09T09:22:35.108Z",
  "pieces": [
    {
      "uid": "original-cloud-summit-0",
      "defId": "start",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-1",
      "defId": "s-slope",
      "turn": 0,
      "flip": false,
      "reverse": true
    },
    {
      "uid": "original-cloud-summit-2",
      "defId": "xl-saddle",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-cloud-summit-3",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-4",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-5",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-6",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-7",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-8",
      "defId": "straight-100",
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
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-11",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-12",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-13",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-14",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-15",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-16",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-17",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-18",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-19",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-20",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-21",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-22",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-23",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-24",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-25",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-26",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-27",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-28",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-29",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-30",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-31",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-32",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-33",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-34",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-35",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-36",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-37",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-38",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-39",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-40",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-41",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-42",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-43",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-44",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-45",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-46",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-47",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-48",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-49",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-50",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-51",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-52",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-53",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-54",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-55",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-56",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-57",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-58",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-59",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-60",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-61",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-62",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-63",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-64",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-65",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-66",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-67",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-68",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-69",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-70",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-71",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-72",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-73",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-74",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-75",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-76",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-77",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-78",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-79",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-80",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-81",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-82",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-83",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-84",
      "defId": "bank-straight-60",
      "turn": 0,
      "flip": false,
      "reverse": false
    },
    {
      "uid": "original-cloud-summit-85",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-86",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-87",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-88",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-89",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-90",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-91",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-92",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-93",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-94",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-95",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-96",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-97",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-98",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-99",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-100",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-101",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-102",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-103",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-104",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-105",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-106",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-107",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-108",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-109",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-110",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-111",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-112",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-113",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-114",
      "defId": "straight-100",
      "turn": 0,
      "flip": false
    },
    {
      "uid": "original-cloud-summit-115",
      "defId": "corner-90",
      "turn": 0,
      "flip": false
    }
  ],
  "prototypeImage": "/builtin-tracks/original-cloud-summit.png",
  "competition": "原创赛事 · 巅峰杯"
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
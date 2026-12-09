import { createId } from "./model/factory";
import { trackSchema } from "./model/schema";
import type { Piece, Track } from "./model/types";

/**
 * 内置原创赛道：不再依赖官方参考图，直接按多段折线与折返结构设计的复杂赛道。
 * 每条赛道都拥有独立方向序列、长度与难点分布，并保证平面与高度闭合。
 */
const original_neon_orbit: Track = trackSchema.parse({
  version: 1,
  id: "original-neon-orbit",
  name: "星轨杯 · 霓虹回廊",
  competition: "原创赛事 · 星轨杯",
  prototypeImage: "/builtin-tracks/original-neon-orbit.png",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "original-neon-orbit-0",
      defId: "start",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-1",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-2",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-3",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-4",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-5",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-6",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-7",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-8",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-9",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-10",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-11",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-12",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-13",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-14",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-15",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-16",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-17",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-18",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-19",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-20",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-21",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-22",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-23",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-24",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-25",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-26",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-27",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-28",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-29",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-neon-orbit-30",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-31",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-32",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-33",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-34",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-neon-orbit-35",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
  ],
});

const original_spiral_labyrinth: Track = trackSchema.parse({
  version: 1,
  id: "original-spiral-labyrinth",
  name: "幻影杯 · 螺旋迷宫",
  competition: "原创赛事 · 幻影杯",
  prototypeImage: "/builtin-tracks/original-spiral-labyrinth.png",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "original-spiral-labyrinth-0",
      defId: "start",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-1",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-2",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-3",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-4",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-5",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-6",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-7",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-8",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-9",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-10",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-11",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-12",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-13",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-14",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-15",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-16",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-17",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-18",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-19",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-20",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-21",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-22",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-23",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-24",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-25",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-26",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-27",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-28",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-29",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-30",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-31",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-32",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-spiral-labyrinth-33",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-34",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-35",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-36",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-37",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-spiral-labyrinth-38",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
  ],
});

const original_canyon_echo: Track = trackSchema.parse({
  version: 1,
  id: "original-canyon-echo",
  name: "峡谷杯 · 千折回响",
  competition: "原创赛事 · 峡谷杯",
  prototypeImage: "/builtin-tracks/original-canyon-echo.png",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "original-canyon-echo-0",
      defId: "start",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-1",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-2",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-3",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-4",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-5",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-6",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-7",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-8",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-9",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-10",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-11",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-12",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-13",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-14",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-15",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-16",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-17",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-18",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-19",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-20",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-21",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-22",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-23",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-24",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-25",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-26",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-27",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-28",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-29",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-30",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-31",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-32",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-33",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-34",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-35",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-36",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-37",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-canyon-echo-38",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-39",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-40",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-41",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-42",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-canyon-echo-43",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
  ],
});

const original_cloud_summit: Track = trackSchema.parse({
  version: 1,
  id: "original-cloud-summit",
  name: "巅峰杯 · 云端阶梯",
  competition: "原创赛事 · 巅峰杯",
  prototypeImage: "/builtin-tracks/original-cloud-summit.png",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "original-cloud-summit-0",
      defId: "start",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-1",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-2",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-3",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-4",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-5",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-6",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-7",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-8",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-9",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-10",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-11",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-12",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-13",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-14",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-15",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-16",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-17",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-18",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-19",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-20",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-21",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-22",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-23",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-24",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-25",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-26",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-27",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-28",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-29",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-30",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-31",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-32",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-33",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-34",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-35",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-36",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-37",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-38",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-39",
      defId: "big-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-40",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-41",
      defId: "wave",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-42",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-43",
      defId: "mantou",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-44",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-45",
      defId: "small-ab",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-46",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
    {
      uid: "original-cloud-summit-47",
      defId: "gourd",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-48",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-49",
      defId: "corner-90",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-50",
      defId: "dragonback",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-51",
      defId: "straight-half",
      turn: 0,
      flip: false
    },
    {
      uid: "original-cloud-summit-52",
      defId: "corner-90",
      turn: 0,
      flip: true
    },
  ],
});

export const BUILTIN_TRACKS: readonly Track[] = Object.freeze([
  original_neon_orbit,
  original_spiral_labyrinth,
  original_canyon_echo,
  original_cloud_summit,
]);

/** 复制内置赛道为可编辑赛道：新 id、新 uid、新时间戳。 */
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
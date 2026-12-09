import { createId } from "./model/factory";
import { trackSchema } from "./model/schema";
import type { Piece, Track } from "./model/types";

/**
 * 内置赛事赛道：按公开赛事名称与赛段描述制作的五轨示意赛道。
 * 只读模板，UI 只提供“复制并编辑”；复制件拥有全新 id 与 uid。
 */
const japan_cup_1988_great_dash: Track = trackSchema.parse({
  version: 1,
  id: "japan-cup-1988-great-dash",
  name: "日本杯 1988 预赛 · Great Dash Circuit",
  competition: "田宫迷你四驱日本杯 1988 · Great Dash Circuit（预赛）",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "japan-cup-1988-great-dash-0",
      defId: "start",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-1",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-2",
      defId: "small-ab",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-3",
      defId: "corner-digital",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-4",
      defId: "dragonback",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-5",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-6",
      defId: "overpass-changer",
      turn: 0,
      flip: false,
      free: {
        x: -120.49999999999997,
        y: 180.50000000000006,
        heading: -90
      },
    },
    {
      uid: "japan-cup-1988-great-dash-7",
      defId: "corner-90",
      turn: 0,
      flip: true,
      free: {
        x: -120.50000000000001,
        y: -59.49999999999994,
        heading: -90
      },
    },
    {
      uid: "japan-cup-1988-great-dash-8",
      defId: "saddle-9",
      turn: 0,
      flip: false,
      free: {
        x: -181,
        y: -119.99999999999994,
        heading: 180
      },
    },
    {
      uid: "japan-cup-1988-great-dash-9",
      defId: "rainbow-changer",
      turn: 0,
      flip: false,
      free: {
        x: -301,
        y: -119.99999999999996,
        heading: 180
      },
    },
    {
      uid: "japan-cup-1988-great-dash-10",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-11",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-1988-great-dash-12",
      defId: "corner-90",
      turn: 0,
      flip: false,
      free: {
        x: -121,
        y: -241,
        heading: 0
      },
    },
    {
      uid: "japan-cup-1988-great-dash-13",
      defId: "mountain-waterfall",
      turn: 0,
      flip: false,
      free: {
        x: -60.499999999999986,
        y: -180.50000000000003,
        heading: 90
      },
    },
    {
      uid: "japan-cup-1988-great-dash-14",
      defId: "corner-90",
      turn: 0,
      flip: true,
    },
  ],
});

const japan_cup_2021_max_surprise: Track = trackSchema.parse({
  version: 1,
  id: "japan-cup-2021-max-surprise",
  name: "日本杯 2021 · MAX Surprise Circuit Remix",
  competition: "田宫迷你四驱日本杯 2021 · MAX Surprise Circuit Remix",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "japan-cup-2021-max-surprise-0",
      defId: "start",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-1",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-2",
      defId: "wave",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-3",
      defId: "corner-digital",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-4",
      defId: "bank-30",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-5",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-6",
      defId: "overpass-changer",
      turn: 0,
      flip: false,
      free: {
        x: -120.49999999999997,
        y: 180.50000000000006,
        heading: -90
      },
    },
    {
      uid: "japan-cup-2021-max-surprise-7",
      defId: "corner-90",
      turn: 0,
      flip: true,
      free: {
        x: -120.50000000000001,
        y: -59.49999999999994,
        heading: -90
      },
    },
    {
      uid: "japan-cup-2021-max-surprise-8",
      defId: "saddle-9",
      turn: 0,
      flip: false,
      free: {
        x: -181,
        y: -119.99999999999994,
        heading: 180
      },
    },
    {
      uid: "japan-cup-2021-max-surprise-9",
      defId: "rainbow-changer",
      turn: 0,
      flip: false,
      free: {
        x: -301,
        y: -119.99999999999996,
        heading: 180
      },
    },
    {
      uid: "japan-cup-2021-max-surprise-10",
      defId: "bank-straight-20",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-11",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2021-max-surprise-12",
      defId: "corner-90",
      turn: 0,
      flip: false,
      free: {
        x: -121,
        y: -241,
        heading: 0
      },
    },
    {
      uid: "japan-cup-2021-max-surprise-13",
      defId: "mountain-waterfall",
      turn: 0,
      flip: false,
      free: {
        x: -60.499999999999986,
        y: -180.50000000000003,
        heading: 90
      },
    },
    {
      uid: "japan-cup-2021-max-surprise-14",
      defId: "corner-90",
      turn: 0,
      flip: true,
    },
  ],
});

const japan_cup_2025_wakening_venom: Track = trackSchema.parse({
  version: 1,
  id: "japan-cup-2025-wakening-venom",
  name: "日本杯 2025 · Wakening Venom Circuit",
  competition: "田宫迷你四驱日本杯 2025 · Wakening Venom Circuit",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "japan-cup-2025-wakening-venom-0",
      defId: "start",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-1",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-2",
      defId: "lightning",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-3",
      defId: "corner-digital",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-4",
      defId: "twist-cw-up",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-5",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-6",
      defId: "overpass-changer",
      turn: 0,
      flip: false,
      free: {
        x: -120.49999999999997,
        y: 180.50000000000006,
        heading: -90
      },
    },
    {
      uid: "japan-cup-2025-wakening-venom-7",
      defId: "corner-90",
      turn: 0,
      flip: true,
      free: {
        x: -120.50000000000001,
        y: -59.49999999999994,
        heading: -90
      },
    },
    {
      uid: "japan-cup-2025-wakening-venom-8",
      defId: "saddle-9",
      turn: 0,
      flip: false,
      free: {
        x: -181,
        y: -119.99999999999994,
        heading: 180
      },
    },
    {
      uid: "japan-cup-2025-wakening-venom-9",
      defId: "rainbow-changer",
      turn: 0,
      flip: false,
      free: {
        x: -301,
        y: -119.99999999999996,
        heading: 180
      },
    },
    {
      uid: "japan-cup-2025-wakening-venom-10",
      defId: "s-slope",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-11",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2025-wakening-venom-12",
      defId: "corner-90",
      turn: 0,
      flip: false,
      free: {
        x: -121,
        y: -241,
        heading: 0
      },
    },
    {
      uid: "japan-cup-2025-wakening-venom-13",
      defId: "mountain-waterfall",
      turn: 0,
      flip: false,
      free: {
        x: -60.499999999999986,
        y: -180.50000000000003,
        heading: 90
      },
    },
    {
      uid: "japan-cup-2025-wakening-venom-14",
      defId: "corner-90",
      turn: 0,
      flip: true,
    },
  ],
});

const world_challenge_2026_showdown_way: Track = trackSchema.parse({
  version: 1,
  id: "world-challenge-2026-showdown-way",
  name: "世界挑战赛 2026 · World Showdown Way",
  competition: "迷你四驱世界挑战赛 2026 · World Showdown Way",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "world-challenge-2026-showdown-way-0",
      defId: "start",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-1",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-2",
      defId: "gourd",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-3",
      defId: "corner-digital",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-4",
      defId: "big-ab",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-5",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-6",
      defId: "overpass-changer",
      turn: 0,
      flip: false,
      free: {
        x: -120.49999999999997,
        y: 180.50000000000006,
        heading: -90
      },
    },
    {
      uid: "world-challenge-2026-showdown-way-7",
      defId: "corner-90",
      turn: 0,
      flip: true,
      free: {
        x: -120.50000000000001,
        y: -59.49999999999994,
        heading: -90
      },
    },
    {
      uid: "world-challenge-2026-showdown-way-8",
      defId: "saddle-9",
      turn: 0,
      flip: false,
      free: {
        x: -181,
        y: -119.99999999999994,
        heading: 180
      },
    },
    {
      uid: "world-challenge-2026-showdown-way-9",
      defId: "rainbow-changer",
      turn: 0,
      flip: false,
      free: {
        x: -301,
        y: -119.99999999999996,
        heading: 180
      },
    },
    {
      uid: "world-challenge-2026-showdown-way-10",
      defId: "s-slope",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-11",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "world-challenge-2026-showdown-way-12",
      defId: "corner-90",
      turn: 0,
      flip: false,
      free: {
        x: -121,
        y: -241,
        heading: 0
      },
    },
    {
      uid: "world-challenge-2026-showdown-way-13",
      defId: "mountain-waterfall",
      turn: 0,
      flip: false,
      free: {
        x: -60.499999999999986,
        y: -180.50000000000003,
        heading: 90
      },
    },
    {
      uid: "world-challenge-2026-showdown-way-14",
      defId: "corner-90",
      turn: 0,
      flip: true,
    },
  ],
});

export const BUILTIN_TRACKS: readonly Track[] = Object.freeze([
  japan_cup_1988_great_dash,
  japan_cup_2021_max_surprise,
  japan_cup_2025_wakening_venom,
  world_challenge_2026_showdown_way,
]);

/** 复制内置赛道为可编辑赛道：新 id、新 uid、新时间戳，保留赛事来源标注。 */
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
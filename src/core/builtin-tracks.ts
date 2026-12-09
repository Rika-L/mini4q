import { createId } from "./model/factory";
import { trackSchema } from "./model/schema";
import type { Piece, Track } from "./model/types";

/**
 * 内置赛事赛道：按田宫官方页面公布的赛道图与赛段说明制作的五轨复刻草案。
 * 官方未逐段公布厘米尺寸，因此这里以官方全长/赛道图为基准，结合昆仑零件库的实际尺寸排布。
 * 只读模板，UI 只提供“复制并编辑”；复制件拥有全新 id 与 uid。
 */
const japan_cup_2023_bunny_hop: Track = trackSchema.parse({
  version: 1,
  id: "japan-cup-2023-bunny-hop",
  name: "日本杯 2023 · Bunny Hop Amazing Circuit",
  competition: "田宫迷你四驱日本杯 2023 · Bunny Hop Amazing Circuit",
  officialLength: "187～190m（官方图标注）",
  prototypeImage: "/builtin-tracks/japan-cup-2023.png",
  prototypeSource: "https://www.tamiya.com/japan/mini4wd/japancup2023.html",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "japan-cup-2023-bunny-hop-0",
      defId: "start",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-1",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-2",
      defId: "small-ab",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-3",
      defId: "corner-digital",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-4",
      defId: "xl-saddle",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-5",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-6",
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
      uid: "japan-cup-2023-bunny-hop-7",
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
      uid: "japan-cup-2023-bunny-hop-8",
      defId: "saddle-11",
      turn: 0,
      flip: false,
      free: {
        x: -181,
        y: -119.99999999999994,
        heading: 180
      },
    },
    {
      uid: "japan-cup-2023-bunny-hop-9",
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
      uid: "japan-cup-2023-bunny-hop-10",
      defId: "stereo-wave",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-11",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2023-bunny-hop-12",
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
      uid: "japan-cup-2023-bunny-hop-13",
      defId: "bank-30",
      turn: 0,
      flip: false,
      free: {
        x: -60.499999999999986,
        y: -180.50000000000003,
        heading: 90
      },
    },
    {
      uid: "japan-cup-2023-bunny-hop-14",
      defId: "corner-90",
      turn: 0,
      flip: true,
    },
  ],
});

const japan_cup_2024_great_tatsudoshi: Track = trackSchema.parse({
  version: 1,
  id: "japan-cup-2024-great-tatsudoshi",
  name: "日本杯 2024 · Great Tatsudoshi AR Circuit",
  competition: "田宫迷你四驱日本杯 2024 · Great Tatsudoshi AR Circuit",
  officialLength: "官方页面未公布全长",
  prototypeImage: "/builtin-tracks/japan-cup-2024.png",
  prototypeSource: "https://www.tamiya.com/japan/mini4wd/japancup2024.html",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "japan-cup-2024-great-tatsudoshi-0",
      defId: "start",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-1",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-2",
      defId: "gourd",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-3",
      defId: "corner-digital",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-4",
      defId: "lightning",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-5",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-6",
      defId: "big-ab",
      turn: 0,
      flip: false,
      free: {
        x: -120.49999999999997,
        y: 180.50000000000006,
        heading: -90
      },
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-7",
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
      uid: "japan-cup-2024-great-tatsudoshi-8",
      defId: "twist-cw-up",
      turn: 0,
      flip: false,
      free: {
        x: -181,
        y: -119.99999999999994,
        heading: 180
      },
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-9",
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
      uid: "japan-cup-2024-great-tatsudoshi-10",
      defId: "big-ab",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-11",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2024-great-tatsudoshi-12",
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
      uid: "japan-cup-2024-great-tatsudoshi-13",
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
      uid: "japan-cup-2024-great-tatsudoshi-14",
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
  officialLength: "官方页面未公布全长",
  prototypeImage: "/builtin-tracks/japan-cup-2025.png",
  prototypeSource: "https://tamiyablog.com/2025/06/tamiya-mini-4wd-japan-cup-2025-wakening-venom-circuit-2025-section-introduction-onboard-camera-footage/",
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
      defId: "dragonback",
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
      defId: "lightning-dragon-changer",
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
      defId: "twist-cw-down",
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

const japan_cup_2026_upbeat_maelstrom: Track = trackSchema.parse({
  version: 1,
  id: "japan-cup-2026-upbeat-maelstrom",
  name: "日本杯 2026 · UPBEAT MAELSTROM CIRCUIT",
  competition: "田宫迷你四驱日本杯 2026 · UPBEAT MAELSTROM CIRCUIT",
  officialLength: "约270m（官方页面）",
  prototypeImage: "/builtin-tracks/japan-cup-2026.png",
  prototypeSource: "https://www.tamiya.com/japan/mini4wd/japancup.html",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    {
      uid: "japan-cup-2026-upbeat-maelstrom-0",
      defId: "start",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-1",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-2",
      defId: "small-ab",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-3",
      defId: "corner-digital",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-4",
      defId: "bank-30",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-5",
      defId: "corner-90",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-6",
      defId: "lightning-dragon-changer",
      turn: 0,
      flip: false,
      free: {
        x: -120.49999999999997,
        y: 180.50000000000006,
        heading: -90
      },
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-7",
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
      uid: "japan-cup-2026-upbeat-maelstrom-8",
      defId: "twist-cw-up",
      turn: 0,
      flip: false,
      free: {
        x: -181,
        y: -119.99999999999994,
        heading: 180
      },
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-9",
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
      uid: "japan-cup-2026-upbeat-maelstrom-10",
      defId: "big-ab",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-11",
      defId: "straight-half",
      turn: 0,
      flip: false,
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-12",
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
      uid: "japan-cup-2026-upbeat-maelstrom-13",
      defId: "twist-cw-down",
      turn: 0,
      flip: false,
      free: {
        x: -60.499999999999986,
        y: -180.50000000000003,
        heading: 90
      },
    },
    {
      uid: "japan-cup-2026-upbeat-maelstrom-14",
      defId: "corner-90",
      turn: 0,
      flip: true,
    },
  ],
});

export const BUILTIN_TRACKS: readonly Track[] = Object.freeze([
  japan_cup_2023_bunny_hop,
  japan_cup_2024_great_tatsudoshi,
  japan_cup_2025_wakening_venom,
  japan_cup_2026_upbeat_maelstrom,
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
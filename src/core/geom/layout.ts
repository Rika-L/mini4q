import { getPieceDef } from "../catalog";
import { FIVE_LANE_WIDTH } from "../catalog/five-lane";
import { isTurningPath, type Piece, type PieceDef, type RailCount, type Track } from "../model/types";
import { distance, normalizeAngle } from "./math";
import { decodePair, encodePair } from "./pair-key";
import { pointInPolygon } from "./polygon";
import {
  entryZFromExit,
  heightDelta,
  originPose,
  samplePiece,
  type PieceSamples,
  type Pose,
  type Point,
} from "./sample";

/**
 * 摆放算法：从起点开始，依次算出每个模块的平面位姿与采样点；再按端口连接关系
 * 传播高度并重新采样，最后判断赛道是否成环、统计长度与占地。
 *
 * 数组顺序只决定平面位姿的初始推导。删除留空、单模块拖动后，数组顺序不再等于
 * 视觉连接顺序，因此闭合、高度、接缝判断一律按端口位置，不能看数组相邻。
 */

/** 单位厘米。五轨宽度取昆仑零件 widMm=590 mm；三轨按车道宽 11.5 cm × 3 加护墙取 36 cm */
export const TRACK_WIDTH: Record<RailCount, number> = { 3: 36, 5: FIVE_LANE_WIDTH };

/** 接缝与高度校验容差 */
export const CLOSE_TOLERANCE = {
  /** 位置（厘米） */
  position: 1,
  /** 朝向（度） */
  heading: 1,
  /** 高度（毫米） */
  height: 2,
};

/**
 * 两个端口视为接在一起的距离（厘米）。闭合判定只看端口是否成环，
 * 不再要求朝向和高度对齐；距离沿用吸附范围。
 */
/**
 * 端口合并容差（厘米）。必须小于目录里最短模块的长度：100mm 直道为 10 cm。
 * 若容差 ≥ 该长度，直道自己的入口与出口会被合并成一个节点，多算出一个环，
 * 让本来首尾相接的赛道被判成「2 个环」。
 */
export const PORT_JOIN_DISTANCE = 6;

/** 端口距离阈值比较：只判断远近，用平方距离省去 Math.hypot 的开方。 */
const portJoinRangeSq = PORT_JOIN_DISTANCE * PORT_JOIN_DISTANCE;
function withinPortJoin(ax: number, ay: number, bx: number, by: number): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy <= portJoinRangeSq;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface PieceLayout {
  index: number;
  piece: Piece;
  /** 目录中找不到该模块时为 undefined，此时模块按零长度处理 */
  def: PieceDef | undefined;
  entry: Pose;
  exit: Pose;
  /**
   * 入口相对「数组前一个模块出口」的偏差，仅用于诊断数组拼接结果。
   * 删除留空、单模块拖动后数组顺序不再等于连接顺序，接缝/闭合/高度判断都按端口位置，
   * 不要用它判断是否接上（见 isEntryConnected）。第一个模块与自身比较，偏差为 0。
   */
  joint: { gap: number; headingDiff: number };
  /** 实际使用的镜像：弯道开启自动转向时由 resolveAutoTurn 决定，否则等于 piece.flip */
  flip: boolean;
  samples: PieceSamples;
  bounds: Bounds;
}

export interface Closure {
  closed: boolean;
  /** 独立环数量：有且仅有一个环才算闭合 */
  loops: number;
  /** 末尾出口相对起点入口的偏差，仅作提示，不参与闭合判断 */
  offset: number;
  headingDiff: number;
  heightDiff: number;
  /** 端口接上的模块对（下标从小到大），供重叠检测跳过共边 */
  joinedPairs: Array<[number, number]>;
}

export interface TrackStats {
  pieceCount: number;
  /** 官方圈长之和（米） */
  totalLength: number;
  /** 中心线长度之和（厘米） */
  centerlineLength: number;
  /** 尺寸为估算值的模块数量 */
  estimatedPieces: number;
  /** 难点模块数量 */
  challengeCount: number;
  /** 最高点高度（毫米） */
  maxHeight: number;
  /** 所有模块占地（含赛道宽度）的外接矩形，厘米 */
  footprint: { w: number; h: number };
  bounds: Bounds;
}

export interface TrackLayout {
  pieces: PieceLayout[];
  closure: Closure;
  stats: TrackStats;
  /** 赛道总宽度（厘米） */
  trackWidth: number;
}

export type PieceLookup = (defId: string) => PieceDef | undefined;

/**
 * 默认查找函数下的布局缓存：赛道对象不可变，编辑器里同一份 track 会被
 * analyzeTrack、画布、工具栏、导出等反复摆放。用 WeakMap 按 track 引用缓存，
 * 换 track 自动失效，不占用额外清理。
 * 自定义 lookup（预览、测试）不缓存，避免依赖非稳定的函数引用。
 */
const layoutCache = new WeakMap<Track, TrackLayout>();

export function buildLayout(track: Track, lookup: PieceLookup = getPieceDef): TrackLayout {
  if (lookup === getPieceDef) {
    const cached = layoutCache.get(track);
    if (cached) return cached;
  }
  // 导入或旧存档可能绕过 schema 携带非法轨数；回退到默认五轨，避免宽度
  // undefined 污染采样间距、stats.bounds 与渲染取景。
  const rails = track.rails === 3 ? 3 : 5;
  const width = TRACK_WIDTH[rails];
  // 赛道可能来自未净化的导入/持久化数据；pieces 容器损坏时按空赛道布局，
  // 与 validateLayout/computeTrackStats 的降级口径保持一致。
  const rawPieces = Array.isArray(track?.pieces) ? track.pieces : [];
  const pieces: PieceLayout[] = [];
  let pose = originPose();

  for (let index = 0; index < rawPieces.length; index++) {
    // 草稿/导入数据可能混入空项或原始值；直接读取 defId 会抛错中断整个布局求解。
    // 归一成一个最小合法模块（空 defId），让它按「未知零件」走已有降级分支，
    // 同时保证下游读取 piece.uid / piece.free 等字段时仍然是安全的。
    const rawPiece = rawPieces[index];
    const piece: Piece = rawPiece && typeof rawPiece === "object" && !Array.isArray(rawPiece)
      ? rawPiece as Piece
      : { uid: `__invalid-${index}`, defId: "", turn: 0, flip: false };
    const def = lookup(piece.defId);
    // 平面位姿：自由摆放的模块用保存的位置，否则接在数组前一个模块的出口上。
    // 这里的 z 只是初值，稍后 propagateHeights 会按实际连接重算。
    const anchored: Pose = piece.free
      ? {
          ...pose,
          // 导入或旧存档里的自由坐标可能是 NaN/Infinity；沿用上一段轨迹或原点，
          // 避免把整个模块的入口、采样和包围盒都污染成非有限值。
          x: Number.isFinite(piece.free.x) ? piece.free.x : pose.x,
          y: Number.isFinite(piece.free.y) ? piece.free.y : pose.y,
          heading: Number.isFinite(piece.free.heading) ? piece.free.heading : pose.heading,
        }
      : pose;
    // 顺旋、逆旋产生的附加转角作用在模块入口
    const turn = Number.isFinite(piece.turn) ? piece.turn : 0;
    const entry: Pose = { ...anchored, heading: anchored.heading + turn };
    // 与前一个模块的接缝：自由摆放后两者可能分开
    const previousExit = pieces[pieces.length - 1]?.exit;
    const joint = previousExit
      ? {
          gap: distance(entry.x, entry.y, previousExit.x, previousExit.y),
          headingDiff: normalizeAngle(entry.heading - previousExit.heading),
        }
      : { gap: 0, headingDiff: 0 };
    if (!def) {
      pieces.push({
        index,
        piece,
        def,
        entry,
        exit: entry,
        joint,
        flip: piece.flip,
        samples: { entry, exit: entry, centerline: [], left: [], right: [], outline: [] },
        bounds: boundsOf([entry]),
      });
      continue;
    }
    let flip = piece.flip;
    let samples: PieceSamples;
    if (piece.autoTurn && isTurningPath(def.path)) {
      // 复用自动转向候选里胜出的那份采样，避免同一入口再采样第三遍。
      const resolved = resolveAutoTurnWithSamples(pieces, def, entry, width, piece.reverse);
      flip = resolved.flip;
      samples = resolved.samples;
    } else {
      samples = samplePiece(def, entry, flip, width, piece.reverse);
    }
    pose = samples.exit;
    pieces.push({ index, piece, def, entry, exit: samples.exit, joint, flip, samples, bounds: boundsOf(samples.outline) });
  }

  // 高度传播与闭合判定共用同一份端口图：原本各构建一次，96 模块赛道要重复做两轮 O(n²) 端口配对
  const portGraph = buildPortGraph(pieces);
  // 高度按实际端口连接传播，而不是按数组顺序传递；自由摆放或拆开后才能实时更新颜色
  propagateHeights(pieces, width, portGraph);

  const layout: TrackLayout = {
    pieces,
    closure: checkClosure(pieces, portGraph),
    stats: computeTrackStats(track, pieces, width),
    trackWidth: width,
  };
  if (lookup === getPieceDef) layoutCache.set(track, layout);
  return layout;
}

interface Port {
  /** 所属模块在序列中的位置 */
  index: number;
  end: "entry" | "exit";
  x: number;
  y: number;
}

interface PortGraph {
  ports: Port[];
  /** 端口编号 → 合并后的节点 */
  merged: DisjointSet;
  /** 端口编号 → 合并后的根节点；并查集构建完成后一次性解析，后续热路径直接查表 */
  rootOfPort: number[];
  /** 模块下标 → 入口/出口端口编号 */
  entryId: Map<number, number>;
  exitId: Map<number, number>;
  /** 节点 → 入口/出口落在这个节点上的模块下标 */
  entriesAt: Map<number, number[]>;
  exitsAt: Map<number, number[]>;
}

/**
 * 收集所有可用模块的端口，并把位置重合（≤ PORT_JOIN_DISTANCE）的端口合并成同一节点。
 * 高度传播与闭合判定共用这份连接关系，避免两处各写一遍导致行为不一致。
 */
function buildPortGraph(pieces: PieceLayout[]): PortGraph {
  const ports: Port[] = [];
  const entryId = new Map<number, number>();
  const exitId = new Map<number, number>();
  const pieceCount = pieces.length;
  for (let pieceIndex = 0; pieceIndex < pieceCount; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    if (!piece.def || piece.samples.outline.length === 0) continue;
    entryId.set(piece.index, ports.length);
    ports.push({ index: piece.index, end: "entry", x: piece.entry.x, y: piece.entry.y });
    exitId.set(piece.index, ports.length);
    ports.push({ index: piece.index, end: "exit", x: piece.exit.x, y: piece.exit.y });
  }

  const merged = new DisjointSet(ports.length);
  // 空间哈希：距离 ≤ PORT_JOIN_DISTANCE 的端口必然落在同一桶或相邻桶，
  // 用网格代替 O(n²) 双重循环。桶大小取容差本身，只需检查 3×3 邻域。
  // 二维嵌套 Map：按整数格坐标分桶，不用字符串键，避免每个端口 9 次邻域查询各分配一个字符串；
  // 整数直接作键不存在编码碰撞问题（不同于把两维压进一个 number）。
  const buckets = new Map<number, Map<number, number[]>>();
  for (let id = 0; id < ports.length; id++) {
    const port = ports[id]!;
    const gx = Math.floor(port.x / PORT_JOIN_DISTANCE);
    const gy = Math.floor(port.y / PORT_JOIN_DISTANCE);
    let column = buckets.get(gx);
    if (!column) {
      column = new Map();
      buckets.set(gx, column);
    }
    let list = column.get(gy);
    if (!list) {
      list = [];
      column.set(gy, list);
    }
    list.push(id);
  }
  for (let i = 0; i < ports.length; i++) {
    const a = ports[i]!;
    const gx = Math.floor(a.x / PORT_JOIN_DISTANCE);
    const gy = Math.floor(a.y / PORT_JOIN_DISTANCE);
    for (let dx = -1; dx <= 1; dx++) {
      const bucketColumn = buckets.get(gx + dx);
      if (!bucketColumn) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = bucketColumn.get(gy + dy);
        if (!bucket) continue;
        for (let bucketIndex = 0; bucketIndex < bucket.length; bucketIndex++) {
          const j = bucket[bucketIndex]!;
          if (j <= i) continue; // 每对只处理一次
          const b = ports[j]!;
          if (!withinPortJoin(a.x, a.y, b.x, b.y)) continue;
          // 模块不分头尾：entry↔exit 顺接、entry↔entry 头头相对、exit↔exit 尾尾相对都算连接。
          // 但两个模块「完全重叠」（入口与入口重合且出口与出口重合）不是赛道连接，
          // 若合并会把两个平行模块误判成一个 2 边闭环，需排除。
          if (a.end === b.end && a.index !== b.index) {
            const pa = pieces[a.index]!;
            const pb = pieces[b.index]!;
            const entryOverlap = withinPortJoin(pa.entry.x, pa.entry.y, pb.entry.x, pb.entry.y);
            const exitOverlap = withinPortJoin(pa.exit.x, pa.exit.y, pb.exit.x, pb.exit.y);
            if (entryOverlap && exitOverlap) continue;
          }
          merged.union(i, j);
        }
      }
    }
  }

  const entriesAt = new Map<number, number[]>();
  const exitsAt = new Map<number, number[]>();
  const rootOfPort: number[] = new Array(ports.length);
  for (let id = 0; id < ports.length; id++) {
    const port = ports[id]!;
    const node = merged.find(id);
    rootOfPort[id] = node;
    const table = port.end === "entry" ? entriesAt : exitsAt;
    const list = table.get(node);
    if (list) list.push(port.index);
    else table.set(node, [port.index]);
  }
  return { ports, merged, rootOfPort, entryId, exitId, entriesAt, exitsAt };
}

/**
 * 把每个模块的高度沿「端口实际连在一起」的关系传播。
 *
 * 数组顺序只是添加顺序，自由拖动后模块可能插到别处或断开；如果继续按数组顺序
 * 传递高度，拆开的模块仍会保留旧高度，颜色也就不会更新。这里把重合的端口合并，
 * 得到一个无向连通图：模块入口→出口之间按高度剖面变化，合并端口之间高度相同。
 *
 * 每个连通分量从其中第一个模块的入口、高度 0 开始扩散；起点所在分量自然从地面开始，
 * 拆开后孤立的分量也回到地面。已经赋值的端口不再改写，避免闭环里的高度反复累加。
 */
function propagateHeights(pieces: PieceLayout[], width: number, graph?: PortGraph): void {
  const { rootOfPort, entryId, exitId, entriesAt } = graph ?? buildPortGraph(pieces);
  if (entryId.size === 0) return;

  const heights = new Map<number, number>();
  const queue: number[] = [];
  let queueIndex = 0;
  const assign = (node: number, height: number) => {
    if (heights.has(node)) return;
    heights.set(node, height);
    queue.push(node);
  };
  /** 从已经赋值的节点顺着「入口→出口」传播 */
  const spread = () => {
    while (queueIndex < queue.length) {
      const node = queue[queueIndex++]!;
      const height = heights.get(node)!;
      const entries = entriesAt.get(node);
      if (!entries) continue;
      for (let entryIndex = 0; entryIndex < entries.length; entryIndex++) {
        const index = entries[entryIndex]!;
        const def = pieces[index]!.def!;
        assign(rootOfPort[exitId.get(index)!]!, height + heightDelta(def.height, height, pieces[index]!.piece.reverse));
      }
    }
  };

  // 1. 从起点入口按行进方向传播。闭环末端接回起点时起点已有高度，不会被改写，
  //    于是「上坡 → 一段直道 → 下坡」的颜色能一路保持，而高度不闭合只作为警告。
  const startEntry = entryId.get(0) ?? entryId.values().next().value;
  if (startEntry !== undefined) {
    assign(rootOfPort[startEntry]!, 0);
    spread();
  }

  // 2. 入口还没赋值、出口却已经赋值的模块（例如把出口吸到别的端口上），从出口反推入口
  let changed = true;
  while (changed) {
    changed = false;
    for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
      const piece = pieces[pieceIndex]!;
      const entry = entryId.get(piece.index);
      const exit = exitId.get(piece.index);
      if (entry === undefined || exit === undefined) continue;
      const entryNode = rootOfPort[entry]!;
      const exitNode = rootOfPort[exit]!;
      if (heights.has(entryNode) || !heights.has(exitNode)) continue;
      assign(entryNode, entryZFromExit(piece.def!.height, heights.get(exitNode)!, piece.piece.reverse));
      spread();
      changed = true;
    }
  }

  // 3. 完全断开的模块自成一个连通分量，没有上游可参照，从地面重新算起
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    const entry = entryId.get(piece.index);
    if (entry === undefined) continue;
    const node = rootOfPort[entry]!;
    if (heights.has(node)) continue;
    assign(node, 0);
    spread();
  }

  // 用传播后的入口高度重新采样，采样点、出口高度和占地都会随之更新
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    const id = entryId.get(piece.index);
    if (id === undefined) continue;
    const z = heights.get(rootOfPort[id]!) ?? 0;
    if (z === piece.entry.z) continue;
    const entry = { ...piece.entry, z };
    const samples = samplePiece(piece.def!, entry, piece.flip, width, piece.piece.reverse);
    piece.entry = entry;
    piece.exit = samples.exit;
    piece.samples = samples;
    piece.bounds = boundsOf(samples.outline);
  }
}

/**
 * 自动转向：为弯道挑选向左还是向右。
 * 1. 避开已经摆好的赛道（紧邻的前一个模块除外，它与弯道共用边界）；
 * 2. 两个方向都不冲突时，选出口离起点更近的一侧，让赛道自然绕回起点；
 * 3. 仍然分不出时向左。
 * 返回值与 Piece.flip 含义相同：false 向左，true 向右。
 */
export function resolveAutoTurn(previous: PieceLayout[], def: PieceDef, entry: Pose, width: number): boolean {
  return resolveAutoTurnWithSamples(previous, def, entry, width).flip;
}

/** 内部版本：连同胜出候选的采样一起返回，供 buildLayout 复用，避免重复采样。 */
function resolveAutoTurnWithSamples(
  previous: PieceLayout[],
  def: PieceDef,
  entry: Pose,
  width: number,
  reverse = false,
): { flip: boolean; samples: PieceSamples } {
  const start = previous[0]?.entry ?? originPose();
  const earlierCount = Math.max(0, previous.length - 1);
  const candidates = [
    { flip: false, samples: samplePiece(def, entry, false, width, reverse) },
    { flip: true, samples: samplePiece(def, entry, true, width, reverse) },
  ];
  // 每条已有模块的三条线在两个候选的 rank 里各用两次，预先组装一次避免重复分配。
  const earlierLines: Array<Array<PieceSamples["centerline"]>> = [];
  for (let index = 0; index < earlierCount; index++) {
    const other = previous[index]!;
    earlierLines.push([other.samples.centerline, other.samples.left, other.samples.right]);
  }
  const rank = (samples: PieceSamples) => {
    let overlaps = 0;
    const own = [samples.centerline, samples.left, samples.right];
    const ownBounds = boundsOf(samples.outline);
    const ownOutline = samples.outline;
    const anyPointInBounds = (
      lines: Array<PieceSamples["centerline"]>,
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      polygon: Point[],
    ): boolean => {
      for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const line = lines[lineIndex]!;
        for (let pointIndex = 0; pointIndex < line.length; pointIndex++) {
          const point = line[pointIndex]!;
          if (
            point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY &&
            pointInPolygon(point, polygon)
          ) return true;
        }
      }
      return false;
    };
    for (let earlierIndex = 0; earlierIndex < earlierCount; earlierIndex++) {
      const other = previous[earlierIndex]!;
      if (!other.def || other.samples.outline.length === 0) continue;
      const otherBounds = other.bounds;
      if (
        ownBounds.maxX < otherBounds.minX || otherBounds.maxX < ownBounds.minX ||
        ownBounds.maxY < otherBounds.minY || otherBounds.maxY < ownBounds.minY
      ) continue;
      const otherOutline = other.samples.outline;
      if (anyPointInBounds(own, otherBounds.minX, otherBounds.maxX, otherBounds.minY, otherBounds.maxY, otherOutline)) overlaps += 1;
      else if (anyPointInBounds(earlierLines[earlierIndex]!, ownBounds.minX, ownBounds.maxX, ownBounds.minY, ownBounds.maxY, ownOutline)) overlaps += 1;
    }
    return { overlaps, toStart: distance(samples.exit.x, samples.exit.y, start.x, start.y) };
  };
  const left = rank(candidates[0].samples);
  const right = rank(candidates[1].samples);
  if (left.overlaps !== right.overlaps) {
    const winner = right.overlaps < left.overlaps ? candidates[1]! : candidates[0]!;
    return { flip: winner.flip, samples: winner.samples };
  }
  if (Math.abs(left.toStart - right.toStart) > 0.5) {
    const winner = right.toStart < left.toStart ? candidates[1]! : candidates[0]!;
    return { flip: winner.flip, samples: winner.samples };
  }
  return { flip: false, samples: candidates[0]!.samples };
}

/**
 * 模块的入口是否接到了其他模块的端口。
 *
 * 数组顺序只是添加顺序，删除、拖动后不再等于视觉连接顺序；不能再用「前一个模块」
 * 判断接缝，否则成环赛道里数组不相邻的模块会被误报为没接上。端口重合即视为接上，
 * 与闭合判定使用同一个距离。
 */
export function isEntryConnected(pieces: PieceLayout[], index: number): boolean {
  return isPortConnected(pieces, index, "entry");
}

/**
 * 模块不分头尾：检查指定端是否接到其他模块的任意一端。
 * entry/exit 只是几何上的两个端点，谁当入口由从起点出发的行进方向决定。
 * 供 UI 显示两端连接状态使用；校验的接缝警告仍只看入口，避免开放赛道末端误报。
 */
export function isPortConnected(pieces: PieceLayout[], index: number, end: "entry" | "exit"): boolean {
  const own = pieces[index];
  if (!own?.def || own.samples.outline.length === 0) return true;
  const port = end === "entry" ? own.entry : own.exit;
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const other = pieces[pieceIndex]!;
    if (other.index === index || !other.def || other.samples.outline.length === 0) continue;
    if (
      withinPortJoin(port.x, port.y, other.entry.x, other.entry.y) ||
      withinPortJoin(port.x, port.y, other.exit.x, other.exit.y)
    ) return true;
  }
  return false;
}

/**
 * 批量计算每个模块的入口是否接到其他模块的任意端口，语义与逐条 isPortConnected 完全一致。
 * 端口按网格分桶后只需在 3×3 邻域查找，把校验器里「每个模块扫全表」的 O(n²) 降下来。
 * 返回的集合包含所有「已连接」的下标，不可用模块也计入，便于调用方直接判空。
 */
export function connectedEntryIndices(pieces: PieceLayout[]): Set<number> {
  const connected = new Set<number>();
  const buckets = new Map<number, Map<number, Array<{ index: number; pose: Pose }>>>();
  const addPort = (gx: number, gy: number, entry: { index: number; pose: Pose }) => {
    let column = buckets.get(gx);
    if (!column) {
      column = new Map();
      buckets.set(gx, column);
    }
    let list = column.get(gy);
    if (!list) {
      list = [];
      column.set(gy, list);
    }
    list.push(entry);
  };
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    if (!piece.def || piece.samples.outline.length === 0) {
      connected.add(piece.index);
      continue;
    }
    addPort(Math.floor(piece.entry.x / PORT_JOIN_DISTANCE), Math.floor(piece.entry.y / PORT_JOIN_DISTANCE), { index: piece.index, pose: piece.entry });
    addPort(Math.floor(piece.exit.x / PORT_JOIN_DISTANCE), Math.floor(piece.exit.y / PORT_JOIN_DISTANCE), { index: piece.index, pose: piece.exit });
  }
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    if (connected.has(piece.index)) continue;
    const entry = piece.entry;
    const gx = Math.floor(entry.x / PORT_JOIN_DISTANCE);
    const gy = Math.floor(entry.y / PORT_JOIN_DISTANCE);
    let found = false;
    for (let dx = -1; dx <= 1 && !found; dx++) {
      const bucketColumn = buckets.get(gx + dx);
      if (!bucketColumn) continue;
      for (let dy = -1; dy <= 1 && !found; dy++) {
        const bucket = bucketColumn.get(gy + dy);
        if (!bucket) continue;
        for (let portIndex = 0; portIndex < bucket.length; portIndex++) {
          const port = bucket[portIndex]!;
          if (port.index !== piece.index && withinPortJoin(entry.x, entry.y, port.pose.x, port.pose.y)) {
            found = true;
            break;
          }
        }
      }
    }
    if (found) connected.add(piece.index);
  }
  return connected;
}

/**
 * 闭合判定：把每个模块看成一条从入口连到出口的边，端口位置重合就连成同一个节点。
 * 独立环数 = 边数 - 节点数 + 连通分量数；有且仅有一个环时赛道闭合。
 * 朝向和高度只作为提示信息返回，不影响闭合，用户要的只是「成环」。
 */
export function checkClosure(pieces: PieceLayout[], graph?: PortGraph): Closure {
  const { ports, rootOfPort, entryId, exitId } = graph ?? buildPortGraph(pieces);

  const edges: Array<{ a: number; b: number }> = [];
  const vertices = new Set<number>();
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    if (!piece.def || piece.samples.outline.length === 0) continue;
    const entry = entryId.get(piece.index);
    const exit = exitId.get(piece.index);
    if (entry === undefined || exit === undefined) continue;
    const a = rootOfPort[entry]!;
    const b = rootOfPort[exit]!;
    // 单个模块入口与出口落在同一节点只是零长度/自接退化，不构成赛道成环。
    // 仍保留该顶点参与连通分量统计，避免影响由其它模块组成的正常闭环。
    if (a === b) {
      vertices.add(a);
      continue;
    }
    edges.push({ a, b });
    vertices.add(a);
    vertices.add(b);
  }

  // 在「端口节点」上再按模块连边，数出连通分量
  const connected = new DisjointSet(ports.length);
  for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex++) {
    const edge = edges[edgeIndex]!;
    connected.union(edge.a, edge.b);
  }
  const components = new Set<number>();
  for (const root of vertices) components.add(connected.find(root));
  const loops = edges.length - vertices.size + components.size;

  // 记录端口接上的模块对：闭合后首尾也许不是首尾相接，不能只跳过第 1 个和最后 1 个
  const joined = new Set<number>();
  // 同一接合点内的端口才可能接上；按根节点分组后组内比较，避免全局 O(n²) 扫描。
  // 分组只算一次，后面的成环高度差也复用。
  const groupsByRoot = new Map<number, number[]>();
  for (let port = 0; port < rootOfPort.length; port++) {
    const root = rootOfPort[port]!;
    const group = groupsByRoot.get(root);
    if (group) group.push(port);
    else groupsByRoot.set(root, [port]);
  }
  const rootGroups = [...groupsByRoot.values()];
  for (let groupIndex = 0; groupIndex < rootGroups.length; groupIndex++) {
    const indices = rootGroups[groupIndex]!;
    for (let i = 0; i < indices.length; i++) {
      for (let j = i + 1; j < indices.length; j++) {
        const a = ports[indices[i]!]!.index;
        const b = ports[indices[j]!]!.index;
        if (a === b) continue;
        joined.add(encodePair(Math.min(a, b), Math.max(a, b)));
      }
    }
  }

  const start = pieces[0]?.entry;
  const end = pieces[pieces.length - 1]?.exit;
  const offset = start && end ? distance(end.x, end.y, start.x, start.y) : 0;
  const headingDiff = start && end ? normalizeAngle(end.heading - start.heading) : 0;

  // 高度不闭合要按“实际接在一起的端口”计算，而不是数组首尾：模块可自由拖动后，
  // 数组首尾往往根本不相邻，拿它们的高度做差会凭空报出成环高度差。
  // 合并后的同一节点里、来自不同模块的端口高度应一致；差异最大的一对就是成环处的高度落差。
  const heightAtPort = (portIndex: number) => {
    const port = ports[portIndex]!;
    const piece = pieces[port.index]!;
    return port.end === "entry" ? piece.entry.z : piece.exit.z;
  };
  let heightDiff = 0;
  for (let groupIndex = 0; groupIndex < rootGroups.length; groupIndex++) {
    const indices = rootGroups[groupIndex]!;
    for (let i = 0; i < indices.length; i++) {
      for (let j = i + 1; j < indices.length; j++) {
        const first = ports[indices[i]!]!;
        const second = ports[indices[j]!]!;
        if (first.index === second.index) continue;
        // 用模块下标定向：后段模块高度减前段模块高度，符号稳定（终点高于起点为正）。
        const lower = first.index < second.index ? indices[i]! : indices[j]!;
        const upper = first.index < second.index ? indices[j]! : indices[i]!;
        const diff = heightAtPort(upper) - heightAtPort(lower);
        if (Math.abs(diff) > Math.abs(heightDiff)) heightDiff = diff;
      }
    }
  }

  const joinedPairs: Array<[number, number]> = [];
  for (const key of joined) joinedPairs.push(decodePair(key));

  return {
    closed: loops === 1,
    loops,
    offset,
    headingDiff,
    heightDiff,
    joinedPairs,
  };
}

/** 并查集：用于把重合端口和相连节点合并 */
class DisjointSet {
  private parent: number[];
  private size: number[];

  constructor(size: number) {
    this.parent = new Array(size);
    this.size = new Array(size);
    for (let index = 0; index < size; index++) {
      this.parent[index] = index;
      this.size[index] = 1;
    }
  }

  find(value: number): number {
    let current = value;
    while (this.parent[current] !== current) {
      this.parent[current] = this.parent[this.parent[current]!]!;
      current = this.parent[current]!;
    }
    return current;
  }

  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    // 小树挂到大树下并做路径压缩后的 find，保证长赛道上端口合并近似 O(1)。
    // 根节点编号只用于分组，不改变其具体值，语义与原先「b 挂到 a」完全一致。
    if (this.size[ra]! < this.size[rb]!) {
      this.parent[ra] = rb;
      this.size[rb]! += this.size[ra]!;
    } else {
      this.parent[rb] = ra;
      this.size[ra]! += this.size[rb]!;
    }
  }
}

/** 累加可显示/导出的统计量；极大有限项相加仍溢出时钳到有限上限，避免 NaN/Infinity 污染统计面板。 */
function addFinite(current: number, next: number): number {
  const sum = current + next;
  return Number.isFinite(sum) ? sum : Number.MAX_VALUE;
}

export function computeTrackStats(track: Track, pieces: PieceLayout[], width: number): TrackStats {
  let totalLength = 0;
  let centerlineLength = 0;
  let estimatedPieces = 0;
  let challengeCount = 0;
  let maxHeight = 0;
  const bounds: Bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };

  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const p = pieces[pieceIndex]!;
    const def = p?.def;
    if (!def || typeof def !== "object") continue;
    // 目录/导入数据里的非法长度会让整场统计变成 NaN（导出说明、性能面板都读它）；
    // 逐项跳过非有限值，保持其余模块统计可用。
    const lapLength = Number(def.lapLength);
    const length = Number(def.length);
    if (Number.isFinite(lapLength) && lapLength > 0) totalLength = addFinite(totalLength, lapLength);
    if (Number.isFinite(length) && length > 0) centerlineLength = addFinite(centerlineLength, length);
    if (def.source === "estimate") estimatedPieces += 1;
    if (def.challenge) challengeCount += 1;
    const centerline = Array.isArray(p.samples?.centerline) ? p.samples.centerline : [];
    const sampleCount = centerline.length;
    for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
      const z = centerline[sampleIndex]!.z;
      // 导入数据里的高度剖面可能含 NaN/Infinity；非有限值不参与最高点，
      // 否则 maxHeight 会被污染成 NaN，导出说明与性能面板都读到无效数字。
      if (Number.isFinite(z) && z > maxHeight) maxHeight = z;
    }
    // 彩虹换道器等特殊零件的车道面峰值不在中心线上：中心线走贴地车道，
    // 拱起的车道只在 surfaces 里。统计最高点必须一并扫描，否则最高点显示 0。
    const surfaces = p.samples.surfaces;
    if (Array.isArray(surfaces)) {
      for (let surfaceIndex = 0; surfaceIndex < surfaces.length; surfaceIndex++) {
        const surface = surfaces[surfaceIndex]!;
        const lines = [surface.centerline, surface.left, surface.right];
        for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
          const line = lines[lineIndex];
          if (!Array.isArray(line)) continue;
          for (let sampleIndex = 0; sampleIndex < line.length; sampleIndex++) {
            const z = line[sampleIndex]!.z;
            if (Number.isFinite(z) && z > maxHeight) maxHeight = z;
          }
        }
      }
    }
    // 无采样点的模块（未知 id、空轮廓）会用 ±Infinity 占位，直接并入会把整个外接框污染成无效值。
    const pieceBounds = p.bounds;
    if (pieceBounds && typeof pieceBounds === "object") {
      if (Number.isFinite(pieceBounds.minX) && pieceBounds.minX < bounds.minX) bounds.minX = pieceBounds.minX;
      if (Number.isFinite(pieceBounds.maxX) && pieceBounds.maxX > bounds.maxX) bounds.maxX = pieceBounds.maxX;
      if (Number.isFinite(pieceBounds.minY) && pieceBounds.minY < bounds.minY) bounds.minY = pieceBounds.minY;
      if (Number.isFinite(pieceBounds.maxY) && pieceBounds.maxY > bounds.maxY) bounds.maxY = pieceBounds.maxY;
    }
  }

  const final = Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX)
    && Number.isFinite(bounds.minY) && Number.isFinite(bounds.maxY)
    ? bounds
    : { minX: -width / 2, maxX: width / 2, minY: -width / 2, maxY: width / 2 };
  // 极端但有限的坐标相减仍可能溢出成 Infinity；占地尺寸供导出说明与性能面板展示，
  // 溢出时回退到赛道宽度，保持统计结果始终有限可用。
  const rawWidth = final.maxX - final.minX;
  const rawHeight = final.maxY - final.minY;

  return {
    pieceCount: Array.isArray(track?.pieces) ? track.pieces.length : 0,
    totalLength: round(totalLength),
    centerlineLength: round(centerlineLength),
    estimatedPieces,
    challengeCount,
    maxHeight: round(maxHeight),
    footprint: {
      w: round(Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : width),
      h: round(Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : width),
    },
    bounds: final,
  };
}

function boundsOf(points: Point[]): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let index = 0; index < points.length; index++) {
    const p = points[index]!;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

function round(value: number): number {
  // 极大有限值乘以 100 会溢出成 Infinity；舍入后仍保持有限，避免统计面板显示 Infinity。
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_VALUE / 100) return value;
  return Math.round(value * 100) / 100;
}

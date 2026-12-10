import type { TrackLayout } from "@/core/geom";
import { buildTrackLayout, buildVisualScene, TRACK_CATALOG } from "@/jiangmen/adapter";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { getDefinition } from "@/jiangmen/catalog";
import type { KLPoint, KLVisualScene } from "@/jiangmen/types";
import { bankedCurveVisuals } from "@/jiangmen/visual-layout";

/**
 * 3D 专用场景修正层。
 *
 * 铁律：原江门 Canvas 渲染链路只读，绝不修改。这里拿到 Canvas 正在使用的 KLVisualScene，
 * 复制一份后只在 three.js 侧修正三类「Canvas 画法约定导致 3D 造型失真」的数据：
 * 1. 角度横坡件：Canvas 视觉布局刻意把横向横坡摊平，3D 需恢复各车道的真实高度；
 * 2. 彩虹换道器：五车道目录里中心拱面要恢复黄色与暗金墙顶线；
 * 3. 高断崖：cliffDeckZ 记录的甲板落差要生成可见的 drop-face。
 */

type Correction = { x: number; y: number; dz: number };
type PointLike = KLPoint & { z?: number };

const cache = new WeakMap<TrackLayout, Map<string, KLVisualScene>>();
const pointKey = (moduleId: string, point: PointLike) =>
  `${moduleId}|${point.x.toFixed(3)}|${point.y.toFixed(3)}`;
const distance2d = (a: PointLike, b: PointLike) => Math.hypot(a.x - b.x, a.y - b.y);

function clonePoint(point: PointLike): PointLike {
  return { ...point };
}

function kunlunIdOf(piece: TrackLayout["pieces"][number]): string | undefined {
  return piece.def?.kunlunId ?? (piece.def ? kunlunMatch(piece.def.id)?.id : undefined);
}

/** 从原始求解结果与 Canvas 视觉布局的逐点高度差，恢复横坡件的真实高度 */
function buildBankCorrections(layout: TrackLayout) {
  const solved = buildTrackLayout(layout);
  const visual = bankedCurveVisuals(solved, TRACK_CATALOG);
  const rawByModule = new Map<string, Map<number, typeof solved.meshes[number]>>();
  for (const mesh of solved.meshes) {
    let lanes = rawByModule.get(mesh.moduleId);
    if (!lanes) {
      lanes = new Map();
      rawByModule.set(mesh.moduleId, lanes);
    }
    lanes.set(mesh.laneIndex, mesh);
  }

  const exact = new Map<string, number>();
  const near = new Map<string, Correction[]>();
  for (const mesh of visual.meshes as typeof solved.meshes) {
    const raw = rawByModule.get(mesh.moduleId)?.get(mesh.laneIndex);
    if (!raw) continue;
    const list = near.get(mesh.moduleId) ?? [];
    for (const side of ["left", "right"] as const) {
      const from = mesh[side];
      const to = raw[side];
      for (let index = 0; index < from.length && index < to.length; index++) {
        const dz = (to[index]!.z ?? 0) - (from[index]!.z ?? 0);
        // 0 差值的采样点也必须入表，否则墙/路面端点会退化为最近的别的采样点。
        exact.set(pointKey(mesh.moduleId, from[index]!), dz);
        list.push({ x: from[index]!.x, y: from[index]!.y, dz });
      }
    }
    near.set(mesh.moduleId, list);
  }

  const correct = (moduleId: string, point: PointLike): PointLike => {
    const key = pointKey(moduleId, point);
    const exactDz = exact.get(key);
    let dz = exactDz;
    if (dz === undefined) {
      // 墙顶线相对路面有横向偏移，按最近的路面采样点补偿。
      let best = 1.5;
      for (const candidate of near.get(moduleId) ?? []) {
        const d = Math.hypot(point.x - candidate.x, point.y - candidate.y);
        if (d < best) {
          best = d;
          dz = candidate.dz;
        }
      }
    }
    return dz === undefined ? clonePoint(point) : { ...point, z: (point.z ?? 0) + dz };
  };

  return { correct, moduleIds: new Set(exact.keys()) };
}

function patchScene(scene: KLVisualScene, layout: TrackLayout): KLVisualScene {
  const { correct, moduleIds } = buildBankCorrections(layout);
  const idsWithCorrection = new Set([...moduleIds].map((key) => key.split("|")[0]!));

  const faces = scene.faces.map((face) => {
    const moduleId = face.moduleId ?? "";
    const points = (face.points ?? []).map((point) =>
      idsWithCorrection.has(moduleId) ? correct(moduleId, point) : clonePoint(point),
    );
    return { ...face, points } as typeof face;
  });
  const lines = scene.lines.map((line) => {
    const moduleId = line.moduleId ?? "";
    const points = (line.points ?? []).map((point) =>
      idsWithCorrection.has(moduleId) ? correct(moduleId, point) : clonePoint(point),
    );
    return { ...line, points } as typeof line;
  });
  const supports = (scene.supports ?? []).map((support) => {
    const moduleId = support.moduleId ?? "";
    return {
      ...support,
      from: idsWithCorrection.has(moduleId) ? correct(moduleId, support.from) : clonePoint(support.from),
      to: idsWithCorrection.has(moduleId) ? correct(moduleId, support.to) : clonePoint(support.to),
    };
  });

  // 彩虹：五车道中心拱面的专属配色只能在 3D 场景副本上恢复。
  const rainbowIds = new Set(
    layout.pieces.filter((piece) => kunlunIdOf(piece) === "rainbow-changer").map((piece) => piece.piece.uid),
  );
  if (rainbowIds.size) {
    const centerTop = new Set<string>();
    for (const face of faces) {
      if (!face.moduleId || !rainbowIds.has(face.moduleId) || face.laneIndex !== 2) continue;
      if (face.type === "road") {
        face.color = "#FFBF00";
        face.paintLayer = 1;
      } else if (face.type === "wall") {
        face.color = "#9B790D";
        face.paintLayer = 1;
        if (face.points[2]) centerTop.add(pointKey(face.moduleId, face.points[2]));
        if (face.points[3]) centerTop.add(pointKey(face.moduleId, face.points[3]));
      }
    }
    for (const line of lines) {
      if (!line.moduleId || !rainbowIds.has(line.moduleId)) continue;
      if (line.points?.some((point) => centerTop.has(pointKey(line.moduleId!, point)))) {
        line.color = "#D7A700";
        line.paintLayer = 1;
      }
    }
  }

  // 高断崖：Canvas 把 cliffDeckZ 当作画法提示，3D 必须把它变成真实落差面。
  const cliffByModule = new Map<string, number>();
  for (const piece of layout.pieces) {
    const id = kunlunIdOf(piece);
    if (!id?.startsWith("jump")) continue;
    const deckZ = Number(getDefinition(id)?.cliffDeckZ) || 0;
    if (deckZ > 0) cliffByModule.set(piece.piece.uid, deckZ);
  }
  if (cliffByModule.size) {
    const solved = buildTrackLayout(layout);
    const meshByModule = new Map<string, typeof solved.meshes>();
    for (const mesh of solved.meshes) {
      const list = meshByModule.get(mesh.moduleId) ?? [];
      list.push(mesh);
      meshByModule.set(mesh.moduleId, list);
    }
    const handled = new Set(
      faces.filter((face) => face.type === "drop-face").map((face) => `${face.moduleId}:${face.portName ?? ""}`),
    );
    for (const cliffModule of solved.modules) {
      const deckZ = cliffByModule.get(cliffModule.id);
      if (!deckZ) continue;
      for (const port of ["inlet", "outlet"] as const) {
        const key = `${cliffModule.id}:${port}`;
        if (handled.has(key)) continue;
        const cut = scene.cliffCuts.find((item) => item && distance2d(item, cliffModule[port]) < 0.01);
        if (!cut) continue;
        handled.add(key);
        const meshes = (meshByModule.get(cliffModule.id) ?? []).sort((a, b) => a.laneIndex - b.laneIndex);
        if (!meshes.length) continue;
        const index = port === "inlet" ? 0 : -1;
        const left = meshes[0]!.left.at(index)!;
        const right = meshes.at(-1)!.right.at(index)!;
        const top = [
          { ...clonePoint(left), z: (cut.z ?? 0) + deckZ },
          { ...clonePoint(right), z: (cut.z ?? 0) + deckZ },
        ];
        const bottom = [
          { ...clonePoint(right), z: cut.z ?? 0 },
          { ...clonePoint(left), z: cut.z ?? 0 },
        ];
        faces.push({
          type: "drop-face",
          moduleId: cliffModule.id,
          portName: port,
          points: [...top, ...bottom],
          color: "rgba(201,71,76,0.55)",
          paintLayer: 0,
          strokeEdges: [true, true, true, true],
        } as typeof faces[number]);
        lines.push({
          type: "rail",
          moduleId: cliffModule.id,
          color: "#F08A8E",
          points: top.map(clonePoint),
          depthBias: 0.5,
        } as typeof lines[number]);
      }
    }
  }

  return {
    ...scene,
    faces,
    lines,
    supports,
    ground: (scene.ground ?? []).map(clonePoint),
    roadPrints: (scene.roadPrints ?? []).map((print) => ({ ...print, points: print.points.map(clonePoint) })),
    labels: (scene.labels ?? []).map((label) => ({ ...label, point: label.point ? clonePoint(label.point) : undefined })),
    difficultyLabels: (scene.difficultyLabels ?? []).map((label) => ({
      ...label,
      point: label.point ? clonePoint(label.point) : undefined,
    })),
  };
}

/** 构建只供 three.js 使用的场景副本；原 Canvas 场景对象不会被改动 */
export function buildVisualSceneFor3D(layout: TrackLayout, colorMode: "family" | "height" = "height"): KLVisualScene {
  let byMode = cache.get(layout);
  if (!byMode) {
    byMode = new Map();
    cache.set(layout, byMode);
  }
  const cached = byMode.get(colorMode);
  if (cached) return cached;
  const scene = patchScene(buildVisualScene(layout, colorMode), layout);
  byMode.set(colorMode, scene);
  return scene;
}

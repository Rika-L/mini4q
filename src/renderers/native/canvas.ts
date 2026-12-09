import { buildTrackFaces, mixColor, type TrackFaces } from "@/render3d/geometry";
import { drawLabels, plateFaces, SELECT_COLOR } from "@/render3d/fixed-view";
import { createProjector, fitProjection, PITCH, SCENE_BACKGROUND, sortFaces, YAW } from "@/render3d/isometric";
import type { RenderCanvasOptions } from "../types";

type Vec3 = [number, number, number];

/** 交互期最多绘制的面数，和昆仑画法的 LOD 保持一致 */
const MAX_INTERACTIVE_FACES = 3200;
/** 取景边距（像素） */
const VIEW_PADDING = 28;

/** 自研 Canvas 场景就是一份完整的面数据，构建不依赖昆仑求解器 */
export function prepareNativeScene(layout: Parameters<typeof buildTrackFaces>[0], colorMode: "family" | "height"): TrackFaces {
  return buildTrackFaces(layout, colorMode);
}

/** 拖动时抽稀面，静止后恢复完整精绘 */
export function createNativeInteractiveScene(scene: TrackFaces): TrackFaces {
  if (scene.faces.length <= MAX_INTERACTIVE_FACES) return scene;
  const keep = new Set(["road", "wall", "base", "underside"]);
  const important = scene.faces.filter((face) => keep.has(face.type));
  const rest = scene.faces.filter((face) => !keep.has(face.type));
  const pick = <T,>(list: T[], limit: number): T[] => {
    if (list.length <= limit) return list;
    const step = list.length / limit;
    return Array.from({ length: limit }, (_, index) => list[Math.floor(index * step)]!);
  };
  const remaining = Math.max(0, MAX_INTERACTIVE_FACES - important.length);
  return {
    ...scene,
    faces: [...pick(important, MAX_INTERACTIVE_FACES), ...pick(rest, remaining)],
    labels: [],
  };
}

/** 用自研投影把面画到 Canvas 2D，支持固定视角与自由视角 */
export function drawNativeCanvas(
  ctx: CanvasRenderingContext2D,
  track: TrackFaces,
  width: number,
  height: number,
  options: RenderCanvasOptions,
): void {
  ctx.fillStyle = SCENE_BACKGROUND;
  ctx.fillRect(0, 0, width, height);
  if (track.faces.length === 0) return;

  const projector = createProjector(options.previewYaw ?? YAW, PITCH);
  const plate = plateFaces(track.bounds);
  const all = [...plate, ...track.faces];
  const projected = all.map((face) => face.points.map((point) => projector(point as Vec3)));
  const fit = fitProjection(projected.flat(), width, height, VIEW_PADDING);
  const zoom = options.zoom || 1;
  const viewport = options.viewport || { x: 0, y: 0 };
  const toScreen = (point: { x: number; y: number }) => ({
    x: width / 2 + viewport.x + (point.x * fit.scale + fit.offsetX - width / 2) * zoom,
    y: height / 2 + viewport.y + (point.y * fit.scale + fit.offsetY - height / 2) * zoom,
  });

  const fill = (index: number, color: string) => {
    const points = projected[index]!;
    const first = toScreen(points[0]!);
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < points.length; i++) {
      const at = toScreen(points[i]!);
      ctx.lineTo(at.x, at.y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  plate.forEach((face, index) => fill(index, face.color));

  const { selectedUid } = options;
  const selectedHasArch = selectedUid !== null && track.archUids.has(selectedUid);
  const plateCount = plate.length;
  for (const index of sortFaces(track.faces, projector)) {
    const face = track.faces[index]!;
    const selected = face.pieceUid === selectedUid && face.type === "road";
    fill(plateCount + index, selected ? mixColor(face.color, SELECT_COLOR, selectedHasArch ? 0.08 : 0.6) : face.color);
  }

  if (options.showLabels && !options.interactive) drawLabels(ctx, track.labels, toScreen);
}

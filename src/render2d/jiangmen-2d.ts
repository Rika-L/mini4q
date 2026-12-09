import type { TrackLayout } from "@/core/geom";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { drawTrack2D, type KLCatalogDef, type KLLayout } from "@/jiangmen";
import { buildTrackLayout, TRACK_CATALOG, CM_TO_UNITS, MM_TO_UNITS } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import { surfaceColors } from "@/jiangmen/surface-colors";
import type { Camera, ScreenSize } from "./camera";
import { heightColor } from "./height-color";

/**
 * 把编辑器 2D 画布直接交给江门四驱联盟的 drawTrack2D。
 *
 * 江门四驱联盟原版按自己的单位（1 cm = 1.2 单位）和 y 轴向下坐标绘制；这里提供一个
 * transform，把江门四驱联盟坐标映射回我们的相机（y 轴向上）。模块足迹、高度配色、
 * 车道线、接缝盖片、起跑线和选中高亮都由江门四驱联盟代码生成，不再用我们的通用方块画法。
 */

interface JiangmenDrawInput {
  selectedUid?: string | null;
  /** 多选时的其它选中模块：江门画法用虚线高亮，与主选中的实线区分 */
  selectedUids?: readonly string[];
  showGrid?: boolean;
  colorMode?: "family" | "height";
  /** 使用标准平面足迹（图鉴、缩略图与编辑器 2D 画布均已启用） */
  planFootprint?: boolean;
}

const layoutCache = new WeakMap<TrackLayout, KLLayout>();
const planLayoutCache = new WeakMap<TrackLayout, KLLayout>();
const familyCatalogCache = new WeakMap<TrackLayout, Record<string, KLCatalogDef>>();

const FAMILY_FILL: Record<string, string> = {
  base: "#e2e8f0",
  slope: "#fde68a",
  bank: "#fdba74",
  wave: "#bbf7d0",
  twist: "#bfdbfe",
  changer: "#e9d5ff",
  cliff: "#fecaca",
};

/**
 * 江门四驱联盟在 2D 绘制中按 `databaseShape.lanes` 的局部高度调用 surfaceColor。
 * 这里给每个模块补一份带世界基准高度的 databaseShape，绘制时临时接管取色：
 * 每个顶点的 z 是该点相对入口的局部高度，加上板块入口的世界海拔后得到
 * 「每点真实海拔」，再映射到项目自己的连续渐变。横坡件在标准足迹模式下
 * 已按江门四驱联盟 visualBank 重建为整体倾斜平面高度（z 只随行进方向变化），
 * 因此不会出现内外侧色带。绘制结束立刻恢复，不影响 3D 视图和 Canvas 画法。
 */
type PaintShape = {
  key?: string;
  kind?: string;
  worldBaseZ?: number;
};
type SurfaceColorFn = (shape: PaintShape, z: number, t: number) => string;

const colorModule = surfaceColors as unknown as { surfaceColor: SurfaceColorFn };

const heightLayoutCache = new WeakMap<KLLayout, KLLayout>();

function withWorldBaseZ(layout: KLLayout): KLLayout {
  const cached = heightLayoutCache.get(layout);
  if (cached) return cached;
  const result: KLLayout = {
    ...layout,
    modules: layout.modules.map((module) => ({
      ...module,
      databaseShape: module.databaseShape
        ? ({
            ...module.databaseShape,
            // 江门四驱联盟按车道对象弱引用缓存逐段颜色，换一份对象才能用新的取色函数重算
            lanes: module.databaseShape.lanes.map((lane) => ({
              left: [...lane.left],
              right: [...lane.right],
            })),
            // 江门四驱联盟给 z 已含 databaseShape.originZ。只有模块被垫到高于自身基准时才补差值；
            // 瀑布坡(originZ=450)放在赛道 450mm 处补偿为 0，保持 450→0 的下坡渐变，
            // 单模型放地面时也不会被减成负高度。
            worldBaseZ: Math.max(0, (module.inlet.z ?? 0) / MM_TO_UNITS - (module.databaseShape?.originZ ?? 0)),
          } as KLCatalogDef["databaseShape"])
        : undefined,
    })),
  };
  heightLayoutCache.set(layout, result);
  return result;
}

function withHeightSurfaceColor<T>(draw: () => T): T {
  const original = colorModule.surfaceColor;
  colorModule.surfaceColor = (shape, z, t) => {
    // 起跑线彩虹、断崖红色是语义标识，保持江门四驱联盟原样
    if (shape.key === "start" || shape.kind === "cliff") return original(shape, z, t);
    // 每点真实海拔 = 模块入口世界海拔 + 该点相对入口的局部高度。
    // 标准足迹模式下横坡件的 z 已按江门四驱联盟 visualBank 重算为整体倾斜平面高度
    // （只随沿行进方向的位置变化）；坡道的 z 同样是沿行进方向的抬升。
    return heightColor((shape.worldBaseZ ?? 0) + z);
  };
  try {
    return draw();
  } finally {
    colorModule.surfaceColor = original;
  }
}

function familyCatalog(layout: TrackLayout): Record<string, KLCatalogDef> {
  const cached = familyCatalogCache.get(layout);
  if (cached) return cached;
  const tones = new Map<string, string>();
  for (const piece of layout.pieces) {
    const id = piece.def?.kunlunId ?? (piece.def && kunlunMatch(piece.def.id)?.id);
    if (id && piece.def?.tone) tones.set(id, piece.def.tone);
  }
  const result = Object.fromEntries(
    Object.entries(TRACK_CATALOG).map(([id, def]) => {
      const tone = tones.get(id) ?? "base";
      const shape = def.databaseShape;
      return [
        id,
        {
          ...def,
          databaseShape: { ...shape, heightColor: false, color: FAMILY_FILL[tone] ?? FAMILY_FILL.base },
        } as KLCatalogDef,
      ];
    }),
  );
  familyCatalogCache.set(layout, result);
  return result;
}

export function drawJiangmenTrack2D(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
  input: JiangmenDrawInput = {},
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cache = input.planFootprint ? planLayoutCache : layoutCache;
  let klLayout = cache.get(layout);
  if (!klLayout) {
    klLayout = input.planFootprint ? buildTrackLayout(layout, PLAN_CATALOG) : buildTrackLayout(layout);
    cache.set(layout, klLayout);
  }
  const drawCatalog = input.planFootprint ? PLAN_CATALOG : TRACK_CATALOG;

  // 江门四驱联盟原生 2D 坐标系 y 向下（toScreen: y = u + p.y·f）。编辑器世界坐标 y 也按江门四驱联盟方向
  // 解释，因此这里直接用正号映射，保证 2D 与 Canvas（江门四驱联盟 3D 投影）手性一致，
  // 彩虹换道器等非对称零件的贴地车道不会因多翻一次 y 而跑到另一侧。
  const toScreen = (p: { x: number; y: number; z?: number }) => ({
    x: size.width / 2 + (p.x / CM_TO_UNITS - camera.x) * camera.scale,
    y: size.height / 2 + (p.y / CM_TO_UNITS - camera.y) * camera.scale,
  });
  const toWorld = (p: { x: number; y: number }) => ({
    x: ((p.x - size.width / 2) / camera.scale) * CM_TO_UNITS,
    y: ((p.y - size.height / 2) / camera.scale) * CM_TO_UNITS,
  });

  const heightMode = input.colorMode !== "family";
  const draw = () => drawTrack2D(
    ctx,
    size.width,
    size.height,
    heightMode ? withWorldBaseZ(klLayout) : klLayout,
    heightMode ? drawCatalog : familyCatalog(layout),
    {
      transform: { scale: camera.scale / CM_TO_UNITS, toScreen, toWorld },
      zoom: camera.scale,
      viewport: { x: 0, y: 0 },
      showGrid: input.showGrid ?? true,
      showConnections: false,
      showDifficultyLabels: false,
      overlay: false,
      emptyState: false,
      replacementTargetIds: input.selectedUids?.length ? [...input.selectedUids] : [],
      selectedModuleId: input.selectedUid ?? "",
    },
  );

  if (heightMode) withHeightSurfaceColor(draw);
  else draw();
}

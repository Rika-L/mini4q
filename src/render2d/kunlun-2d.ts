import type { TrackLayout } from "@/core/geom";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { drawTrack2D, type KLCatalogDef, type KLLayout } from "@/kunlun";
import { buildKunlunLayout, KUNLUN_CATALOG, CM_TO_UNITS } from "@/kunlun/adapter";
import type { Camera, ScreenSize } from "./camera";

/**
 * 把编辑器 2D 画布直接交给昆仑的 drawTrack2D。
 *
 * 昆仑原版按自己的单位（1 cm = 1.2 单位）和 y 轴向下坐标绘制；这里提供一个
 * transform，把昆仑坐标映射回我们的相机（y 轴向上）。模块足迹、高度配色、
 * 车道线、接缝盖片、起跑线和选中高亮都由昆仑代码生成，不再用我们的通用方块画法。
 */

interface KunlunDrawInput {
  selectedUid?: string | null;
  showGrid?: boolean;
  colorMode?: "family" | "height";
}

const layoutCache = new WeakMap<TrackLayout, KLLayout>();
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

function familyCatalog(layout: TrackLayout): Record<string, KLCatalogDef> {
  const cached = familyCatalogCache.get(layout);
  if (cached) return cached;
  const tones = new Map<string, string>();
  for (const piece of layout.pieces) {
    const id = piece.def?.kunlunId ?? (piece.def && kunlunMatch(piece.def.id)?.id);
    if (id && piece.def?.tone) tones.set(id, piece.def.tone);
  }
  const result = Object.fromEntries(
    Object.entries(KUNLUN_CATALOG).map(([id, def]) => {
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

export function drawKunlunTrack2D(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
  input: KunlunDrawInput = {},
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let klLayout = layoutCache.get(layout);
  if (!klLayout) {
    klLayout = buildKunlunLayout(layout);
    layoutCache.set(layout, klLayout);
  }

  const toScreen = (p: { x: number; y: number; z?: number }) => ({
    x: size.width / 2 + (p.x / CM_TO_UNITS - camera.x) * camera.scale,
    y: size.height / 2 - (p.y / CM_TO_UNITS - camera.y) * camera.scale,
  });
  const toWorld = (p: { x: number; y: number }) => ({
    x: ((p.x - size.width / 2) / camera.scale) * CM_TO_UNITS,
    y: (-(p.y - size.height / 2) / camera.scale) * CM_TO_UNITS,
  });

  drawTrack2D(
    ctx,
    size.width,
    size.height,
    klLayout,
    input.colorMode === "family" ? familyCatalog(layout) : KUNLUN_CATALOG,
    {
      transform: { scale: camera.scale / CM_TO_UNITS, toScreen, toWorld },
      zoom: camera.scale,
      viewport: { x: 0, y: 0 },
      showGrid: input.showGrid ?? true,
      showConnections: false,
      showDifficultyLabels: false,
      overlay: false,
      emptyState: false,
      replacementTargetIds: [],
      selectedModuleId: input.selectedUid ?? "",
    },
  );
}

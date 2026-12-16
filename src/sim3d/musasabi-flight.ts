import type { KLVisualScene } from "@/jiangmen/types";
import type { Vec3 } from "./freebody-types";

/**
 * 飞鼠换道器的飞行区描述。飞鼠坡道是叠在五条主车道之上的额外路面
 * （laneIndex 5/6），其端点不与主车道共享，因此普通引导线不会经过它们。
 * 本模块从 scene 的路面数据里识别这两条坡道，供物理层做起跳 / 落地判定，
 * 而不改动 scene 数据结构（渲染快照保持稳定）。
 */
export interface FlightZone {
  moduleId: string;
  /** 起跳坡顶端（世界米）。车越过此处即进入飞行。 */
  launch: Vec3;
  /** 起跳坡底端（入口）中心。 */
  launchStart: Vec3;
  /** 落地坡入口（高位）中心。 */
  land: Vec3;
  /** 落地坡出口（地面）中心。 */
  landEnd: Vec3;
  /** 坡道顶面高度（世界米）。 */
  rampTopY: number;
  /** 起跳坡从上到下的所有面中心（世界米，按 x 排序），用于引导车爬坡。 */
  launchPath: Vec3[];
  /** 落地坡从高端到低端的所有面中心（世界米，按 x 排序），用于落地后下坡。 */
  landPath: Vec3[];
  /** 落地坡的车道索引（通常为 6）。 */
  landLane: number;
}

const faceCenter = (face: KLVisualScene["faces"][number]): Vec3 => {
  const points = face.points;
  let x = 0, y = 0, z = 0;
  for (const point of points) {
    x += point.x;
    y += point.z ?? 0;
    z += point.y;
  }
  const scale = 0.01 / points.length;
  return { x: x * scale, y: y * scale, z: z * scale };
};

/**
 * 在 scene 中识别飞鼠飞行区。判定条件（同时满足，避免误伤其它零件）：
 * - 同一 moduleId 下存在 laneIndex >= 5 的 road 面（额外坡道）
 * - 这些面高度从 ~0 升到明显高位再回到 ~0（双端起伏）
 */
export function findMusasabiFlightZones(scene: KLVisualScene): FlightZone[] {
  const byModule = new Map<string, Map<number, KLVisualScene["faces"]>>();
  // 场景容器/面列表可能来自损坏的导入或持久化数据；先校验再遍历，
  // 畸形输入按无飞行区处理，让车辆回退到默认出生点。
  if (!scene || typeof scene !== "object" || Array.isArray(scene)) return [];
  if (!Array.isArray(scene.faces)) return [];
  for (const face of scene.faces) {
    if (!face || typeof face !== "object") continue;
    if (face.type !== "road" || face.drivable === false || face.laneIndex === undefined || face.laneIndex < 5) continue;
    if (!face.moduleId) continue;
    let lanes = byModule.get(face.moduleId);
    if (!lanes) byModule.set(face.moduleId, (lanes = new Map()));
    const faces = lanes.get(face.laneIndex) ?? [];
    faces.push(face);
    lanes.set(face.laneIndex, faces);
  }

  const zones: FlightZone[] = [];
  for (const [moduleId, lanes] of byModule) {
    const extraLanes = [...lanes.entries()].sort((a, b) => a[0] - b[0]);
    const launchLanes = extraLanes.length > 0 ? [extraLanes[0]!] : [];
    const landLanes = extraLanes.length > 1 ? [extraLanes[1]!] : [];
    if (!launchLanes.length || !landLanes.length) continue;

    const ordered = (faces: KLVisualScene["faces"]): Vec3[] =>
      faces.filter((face) => Array.isArray(face?.points) && face.points.length > 0).map(faceCenter).sort((a, b) => a.x - b.x);
    const launch = ordered(launchLanes[0]![1]);
    const land = ordered(landLanes[0]![1]);
    if (launch.length < 2 || land.length < 2) continue;

    const launchStart = launch[0]!;
    const launchEnd = launch[launch.length - 1]!;
    const landStart = land[0]!;
    const landEnd = land[land.length - 1]!;
    const rampTopY = Math.max(launchEnd.y, landStart.y);
    // 必须是抬升的双端起伏，且起跳坡在落地坡之前。
    if (rampTopY < 0.05 || launchEnd.x >= landStart.x) continue;

    zones.push({ moduleId, launch: launchEnd, launchStart, land: landStart, landEnd, rampTopY, launchPath: launch, landPath: land, landLane: landLanes[0]![0] });
  }
  return zones;
}

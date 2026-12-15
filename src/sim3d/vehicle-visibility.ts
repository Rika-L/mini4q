import type { SimCameraMode } from "./freebody-types";

/** 车体模型仅在车载视角隐藏；供 Vehicle 订阅，确保切换视角时重新渲染。 */
export function selectVehicleModelVisible(state: { cameraMode: SimCameraMode }): boolean {
  // 状态可能来自损坏的快照/选择器入参；非对象容器按普通视角处理，
  // 保持车体可见，避免渲染选择器抛错中断整帧。
  if (!state || typeof state !== "object") return true;
  return state.cameraMode !== "onboard";
}

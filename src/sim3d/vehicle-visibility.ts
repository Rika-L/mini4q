import type { SimCameraMode } from "./freebody-types";

/** 车体模型仅在车载视角隐藏；供 Vehicle 订阅，确保切换视角时重新渲染。 */
export function selectVehicleModelVisible(state: { cameraMode: SimCameraMode }): boolean {
  return state.cameraMode !== "onboard";
}

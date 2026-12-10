/**
 * 3D 刚体模拟的数据类型。
 *
 * 与 2D 模拟（src/sim）完全独立：3D 侧使用 Rapier 刚体物理，
 * 位置、速度、姿态都来自物理世界，不共享任何 2D 状态。
 * 单位：three.js 世界坐标（米），时间秒。
 */

/** 车辆调校参数，全部为估计值，只保证趋势正确 */
export interface Sim3dParams {
  /** 车重（g），规则下限 90 g */
  massG: number;
  /** 引擎力（N），按后轮驱动力计算 */
  engineForce: number;
  /** 松开油门时的制动力（N） */
  brakeForce: number;
  /** 轮子与路面的摩擦系数 */
  wheelFriction: number;
  /** 悬挂刚度 */
  suspensionStiffness: number;
  /** 导轮横向摩擦，越大越贴墙 */
  rollerFriction: number;
  /** 导轮半径（cm） */
  rollerRadiusCm: number;
}

export const DEFAULT_SIM3D_PARAMS: Sim3dParams = {
  massG: 150,
  engineForce: 30,
  brakeForce: 4,
  wheelFriction: 1.6,
  suspensionStiffness: 90,
  rollerFriction: 0.85,
  rollerRadiusCm: 1.2,
};

/** 相机模式：自由环绕 / 第三人称跟随 / 车载第一人称 */
export type Sim3dCameraMode = "orbit" | "follow" | "onboard";

/** 模拟事件类型 */
export type Sim3dEventType = "collision" | "airborne" | "rollover" | "offtrack" | "lap";

export interface Sim3dEvent {
  type: Sim3dEventType;
  t: number;
  /** 事件发生的模块 uid（可定位到零件） */
  uid: string | null;
  /** 车身速度（m/s） */
  speed: number;
  /** 碰撞冲量或翻滚角等附加信息 */
  magnitude?: number;
}

/** 一帧回放数据 */
export interface Sim3dFrame {
  t: number;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  speed: number;
  uid: string | null;
}

/** 相机跟随状态，由物理循环写入，不进入 React 状态避免每帧重渲染 */
export interface Sim3dTelemetry {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  speed: number;
  airborne: boolean;
  uid: string | null;
  t: number;
}

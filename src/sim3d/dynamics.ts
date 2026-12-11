/**
 * 3D 小车纵向动力学：由马达推力、阻力与坡度重力积分车速。
 *
 * 迷你四驱车没有转向输入，沿车道路径前进；但速度是真正的物理量：
 *   a = (F_motor - k·v²)/m - g·sin(θ)
 * 上坡掉速、下坡加速，电耗尽后靠惯性滑行，坡度过大时停车。
 *
 * 纯 TS，无 React/three 依赖，可单独单测。
 */

export interface DynamicsParams {
  /** 车重 kg */
  massKg: number;
  /** 马达驱动力 N */
  engineForce: number;
  /** 二次阻力系数（由终速反推） */
  dragK: number;
  /** 滚动阻力 N */
  rollingResistance: number;
  /** 重力加速度 m/s² */
  gravity: number;
  /** 最高速度 m/s */
  maxSpeed: number;
}

export interface DynamicsState {
  /** 沿路径弧长 m */
  distance: number;
  /** 速度 m/s */
  speed: number;
  /** 当前坡度（dy/ds） */
  slope: number;
  /** 是否腾空 */
  airborne: boolean;
}

export const DEFAULT_DYNAMICS: DynamicsParams = {
  massKg: 0.15,
  engineForce: 0.35,
  dragK: 0.02,
  rollingResistance: 0.05,
  gravity: 9.81,
  maxSpeed: 5,
};

/** 由目标终速反推阻力系数：F = k·v² */
export function dragCoefficient(engineForce: number, targetSpeed: number): number {
  return engineForce / Math.max(0.01, targetSpeed * targetSpeed);
}

/**
 * 推进一步。
 * @param slope 当前坡度 dy/ds（上坡为正）
 * @param powered 是否有动力（播放中）
 * @param dt 时间步 s
 */
export function stepDynamics(
  state: DynamicsState,
  params: DynamicsParams,
  slope: number,
  powered: boolean,
  dt: number,
): DynamicsState {
  const sinTheta = slope / Math.sqrt(1 + slope * slope);
  const drive = powered ? params.engineForce : 0;
  const drag = params.dragK * state.speed * state.speed;
  const rolling = state.speed > 0.01 ? params.rollingResistance : 0;
  const gravityComponent = params.gravity * sinTheta;
  const acceleration = (drive - drag - rolling) / params.massKg - gravityComponent;

  // 腾空时无驱动力、无滚阻，只有重力沿切线的分量
  const actualAcceleration = state.airborne ? -gravityComponent : acceleration;
  let speed = Math.max(0, Math.min(params.maxSpeed, state.speed + actualAcceleration * dt));

  // 停车阈值：极低速且加速度为负时归零，避免抖动
  if (speed < 0.02 && actualAcceleration <= 0) speed = 0;

  return {
    distance: state.distance + speed * dt,
    speed,
    slope,
    airborne: state.airborne,
  };
}

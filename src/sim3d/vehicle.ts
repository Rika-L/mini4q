import type { KLVisualScene } from "@/jiangmen/types";
import { CollisionWorld, UNIT_SCALE } from "./collision";
import { CorridorGuide } from "./corridor";
import { findMusasabiFlightZones, type FlightZone } from "./musasabi-flight";
import {
  DEFAULT_PHYSICS_PARAMS,
  type PhysicsParams,
  type VehicleEvent,
  type VehicleState,
  type Vec3,
} from "./freebody-types";
import { stepDynamics, surfaceFrame, type DynamicsInput, type DynamicsOutput, type SurfaceFrame } from "./vehicle-dynamics";
import { clamp } from "@/lib/math";
import { angleDelta } from "@/lib/angle";

function physicsParamsPatchEqual(
  a: Partial<PhysicsParams>,
  b: Partial<PhysicsParams>,
): boolean {
  const keys = Object.keys(DEFAULT_PHYSICS_PARAMS) as Array<keyof PhysicsParams>;
  return keys.every((key) => a[key] === b[key]);
}

const RIDE_HEIGHT = 0.045;
const BODY_RADIUS = 0.05;
const WHEELBASE = 0.09;
const FIXED_STEP = 1 / 240;
const MAX_GUIDE_YAW_RATE = 4;
/** Cap on the wall-tangent correction rate; slightly softer than the guide. */
const MAX_WALL_TANGENT_YAW_RATE = 3;
const MIN_STEER_SPEED = 0.6;
const STEER_FADE_SPEED = 0.05;
const PREVENTIVE_WALL_LOOKAHEAD = 0.9;
const PREVENTIVE_WALL_BLEND = 0.45;
const SOFT_WALL_IMPULSE = 0.6;
/** Preserve a little of the along-wall speed when a powered car is pressed
 * into a corner by two opposing rails. */
const CORNER_WALL_SPEED_FLOOR = 0.45;
/** Along-wall acceleration used for ordinary wall assistance. */
const CORNER_WALL_ASSIST_GAIN = 1.6;
/** Faster acceleration only while the post-impact recovery window is active. */
const CORNER_WALL_RECOVERY_GAIN = 4;
const GROUND_SNAP = 0.055;
/** 飞鼠飞行：车速低于该值无法起跳（掉坑），高于该值飞过头。 */
const MUSASABI_MIN_LAUNCH_SPEED = 2.0;
const MUSASABI_MAX_LAUNCH_SPEED = 5.5;
/** 起跳坡顶端到落地的最大滞空，超过按出界处理。 */
const MUSASABI_MAX_FLIGHT_TIME = 1.5;
/** Cap on vertical velocity injected by following a slope, both on the ground
 * and when landing. A short steep changer ramp is a guide feature, not a
 * launch ramp; an uncapped projection threw the car metres into the air. */
const MAX_SURFACE_FOLLOW_RATE = 0.55;
/** Visual body roll per m/s^2 of cornering acceleration; saturates at MAX_VISUAL_TILT. */
const ROLL_PER_LATERAL_ACCEL = 0.025;
/** How strongly excess cornering demand is converted into speed loss. */
const CORNER_SCRUB_RATE = 0.4;
export const MAX_VISUAL_TILT = Math.PI / 18;
/** Maximum chassis yaw-change per fixed substep, shared by all steering sources. */
const MAX_YAW_STEP = 3.2 / 240;
const dynamicsInput: DynamicsInput = {
  forwardSpeed: 0,
  lateralSpeed: 0,
  yawRate: 0,
  wheelbase: WHEELBASE,
  powered: false,
  braking: false,
  surface: null,
  params: DEFAULT_PHYSICS_PARAMS,
  dt: FIXED_STEP,
};
const makeSurfaceFrameScratch = (): SurfaceFrame => ({
  forward: { x: 0, z: 0 },
  normal: { x: 0, y: 0, z: 0 },
  slope: 0,
  lateralNormal: 0,
  lateralSlope: 0,
});
/** wallProgressIntent/guideTargetYaw 均未就绪时的航向回退，读后即弃，跨步复用。 */
const guideIntentFallbackScratch: Vec3 = { x: 0, y: 0, z: 0 };
/** 子步内的航向基向量：仅在 step 内同步消费，跨子步复用避免每步两次分配。 */
const stepForwardScratch: Vec3 = { x: 0, y: 0, z: 0 };
const stepRightScratch: Vec3 = { x: 0, y: 0, z: 0 };
/** 引导转向后的航向基向量：覆盖 step 内同名的局部引用，跨子步复用。 */
const steeredForwardScratch: Vec3 = { x: 0, y: 0, z: 0 };
const steeredRightScratch: Vec3 = { x: 0, y: 0, z: 0 };
/** 墙面求解结果在单个子步内同步读取，不跨步持有。 */
const wallResolutionScratch = {
  contacts: 0,
  uid: null as string | null,
  normal: null as { x: number; y: number; z: number } | null,
  impulse: 0,
};
/** 动力学输出在每子步内同步消费，跨子步复用避免每步分配结果对象。 */
const dynamicsOutputScratch: DynamicsOutput = {
  forwardSpeed: 0,
  lateralSpeed: 0,
  yawAcceleration: 0,
  longitudinalAcceleration: 0,
  lateralAcceleration: 0,
  lateralGripLimit: 0,
  slipping: false,
};

const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);

/**
 * Vertical velocity needed to keep the wheels on a sloped road. Both the
 * grounded step and the post-collision landing projection must use the same
 * calculation; letting them drift apart caused landings to inject a different
 * climb rate than steady driving over the same ramp.
 */
export function surfaceFollowRate(forwardSpeed: number, surface: { slope: number; lateralSlope?: number }, lateralSpeed = 0): number {
  // 路面帧可能来自损坏的导入/遥测数据；非对象按零坡度处理，不注入 NaN 垂直速度。
  if (!surface || typeof surface !== "object") return 0;
  // surface.slope is n·forward / n.y, positive downhill, so the road's height
  // gradient along travel is -slope. The cap lets a short crest release the
  // car into flight instead of injecting an unbounded vertical velocity.
  const safeForwardSpeed = Number.isFinite(forwardSpeed) ? forwardSpeed : 0;
  const safeLateralSpeed = Number.isFinite(lateralSpeed) ? lateralSpeed : 0;
  const slope = Number.isFinite(surface.slope) ? surface.slope : 0;
  const lateralSlope = Number.isFinite(surface.lateralSlope) ? surface.lateralSlope! : 0;
  const verticalRate = -safeForwardSpeed * slope + safeLateralSpeed * lateralSlope;
  // 速度或坡度可能来自发散的子步/导入数据；非有限值会让垂直速度变 NaN 并污染整车状态。
  if (!Number.isFinite(verticalRate)) return 0;
  const rate = clamp(verticalRate, -MAX_SURFACE_FOLLOW_RATE, MAX_SURFACE_FOLLOW_RATE);
  return rate === 0 ? 0 : rate;
}


interface RoadFacePose {
  center: Vec3;
  nearSide: Vec3;
  farSide: Vec3;
  yaw: number;
}

export interface RenderPose {
  position: Vec3;
  quaternion: [number, number, number, number];
  pitch: number;
  roll: number;
}

const roadFacePoseScratch: RoadFacePose = {
  center: { x: 0, y: 0, z: 0 },
  nearSide: { x: 0, y: 0, z: 0 },
  farSide: { x: 0, y: 0, z: 0 },
  yaw: 0,
};

function roadFacePose(face: KLVisualScene["faces"][number], out: RoadFacePose = roadFacePoseScratch): RoadFacePose | null {
  if (!face || typeof face !== "object" || face.type !== "road") return null;
  const raw: unknown = face.points;
  if (!Array.isArray(raw) || raw.length < 4) return null;
  // 出生面可能来自导入/调试数据；非有限顶点会让中心与航向变成 NaN，
  // 进而把出生位姿永久写成 NaN。跳过这类面，让选面回退到有效候选。
  for (let index = 0; index < 4; index++) {
    const point = raw[index]!;
    if (!point || typeof point !== "object" ||
        !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) return null;
  }
  const p0x = raw[0]!.x * UNIT_SCALE, p0y = (raw[0]!.z ?? 0) * UNIT_SCALE, p0z = raw[0]!.y * UNIT_SCALE;
  const p1x = raw[1]!.x * UNIT_SCALE, p1y = (raw[1]!.z ?? 0) * UNIT_SCALE, p1z = raw[1]!.y * UNIT_SCALE;
  const p2x = raw[2]!.x * UNIT_SCALE, p2y = (raw[2]!.z ?? 0) * UNIT_SCALE, p2z = raw[2]!.y * UNIT_SCALE;
  const p3x = raw[3]!.x * UNIT_SCALE, p3y = (raw[3]!.z ?? 0) * UNIT_SCALE, p3z = raw[3]!.y * UNIT_SCALE;
  const center = out.center;
  center.x = (((p0x + p1x) + p2x) + p3x) * 0.25;
  center.y = (((p0y + p1y) + p2y) + p3y) * 0.25;
  center.z = (((p0z + p1z) + p2z) + p3z) * 0.25;
  const nearSide = out.nearSide;
  nearSide.x = (p0x + p3x) * 0.5;
  nearSide.y = (p0y + p3y) * 0.5;
  nearSide.z = (p0z + p3z) * 0.5;
  const farSide = out.farSide;
  farSide.x = (p1x + p2x) * 0.5;
  farSide.y = (p1y + p2y) * 0.5;
  farSide.z = (p1z + p2z) * 0.5;
  const directionX = farSide.x - nearSide.x;
  const directionZ = farSide.z - nearSide.z;
  out.yaw = Math.hypot(directionX, directionZ) > 1e-6 ? Math.atan2(directionX, directionZ) : 0;
  return out;
}

function cloneRoadFacePose(pose: RoadFacePose): RoadFacePose {
  return {
    center: { ...pose.center },
    nearSide: { ...pose.nearSide },
    farSide: { ...pose.farSide },
    yaw: pose.yaw,
  };
}

/**
 * Spawn only from visible road geometry. Lane selects a starting surface;
 * after reset the car is a free body and does not follow a lane path.
 */
export function startPoseForLane(
  scene: KLVisualScene,
  lane: number,
  options: { startUid?: string; hint?: { x: number; z: number } } = {},
): { position: Vec3; yaw: number } | null {
  // 场景容器可能来自损坏的导入/props；先校验对象类型再读取面列表，
  // 畸形输入按无可用出生面处理，让调用方回退到默认出生点。
  if (!scene || typeof scene !== "object" || Array.isArray(scene)) return null;
  // 场景面列表可能来自损坏的导入数据；非数组容器不能参与索引遍历，
  // 否则读取下标会触发 Proxy getter 抛错，令出生点选择中断。
  const allFaces = Array.isArray(scene.faces) ? scene.faces : [];
  const target = options.hint ?? { x: 0, z: 0 };
  // hint 可能来自导入/调试面板；非有限坐标会让所有候选距离变成 NaN，
  // 使第一个出生面被误选为最近面。回退到默认原点保持确定性。
  const goal = Number.isFinite(target.x) && Number.isFinite(target.z) ? target : { x: 0, z: 0 };
  const startUid = options.startUid;
  const nearest = (accept: (face: KLVisualScene["faces"][number]) => boolean): RoadFacePose | null => {
    // 单趟扫描取最近的出生面，省去 filter/map/filter 中间数组与整表排序。
    let bestScore = Infinity;
    let selected: RoadFacePose | null = null;
    const pose = roadFacePoseScratch;
    for (let faceIndex = 0; faceIndex < allFaces.length; faceIndex++) {
      const face = allFaces[faceIndex]!;
      if (!accept(face)) continue;
      if (!roadFacePose(face, pose)) continue;
      const score = Math.hypot(pose.nearSide.x - goal.x, pose.nearSide.z - goal.z);
      if (selected === null || score < bestScore) {
        selected = cloneRoadFacePose(pose);
        bestScore = score;
      }
    }
    return selected;
  };
  const selected =
    nearest((face) =>
      face != null &&
      (face.laneIndex === lane || (face.laneIndex === undefined && lane === 2)) &&
      (startUid == null || face.moduleId === startUid),
    ) ?? nearest((face) => face != null && face.laneIndex === lane && (startUid == null || face.moduleId === startUid));
  if (!selected) return null;
  return {
    position: { x: selected.center.x, y: selected.center.y + RIDE_HEIGHT, z: selected.center.z },
    yaw: selected.yaw,
  };
}

/** Backward-compatible middle-lane spawn for tests and callers without a track context. */
export function startPoseFromScene(scene: KLVisualScene): { position: Vec3; yaw: number } | null {
  return startPoseForLane(scene, 2);
}

/** Orientation quaternion from yaw/pitch/roll (YXZ order). */
export function stateQuaternion(state: VehicleState): [number, number, number, number] {
  // 姿态可能来自损坏的反序列化快照；非对象状态容器读取角度会抛错，
  // 与 writeStateQuaternion 一致按零角度回退到单位四元数。
  const source = state && typeof state === "object" ? state : null;
  const halfYaw = (source && Number.isFinite(source.yaw) ? source.yaw : 0) / 2;
  const halfPitch = (source && Number.isFinite(source.pitch) ? source.pitch : 0) / 2;
  const halfRoll = (source && Number.isFinite(source.roll) ? source.roll : 0) / 2;
  return orientationQuaternion(halfYaw, halfPitch, halfRoll);
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function orientationQuaternion(halfYaw: number, halfPitch: number, halfRoll: number): [number, number, number, number] {
  const out: [number, number, number, number] = [0, 0, 0, 0];
  writeOrientationQuaternion(halfYaw, halfPitch, halfRoll, out);
  return out;
}

function writeOrientationQuaternion(
  halfYaw: number,
  halfPitch: number,
  halfRoll: number,
  out: [number, number, number, number],
): void {
  const cy = Math.cos(halfYaw), sy = Math.sin(halfYaw);
  const cp = Math.cos(halfPitch), sp = Math.sin(halfPitch);
  const cr = Math.cos(halfRoll), sr = Math.sin(halfRoll);
  out[0] = sp * cy * cr + cp * sy * sr;
  out[1] = cp * sy * cr - sp * cy * sr;
  out[2] = cy * cp * sr - sy * sp * cr;
  out[3] = cy * cp * cr + sy * sp * sr;
}

function writeStateQuaternion(state: VehicleState, out: [number, number, number, number]): void {
  // 姿态可能来自数值发散的子步；非有限角度会让四元数全部变成 NaN，
  // 渲染首帧与传送快照都经过这里。与 stateQuaternion 一致按 0 处理。
  const halfYaw = (Number.isFinite(state.yaw) ? state.yaw : 0) / 2;
  const halfPitch = (Number.isFinite(state.pitch) ? state.pitch : 0) / 2;
  const halfRoll = (Number.isFinite(state.roll) ? state.roll : 0) / 2;
  writeOrientationQuaternion(halfYaw, halfPitch, halfRoll, out);
}

export class VehicleSimulation {
  readonly world: CollisionWorld;
  readonly guide: CorridorGuide;
  private spawn: { position: Vec3; yaw: number } | null = null;
  private state: VehicleState;
  private params: PhysicsParams;
  private lastParamsPatch: Partial<PhysicsParams> | null = null;
  private powered = false;
  private braking = false;
  private accumulator = 0;
  private lastWallEvent = -Infinity;
  private lastLandingEvent = -Infinity;
  private lastAirborneEvent = -Infinity;
  private lastSurfaceNormal: Vec3 = { x: 0, y: 1, z: 0 };
  private corneringGripLimit = 0;
  private lowSpeedTime = 0;
  private guideSuppressedUntil = -Infinity;
  private guideTargetYaw: number | null = null;
  private wallRecoveryUntil = -Infinity;
  private reverseRecoveryTime = 0;
  private wallProgressIntent: { x: number; z: number } | null = null;
  private nextWallIntentRefresh = -Infinity;
  private frameWallContacts = 0;
  private frameWallImpulse = 0;
  /** 飞鼠段飞行状态：null 表示正常贴地行驶。 */
  private flight: {
    zone: FlightZone;
    phase: "air" | "landing";
  } | null = null;
  private readonly flightZones: FlightZone[];
  /** 复用每帧事件缓冲，避免 update() 逐帧分配数组。 */
  private readonly frameEventsScratch: VehicleEvent[] = [];
  private prevStepPose: { position: Vec3; yaw: number; pitch: number; roll: number } | null = null;
  private readonly prevStepPoseScratch: { position: Vec3; yaw: number; pitch: number; roll: number } = {
    position: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    roll: 0,
  };
  /** 三处 surfaceFrame 结果都在本子步内同步消费，跨子步复用避免每次分配。 */
  private readonly surfaceScratch = makeSurfaceFrameScratch();
  private readonly finalSurfaceScratch = makeSurfaceFrameScratch();
  private readonly landingSurfaceScratch = makeSurfaceFrameScratch();

  constructor(scene: KLVisualScene, params: Partial<PhysicsParams> = {}, guide?: CorridorGuide) {
    this.world = new CollisionWorld(scene);
    this.flightZones = findMusasabiFlightZones(scene);
    this.guide = guide ?? CorridorGuide.build(scene);
    this.params = { ...DEFAULT_PHYSICS_PARAMS, ...params };
    const start = startPoseFromScene(scene);
    this.spawn = start ? { position: { ...start.position }, yaw: start.yaw } : null;
    this.state = {
      position: start?.position ?? { x: 0, y: RIDE_HEIGHT, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: start?.yaw ?? 0,
      yawRate: 0,
      pitch: 0,
      roll: 0,
      grounded: true,
      airborneTime: 0,
      speed: 0,
      distance: 0,
      time: 0,
      uid: null,
      laneIndex: null,
      surfaceY: (start?.position.y ?? RIDE_HEIGHT) - RIDE_HEIGHT,
      guideYawDelta: 0,
      wallVelocityYawDelta: 0,
      wallTangentYawDelta: 0,
      wallContacts: 0,
      wallImpulse: 0,
      guideSuppressed: false,
      lateralGripLimit: 0,
      slipping: false,
      braking: false,
    };
  }

  getState(): VehicleState {
    const out: VehicleState = {
      ...this.state,
      position: { ...this.state.position },
      velocity: { ...this.state.velocity },
    };
    this.writeState(out);
    return out;
  }

  /** 写入调用方复用的状态对象，位置与速度原地更新，避免 useFrame 每帧分配。 */
  writeState(out: VehicleState): void {
    const state = this.state;
    out.position.x = state.position.x;
    out.position.y = state.position.y;
    out.position.z = state.position.z;
    out.velocity.x = state.velocity.x;
    out.velocity.y = state.velocity.y;
    out.velocity.z = state.velocity.z;
    out.yaw = state.yaw;
    out.yawRate = state.yawRate;
    out.pitch = state.pitch;
    out.roll = state.roll;
    out.grounded = state.grounded;
    out.airborneTime = state.airborneTime;
    out.speed = state.speed;
    out.distance = state.distance;
    out.time = state.time;
    out.uid = state.uid;
    out.laneIndex = state.laneIndex;
    out.surfaceY = state.surfaceY;
    out.guideYawDelta = state.guideYawDelta;
    out.wallVelocityYawDelta = state.wallVelocityYawDelta;
    out.wallTangentYawDelta = state.wallTangentYawDelta;
    out.wallContacts = state.wallContacts;
    out.wallImpulse = state.wallImpulse;
    out.guideSuppressed = state.guideSuppressed;
    out.lateralGripLimit = state.lateralGripLimit;
    out.slipping = state.slipping;
    out.braking = state.braking;
  }

  setParams(patch: Partial<PhysicsParams>): void {
    // 调参补丁可能来自损坏的存档或强制类型转换；非对象输入直接忽略，
    // 避免读取已知字段时抛错并保留当前已生效的参数。
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) return;
    // 每帧都传入 store 里的同一个 params 对象；引用未变时无需重新合并。
    if (this.lastParamsPatch && physicsParamsPatchEqual(this.lastParamsPatch, patch)) return;
    const snapshot = { ...patch };
    this.lastParamsPatch = snapshot;
    this.params = { ...this.params, ...snapshot };
  }

  setPowered(powered: boolean): void {
    this.powered = powered;
  }

  setBraking(braking: boolean): void {
    this.braking = braking;
    this.state.braking = braking;
  }

  setPlaying(playing: boolean): void {
    this.setPowered(playing);
  }

  reset(position: Vec3, yaw: number): void {
    // 重生位姿可能来自外部传入的调试数据/异常状态；非有限坐标会让整车状态
    // 永久变成 NaN。先校验输入形状，再逐个分量检查有限性；非法输入回退到
    // 上一有效重生点，首次则回退到默认原点。
    const fallback = this.spawn ?? { position: { x: 0, y: RIDE_HEIGHT, z: 0 }, yaw: 0 };
    const source = position ?? fallback.position;
    const safePosition: Vec3 = {
      x: Number.isFinite(source.x) ? source.x : fallback.position.x,
      y: Number.isFinite(source.y) ? source.y : fallback.position.y,
      z: Number.isFinite(source.z) ? source.z : fallback.position.z,
    };
    const safeYaw = Number.isFinite(yaw as number) ? (yaw as number) : fallback.yaw;
    this.spawn = { position: { ...safePosition }, yaw: safeYaw };
    this.braking = false;
    this.state = {
      position: { ...safePosition },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: safeYaw,
      yawRate: 0,
      pitch: 0,
      roll: 0,
      grounded: true,
      airborneTime: 0,
      speed: 0,
      distance: 0,
      time: 0,
      uid: null,
      laneIndex: null,
      surfaceY: safePosition.y - RIDE_HEIGHT,
      guideYawDelta: 0,
      wallVelocityYawDelta: 0,
      wallTangentYawDelta: 0,
      wallContacts: 0,
      wallImpulse: 0,
      guideSuppressed: false,
      lateralGripLimit: 0,
      slipping: false,
      braking: this.braking,
    };
    this.accumulator = 0;
    this.flight = null;
    this.lowSpeedTime = 0;
    this.prevStepPose = null;
    // These timers are absolute values compared against state.time, which
    // resets to zero above. Leaving them set suppresses guide steering and
    // wall/landing events for the first seconds after a respawn: the car
    // drives straight into the changer rail and looks stuck.
    this.guideSuppressedUntil = -Infinity;
    this.guideTargetYaw = null;
    this.lastWallEvent = -Infinity;
    this.lastLandingEvent = -Infinity;
    this.lastAirborneEvent = -Infinity;
    this.wallRecoveryUntil = -Infinity;
    this.reverseRecoveryTime = 0;
    this.wallProgressIntent = null;
    this.nextWallIntentRefresh = -Infinity;
    this.frameWallContacts = 0;
    this.frameWallImpulse = 0;
  }

  /** Advance by a real-time delta; physics always runs at a fixed step. */
  update(delta: number): VehicleEvent[] {
    // 帧时长可能来自异常计时器；NaN 会污染累加器并让后续物理步永久停止。
    this.accumulator += Number.isFinite(delta) ? clamp(delta, 0, 0.1) : 0;
    // 复用事件缓冲：调用方（addEvents）同步复制事件到自己的数组，不持有这里返回的引用。
    const events = this.frameEventsScratch;
    events.length = 0;
    const previousFrameWallContacts = this.frameWallContacts;
    this.frameWallContacts = 0;
    this.frameWallImpulse = 0;
    // Wall contact freezes normal guide steering, but a cached heading can
    // still be from before a hard brake. Refresh the progress direction at a
    // bounded 10 Hz only while the car is slow near a wall: this is enough to
    // recover from a stale branch without making the 240 Hz physics step pay
    // for a corridor query.
    const frameState = this.state;
    const frameSpeed = Math.hypot(frameState.velocity.x, frameState.velocity.z);
    const nearWall = previousFrameWallContacts > 0 || frameState.wallContacts > 0 ||
      this.wallRecoveryUntil > frameState.time;
    if (frameState.grounded && frameSpeed < 0.5 && nearWall &&
        frameState.time >= this.nextWallIntentRefresh) {
      this.nextWallIntentRefresh = frameState.time + 0.1;
      guideIntentFallbackScratch.x = Math.sin(frameState.yaw);
      guideIntentFallbackScratch.z = Math.cos(frameState.yaw);
      const guideAhead = this.guide.targetAhead(frameState.position, 1.1, guideIntentFallbackScratch, frameState.position.y);
      if (guideAhead) {
        const dx = guideAhead.x - frameState.position.x;
        const dz = guideAhead.z - frameState.position.z;
        const length = Math.hypot(dx, dz);
        if (length > 0.05) this.wallProgressIntent = { x: dx / length, z: dz / length };
      }
    } else if (frameSpeed >= 0.5 || (this.wallProgressIntent !== null && !nearWall &&
      frameState.time > this.nextWallIntentRefresh + 0.2)) {
      // A slow car can leave wall contact without speeding up. Keep the
      // refreshed intent only for a short grace period after the last wall
      // evidence; otherwise a later weak contact would steer along a branch
      // that no longer exists.
      this.wallProgressIntent = null;
    }
    while (this.accumulator >= FIXED_STEP) {
      this.accumulator -= FIXED_STEP;
      const state = this.state;
      const previous = this.prevStepPoseScratch;
      previous.position.x = state.position.x;
      previous.position.y = state.position.y;
      previous.position.z = state.position.z;
      previous.yaw = state.yaw;
      previous.pitch = state.pitch;
      previous.roll = state.roll;
      this.prevStepPose = previous;
      this.step(FIXED_STEP, events);
    }
    return events;
  }

  /** Frame-level contact evidence for telemetry; physics uses per-substep state. */
  getFrameTelemetry(): { wallContacts: number; wallImpulse: number } {
    return { wallContacts: this.frameWallContacts, wallImpulse: this.frameWallImpulse };
  }

  /** 写入调用方复用的帧证据对象，避免 useFrame 每帧分配。 */
  writeFrameTelemetry(out: { wallContacts: number; wallImpulse: number }): void {
    out.wallContacts = this.frameWallContacts;
    out.wallImpulse = this.frameWallImpulse;
  }

  /** Pose for rendering only, interpolated across the leftover fixed-step accumulator. */
  getRenderPose(): RenderPose {
    const out: RenderPose = {
      position: { x: 0, y: 0, z: 0 },
      quaternion: [0, 0, 0, 0],
      pitch: 0,
      roll: 0,
    };
    this.writeRenderPose(out);
    return out;
  }

  /** 写入调用方复用的渲染位姿，位置与四元数原地更新，避免逐帧分配。 */
  writeRenderPose(out: RenderPose): void {
    const current = this.state;
    const previous = this.prevStepPose;
    if (!previous) {
      out.position.x = finiteOrZero(current.position.x);
      out.position.y = finiteOrZero(current.position.y);
      out.position.z = finiteOrZero(current.position.z);
      writeStateQuaternion(current, out.quaternion);
      out.pitch = Number.isFinite(current.pitch) ? current.pitch : 0;
      out.roll = Number.isFinite(current.roll) ? current.roll : 0;
      return;
    }
    const jump = Math.hypot(
      current.position.x - previous.position.x,
      current.position.y - previous.position.y,
      current.position.z - previous.position.z,
    );
    if (jump > 0.25) {
      out.position.x = finiteOrZero(current.position.x);
      out.position.y = finiteOrZero(current.position.y);
      out.position.z = finiteOrZero(current.position.z);
      writeStateQuaternion(current, out.quaternion);
      out.pitch = Number.isFinite(current.pitch) ? current.pitch : 0;
      out.roll = Number.isFinite(current.roll) ? current.roll : 0;
      return;
    }
    const alpha = clamp(this.accumulator / FIXED_STEP, 0, 1);
    const previousYaw = Number.isFinite(previous.yaw) ? previous.yaw : Number.isFinite(current.yaw) ? current.yaw : 0;
    const currentYaw = Number.isFinite(current.yaw) ? current.yaw : Number.isFinite(previousYaw) ? previousYaw : 0;
    const previousPitch = Number.isFinite(previous.pitch) ? previous.pitch : Number.isFinite(current.pitch) ? current.pitch : 0;
    const currentPitch = Number.isFinite(current.pitch) ? current.pitch : Number.isFinite(previousPitch) ? previousPitch : 0;
    const previousRoll = Number.isFinite(previous.roll) ? previous.roll : Number.isFinite(current.roll) ? current.roll : 0;
    const currentRoll = Number.isFinite(current.roll) ? current.roll : Number.isFinite(previousRoll) ? previousRoll : 0;
    const yaw = previousYaw + angleDelta(previousYaw, currentYaw) * alpha;
    const pitch = previousPitch + (currentPitch - previousPitch) * alpha;
    const roll = previousRoll + (currentRoll - previousRoll) * alpha;
    out.position.x = finiteOrZero(previous.position.x) + (finiteOrZero(current.position.x) - finiteOrZero(previous.position.x)) * alpha;
    out.position.y = finiteOrZero(previous.position.y) + (finiteOrZero(current.position.y) - finiteOrZero(previous.position.y)) * alpha;
    out.position.z = finiteOrZero(previous.position.z) + (finiteOrZero(current.position.z) - finiteOrZero(previous.position.z)) * alpha;
    writeOrientationQuaternion(yaw / 2, pitch / 2, roll / 2, out.quaternion);
    out.pitch = pitch;
    out.roll = roll;
  }

  /**
   * 飞鼠飞行子步。两段状态：
   * - air：纯弹道积分，起跳初速按引擎离散阻力/重力反解，车轮自然接触坡顶高度；
   * - landing：沿落地坡自身高度剖面下坡并锁定坡道中心线，避免被下层主车道抢走。
   * 飞过落地坡或滞空超时按出界处理（回到起点），保留「速度窗口」的失败语义。
   */
  private stepFlight(dt: number, events: VehicleEvent[]): void {
    const state = this.state;
    const params = this.params;
    const flight = this.flight!;
    const { zone } = flight;
    const previousX = state.position.x;
    const previousZ = state.position.z;
    const advanceFlightTelemetry = (): void => {
      state.speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
      state.distance += Math.hypot(state.position.x - previousX, state.position.z - previousZ);
      state.time += dt;
    };

    if (flight.phase === "air") {
      state.velocity.y -= params.gravity * dt;
      const horizontalSpeed = Math.hypot(state.velocity.x, state.velocity.z);
      if (horizontalSpeed > 0.1) {
        const dragAccel = params.dragCoefficient * horizontalSpeed * horizontalSpeed / Math.max(0.01, params.massKg);
        const factor = Math.max(0, 1 - dragAccel * dt / horizontalSpeed);
        state.velocity.x *= factor;
        state.velocity.z *= factor;
        // 腾空时车身朝向必须贴合实际速度方向，否则斜向飞越会侧滑。
        const velocityYaw = Math.atan2(state.velocity.x, state.velocity.z);
        state.yaw += clamp(angleDelta(state.yaw, velocityYaw), -MAX_YAW_STEP, MAX_YAW_STEP);
      }
      state.position.x += state.velocity.x * dt;
      state.position.y += state.velocity.y * dt;
      state.position.z += state.velocity.z * dt;
      state.airborneTime += dt;

      const targetY = zone.rampTopY + RIDE_HEIGHT;
      const inLandingX = state.position.x >= zone.land.x && state.position.x <= zone.landEnd.x + 0.05;
      const inLandingZ =
        state.position.z >= Math.min(zone.land.z, zone.landEnd.z) - 0.35 &&
        state.position.z <= Math.max(zone.land.z, zone.landEnd.z) + 0.35;

      if (inLandingX && inLandingZ && state.position.y <= targetY + 0.005 && state.velocity.y <= 0) {
        state.position.y = targetY;
        state.velocity.y = 0;
        state.grounded = true;
        state.airborneTime = 0;
        state.uid = zone.moduleId;
        state.laneIndex = zone.landLane;
        state.surfaceY = zone.rampTopY;
        flight.phase = "landing";
        this.lastLandingEvent = state.time;
        advanceFlightTelemetry();
        events.push({ type: "landing", t: state.time, speed: Math.hypot(state.velocity.x, state.velocity.z), position: { ...state.position }, uid: zone.moduleId });
        return;
      }

      // 出界：飞过落地区、掉到地面以下，或滞空超时。
      if (state.position.y < -0.6 || state.position.x > zone.landEnd.x + 0.4 || state.airborneTime > MUSASABI_MAX_FLIGHT_TIME) {
        this.flight = null;
        if (this.spawn) this.reset(this.spawn.position, this.spawn.yaw);
        return;
      }
      advanceFlightTelemetry();
      return;
    }

    // 落地坡下坡：把引导目标锁定在落地坡路径上，再用该层高度采样地面。
    const path = zone.landPath;
    const surfaceY = this.landingSurfaceY(path, state.position.x, zone.rampTopY);
    const target = this.landingTarget(path, state.position.x);
    if (target) {
      const dx = target.x - state.position.x;
      const dz = target.z - state.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 1e-4) {
        const desiredYaw = Math.atan2(dx, dz);
        state.yaw += clamp(angleDelta(state.yaw, desiredYaw), -MAX_YAW_STEP, MAX_YAW_STEP);
        state.velocity.x = Math.sin(state.yaw) * state.speed;
        state.velocity.z = Math.cos(state.yaw) * state.speed;
      }
    }
    state.position.x += state.velocity.x * dt;
    state.position.z += state.velocity.z * dt;
    state.position.y = surfaceY + RIDE_HEIGHT;
    state.uid = zone.moduleId;
    state.laneIndex = zone.landLane;
    state.surfaceY = surfaceY;
    state.grounded = true;
    advanceFlightTelemetry();
    // 下坡阶段不重复记 landing 事件，彻底离开落地坡后回到普通物理。
    if (state.position.x > zone.landEnd.x + 0.15) this.flight = null;
  }

  private musasabiFlightSteps(speed: number, distance: number, dt: number, dragCoefficient: number, massKg: number): number {
    let currentSpeed = speed;
    let traveled = 0;
    const maxSteps = Math.floor(MUSASABI_MAX_FLIGHT_TIME / dt);
    for (let step = 1; step <= maxSteps; step++) {
      const dragAccel = dragCoefficient * currentSpeed * currentSpeed / Math.max(0.01, massKg);
      currentSpeed *= Math.max(0, 1 - dragAccel * dt / currentSpeed);
      traveled += currentSpeed * dt;
      if (traveled >= distance) return step;
    }
    return maxSteps;
  }

  private landingSurfaceY(path: Vec3[], x: number, fallbackY: number): number {
    if (path.length === 0) return fallbackY;
    if (x <= path[0]!.x) return path[0]!.y;
    for (let index = 1; index < path.length; index++) {
      const previous = path[index - 1]!;
      const current = path[index]!;
      if (x <= current.x) {
        const ratio = (x - previous.x) / (current.x - previous.x || 1);
        return previous.y + (current.y - previous.y) * ratio;
      }
    }
    return path.at(-1)!.y;
  }

  private landingTarget(path: Vec3[], x: number): Vec3 | null {
    if (path.length === 0) return null;
    for (let index = 0; index < path.length; index++) {
      const point = path[index]!;
      if (point.x > x + 0.06) return point;
    }
    return path.at(-1)!;
  }

  private step(dt: number, events: VehicleEvent[]): void {
    const state = this.state;
    const params = this.params;

    // 飞鼠换道器：车在起跳坡顶端且速度合适时，锁定飞行状态。
    // 一旦飞行，禁用下层平地吸附，按弹道飞向落地坡。
    if (!this.flight) {
      for (const zone of this.flightZones) {
        if (state.uid !== zone.moduleId) continue;
        const nearLaunch =
          Math.abs(state.position.x - zone.launch.x) < 0.18 &&
          Math.abs(state.position.z - zone.launch.z) < 0.45 &&
          state.position.y >= zone.rampTopY + RIDE_HEIGHT - 0.02;
        const speed = Math.hypot(state.velocity.x, state.velocity.z);
        if (nearLaunch && speed >= MUSASABI_MIN_LAUNCH_SPEED && speed <= MUSASABI_MAX_LAUNCH_SPEED) {
          this.flight = { zone, phase: "air" };
          state.grounded = false;
          // 起跳初速：从车当前实际位置（不是坡顶标称点）指向落地坡高端。
          // 用引擎相同的离散步长逐子步推进水平阻力，求出抵达落点的步数 n，
          // 再按离散重力反解竖直初速，使第 n 步车高恰好等于坡道面高度——
          // 车轮自然接触坡面，不会在接触帧被向上硬拉。
          const dx = zone.land.x - state.position.x;
          const dz = zone.land.z - state.position.z;
          const horizontalDistance = Math.hypot(dx, dz);
          const launchY = state.position.y;
          const landY = zone.rampTopY + RIDE_HEIGHT;
          state.velocity.x = (dx / horizontalDistance) * speed;
          state.velocity.z = (dz / horizontalDistance) * speed;
          const steps = this.musasabiFlightSteps(speed, horizontalDistance, FIXED_STEP, params.dragCoefficient, params.massKg);
          if (steps > 1) {
            const flightTime = steps * FIXED_STEP;
            // 离散积分下 y_n = y0 + n*vy - g*dt²*n(n+1)/2。
            // 落地检测在 n-1 步触发（第 n 步才走完水平距离），
            // 故按 n-1 步解 vy，使接触帧高度恰好等于坡顶高度。
            const contactSteps = steps - 1;
            state.velocity.y = (landY - launchY + 0.5 * params.gravity * FIXED_STEP * FIXED_STEP * contactSteps * (contactSteps + 1)) / (contactSteps * FIXED_STEP);
          } else {
            state.velocity.y = 0.9;
          }
          events.push({ type: "airborne", t: state.time, speed, position: { ...state.position }, uid: zone.moduleId });
        }
        break;
      }
    }

    if (this.flight) {
      this.stepFlight(dt, events);
      return;
    }

    const previousPositionX = state.position.x;
    const previousPositionZ = state.position.z;
    const previousYaw = state.yaw;
    const hasPreviousVelocityHeading = Math.hypot(state.velocity.x, state.velocity.z) > 0.1;
    const previousVelocityHeading = hasPreviousVelocityHeading
      ? Math.atan2(state.velocity.x, state.velocity.z)
      : 0;
    state.guideYawDelta = 0;
    state.wallVelocityYawDelta = 0;
    state.wallTangentYawDelta = 0;
    state.wallContacts = 0;
    state.wallImpulse = 0;

    this.guide.syncHeight(state.position);
    const ground = this.world.sampleGround(state.position.x, state.position.z, state.position.y + 0.5, 2.0, this.guide.targetY);
    const groundGap = ground ? Math.abs(state.position.y - RIDE_HEIGHT - ground.y) : Infinity;
    const wasGrounded = state.grounded;
    state.grounded = !!ground && groundGap <= GROUND_SNAP && state.velocity.y <= 2.5;

    const forward = stepForwardScratch;
    const right = stepRightScratch;
    const forwardSin = Math.sin(state.yaw);
    const forwardCos = Math.cos(state.yaw);
    forward.x = forwardSin;
    forward.y = 0;
    forward.z = forwardCos;
    right.x = forwardCos;
    right.y = 0;
    right.z = -forwardSin;

    if (state.grounded && ground) {
      state.position.y = ground.y + RIDE_HEIGHT;
      this.lastSurfaceNormal = ground.normal;
      state.uid = ground.uid || state.uid;
      state.laneIndex = ground.laneIndex;
      state.surfaceY = ground.y;

      let forwardSpeed = dot(state.velocity, forward);
      let lateralSpeed = dot(state.velocity, right);
      let steeredForward = forward;
      let steeredRight = right;

      const surface = surfaceFrame(ground.normal, state.yaw, this.surfaceScratch, forward.x, forward.z);
      dynamicsInput.forwardSpeed = forwardSpeed;
      dynamicsInput.lateralSpeed = lateralSpeed;
      dynamicsInput.yawRate = state.yawRate;
      dynamicsInput.powered = this.powered;
      dynamicsInput.braking = this.braking;
      dynamicsInput.surface = surface;
      dynamicsInput.params = params;
      dynamicsInput.dt = dt;
      const dynamics = stepDynamics(dynamicsInput, dynamicsOutputScratch);
      forwardSpeed = dynamics.forwardSpeed;
      lateralSpeed = dynamics.lateralSpeed;
      this.corneringGripLimit = dynamics.lateralGripLimit;
      state.lateralGripLimit = dynamics.lateralGripLimit;
      state.slipping = dynamics.slipping;

      const preventiveNormal = this.world.corridorNormal(state.position, forward, BODY_RADIUS, PREVENTIVE_WALL_LOOKAHEAD);
      // Only an active wall contact hands steering to the wall solver.
      // Preventive proximity merely biases the guide target toward the
      // corridor tangent below; suppressing the guide here freezes navigation
      // and lets the car drift across lanes that have crossable rails.
      if (state.wallContacts > 0) this.guideSuppressedUntil = state.time + 0.04;
      const guideDisabled = state.wallContacts > 0 || state.time < this.guideSuppressedUntil;
      state.guideSuppressed = guideDisabled;

      // The car stays a free rigid body; this only supplies steering intent.
      // The guide is reconstructed from shared road-face edges, with no piece ports or lane order.
      // After a real wall impact the chassis can be left nearly stationary
      // while still pointing along the rail. Allow steering to engage at a
      // lower speed for a short recovery window; ordinary low-speed driving
      // keeps the original fade so weak motors are not nudged off their path.
      const steerFadeSpeed = state.time < this.wallRecoveryUntil ? 0.05 : STEER_FADE_SPEED;
      if (this.powered && forwardSpeed > steerFadeSpeed) {
        // Active wall contact still disables the guide: the wall solver owns
        // steering there. Preventive proximity only biases the guide target
        // toward the corridor tangent below, so keep steering active instead
        // of freezing navigation whenever the lookahead sees a rail.
        const target = guideDisabled
          ? null
          : this.guide.targetAhead(state.position, 1.1, forward, state.position.y);
        if (target) {
          const dx = target.x - state.position.x;
          const dz = target.z - state.position.z;
          if (Math.hypot(dx, dz) > 1e-6) {
            let targetYaw = Math.atan2(dx, dz);
            if (preventiveNormal) {
              const approach = Math.max(0, -dot(forward, preventiveNormal));
              if (approach > 0.15) {
                const tangentX = -preventiveNormal.z;
                const tangentZ = preventiveNormal.x;
                const directionSign = tangentX * forward.x + tangentZ * forward.z >= 0 ? 1 : -1;
                const tangentYaw = Math.atan2(tangentX * directionSign, tangentZ * directionSign);
                targetYaw += angleDelta(targetYaw, tangentYaw) * Math.min(1, approach * PREVENTIVE_WALL_BLEND);
              }
            }
            const steerScale = clamp((forwardSpeed - steerFadeSpeed) / (MIN_STEER_SPEED - steerFadeSpeed), 0, 1);
            const safeWallAssist = Number.isFinite(params.wallAssist) ? params.wallAssist : DEFAULT_PHYSICS_PARAMS.wallAssist;
            const guideYawRate = Math.min(safeWallAssist, MAX_GUIDE_YAW_RATE) * steerScale;
            // The lookahead target can jump between neighbouring road faces at
            // segment boundaries. Rate-limit the steering *intent* as well as
            // the applied chassis rotation so a single boundary sample cannot
            // stack several frames of target error into an 8 rad/s yaw spike.
            const desiredTargetYaw = this.guideTargetYaw === null || guideDisabled
              ? targetYaw
              : this.guideTargetYaw + clamp(angleDelta(this.guideTargetYaw, targetYaw), -guideYawRate * dt, guideYawRate * dt);
            this.guideTargetYaw = desiredTargetYaw;
            state.guideYawDelta = clamp(angleDelta(state.yaw, desiredTargetYaw), -guideYawRate * dt, guideYawRate * dt);
            state.yaw += state.guideYawDelta;
            const steeredSin = Math.sin(state.yaw);
            const steeredCos = Math.cos(state.yaw);
            steeredForwardScratch.x = steeredSin;
            steeredForwardScratch.y = 0;
            steeredForwardScratch.z = steeredCos;
            steeredRightScratch.x = steeredCos;
            steeredRightScratch.y = 0;
            steeredRightScratch.z = -steeredSin;
            steeredForward = steeredForwardScratch;
            steeredRight = steeredRightScratch;
            // Rotate the already-integrated velocity into the new basis instead of
            // projecting the stale pre-step velocity: the latter drops this frame's
            // acceleration every time the guide steers, pinning the car near 1 m/s.
            const integratedX = steeredForward.x * forwardSpeed + steeredRight.x * lateralSpeed;
            const integratedZ = steeredForward.z * forwardSpeed + steeredRight.z * lateralSpeed;
            forwardSpeed = integratedX * steeredForward.x + integratedZ * steeredForward.z;
            lateralSpeed = integratedX * steeredRight.x + integratedZ * steeredRight.z;
          }
        }
      }

      // 原地合成速度：该向量紧接被后续步骤读取，不保留旧的 velocity 引用。
      state.velocity.x = steeredForward.x * forwardSpeed + steeredRight.x * lateralSpeed;
      state.velocity.y = 0;
      state.velocity.z = steeredForward.z * forwardSpeed + steeredRight.z * lateralSpeed;
      // Recompute the slope for the final heading: guide/wall steering can
      // rotate the chassis substantially within one step, and using the
      // pre-steer slope makes the car climb or fall along its old direction
      // while already pointing somewhere else on a banked ramp.
      const finalSurface = surfaceFrame(ground.normal, state.yaw, this.finalSurfaceScratch, steeredForward.x, steeredForward.z);
      state.velocity.y = surfaceFollowRate(forwardSpeed, finalSurface, dot(state.velocity, steeredRight));
      // yawRate is recomputed from the actual heading change at the end of
      // this step (including guide, wall and recovery rotations).
    } else {
      // A descending road gives the car a downward surface velocity. Gravity
      // only accelerates it after it has actually left the road surface.
      // No tyre contact means no lateral grip this step; a landing frame must
      // not reuse the stale pre-takeoff limit in the cornering scrub.
      this.corneringGripLimit = 0;
      state.lateralGripLimit = 0;
      state.slipping = false;
      // 空中步进直接读取原始调参；非有限重力会让整车状态变成 NaN。
      // 与 stepDynamics 的逐字段回退保持一致，按默认重力处理。
      const gravity = Number.isFinite(params.gravity) ? params.gravity : DEFAULT_PHYSICS_PARAMS.gravity;
      state.velocity.y -= gravity * dt;
      // Air drag still acts on the horizontal motion while airborne. Without
      // it a launched car keeps full speed until it lands, which looks like a
      // frictionless projectile rather than a light plastic mini car.
      const horizontalSpeed = Math.hypot(state.velocity.x, state.velocity.z);
      if (horizontalSpeed > 0.1) {
        const dragCoefficient = Number.isFinite(params.dragCoefficient) ? Math.max(0, params.dragCoefficient) : DEFAULT_PHYSICS_PARAMS.dragCoefficient;
        const massKg = Number.isFinite(params.massKg) ? Math.max(0.01, params.massKg) : DEFAULT_PHYSICS_PARAMS.massKg;
        const dragAccel = dragCoefficient * horizontalSpeed * horizontalSpeed / massKg;
        const factor = Math.max(0, 1 - dragAccel * dt / horizontalSpeed);
        state.velocity.x *= factor;
        state.velocity.z *= factor;
      }
      state.airborneTime += dt;
      if (state.position.y < -0.6 && this.spawn) {
        this.reset(this.spawn.position, this.spawn.yaw);
        return;
      }
    }

    state.position.x += state.velocity.x * dt;
    state.position.y += state.velocity.y * dt;
    state.position.z += state.velocity.z * dt;

    const preWallForwardSpeed = state.velocity.x * Math.sin(state.yaw) + state.velocity.z * Math.cos(state.yaw);
    const preWallHorizontalSpeed = Math.hypot(state.velocity.x, state.velocity.z);
    const wall = this.world.resolveWalls(
      state.position, state.velocity, BODY_RADIUS, params.wallFriction, params.restitution, dt, SOFT_WALL_IMPULSE,
      wallResolutionScratch,
    );
    if (wall.contacts > 0) {
      state.wallContacts = wall.contacts;
      state.wallImpulse = wall.impulse;
      this.frameWallContacts = Math.max(this.frameWallContacts, wall.contacts);
      this.frameWallImpulse = Math.max(this.frameWallImpulse, wall.impulse);
      if (wall.impulse > 0.15) this.wallRecoveryUntil = state.time + 0.25;
      state.uid = wall.uid ?? state.uid;
      // CollisionWorld.resolveWalls already cancelled the into-wall component
      // and applied wallFriction to the tangential velocity. Do not apply a
      // second normal/tangential correction here: compounding it every 1/240s
      // step removed most tangential speed on contact and made the car
      // repeatedly re-collide instead of rolling along the guide.
      const horizontalSpeed = Math.hypot(state.velocity.x, state.velocity.z);
      // The corridor target is the best available evidence of which direction
      // along a rail means progress. Querying it every wall-contact substep is
      // too expensive in long fixed-step regressions, so use the cached guide
      // heading maintained on normal steering frames, falling back to chassis
      // forward before the guide has produced any target.
      if (this.wallProgressIntent === null && this.guideTargetYaw !== null) {
        guideIntentFallbackScratch.x = Math.sin(this.guideTargetYaw);
        guideIntentFallbackScratch.z = Math.cos(this.guideTargetYaw);
      }
      const alongIntent = this.wallProgressIntent ??
        (this.guideTargetYaw === null ? forward : guideIntentFallbackScratch);
      // Two crossing rails can cancel nearly all tangential motion while the
      // motor is still pushing into the corner. Without a small powered assist
      // the drive force is consumed by the next normal impulse and the car
      // creeps along the wall at a few cm/s for seconds. Preserve a fraction
      // of the speed it had before the collision, directed along the wall the
      // solver is actually using.
      if (state.grounded && this.powered && !this.braking && wall.normal) {
        const tangentX = -wall.normal.z;
        const tangentZ = wall.normal.x;
        const along = tangentX * alongIntent.x + tangentZ * alongIntent.z >= 0 ? 1 : -1;
        // After a hard brake the chassis can point against its actual travel
        // direction while the corridor target still knows which way is
        // progress. Choosing the rail direction from chassis forward then
        // accelerates into the wall repeatedly and wedges the car. Use the
        // frozen corridor intent when it is available; keep the old forward
        // fallback only before the guide has produced a target.
        if (this.lowSpeedTime > 0.8 && horizontalSpeed < 0.12) {
          state.velocity.x += tangentX * along * 0.12;
          state.velocity.z += tangentZ * along * 0.12;
          this.lowSpeedTime = 0;
        }
        const tangentialBefore = Math.abs(
          state.velocity.x * tangentX * along + state.velocity.z * tangentZ * along,
        );
        // A chassis wedged nearly perpendicular to a crossing rail can have a
        // near-zero pre-wall *forward* speed while still carrying usable
        // horizontal momentum. Raise the floor from that stale projection to
        // the horizontal momentum it still has, but never below the original
        // 0.315m/s floor and never above the original 0.45m/s cap.
        const targetSpeed = Math.min(
          CORNER_WALL_SPEED_FLOOR,
          Math.max(
            CORNER_WALL_SPEED_FLOOR * 0.7,
            Math.max(preWallForwardSpeed, preWallHorizontalSpeed, horizontalSpeed),
          ),
        );
        if (targetSpeed > tangentialBefore) {
          const recoveryGain = state.time < this.wallRecoveryUntil
            ? CORNER_WALL_RECOVERY_GAIN
            : CORNER_WALL_ASSIST_GAIN;
          const gain = Math.min(targetSpeed - tangentialBefore, recoveryGain * dt);
          state.velocity.x += tangentX * along * gain;
          state.velocity.z += tangentZ * along * gain;
        }
      }
      if (state.grounded && horizontalSpeed > 0.15) {
        const desiredYaw = Math.atan2(state.velocity.x, state.velocity.z);
        const wallYawRate = 1.2;
        const turn = clamp(angleDelta(state.yaw, desiredYaw), -wallYawRate * dt, wallYawRate * dt);
        state.wallVelocityYawDelta = turn;
        state.yaw += turn;
      }
      // Roller guidance: turn toward the wall tangent so corners do not dead-end.
      // This stays active at near-zero speed: the corridor target is stable even
      // when the velocity direction is numerical noise, and a wedged car needs
      // tangent alignment to free itself from crossing rails. Velocity-heading
      // alignment above intentionally keeps the higher threshold.
      if (state.grounded && horizontalSpeed > 0.05 && wall.normal) {
        // When the chassis points into a wall, the forward/tangent dot
        // product is near zero and its sign is numerical noise. Use the
        // corridor target heading, which remains valid while the wall owns
        // steering, to choose which way along the rail is progress.
        const intent = alongIntent;
        const tangentX = -wall.normal.z;
        const tangentZ = wall.normal.x;
        const directionSign = tangentX * intent.x + tangentZ * intent.z >= 0 ? 1 : -1;
        const tangentYaw = Math.atan2(tangentX * directionSign, tangentZ * directionSign);
        const tangentDelta = angleDelta(state.yaw, tangentYaw);
        const safeWallAssist = Number.isFinite(params.wallAssist) ? params.wallAssist : DEFAULT_PHYSICS_PARAMS.wallAssist;
        const tangentYawRate = Math.min(safeWallAssist, MAX_WALL_TANGENT_YAW_RATE);
        state.wallTangentYawDelta = clamp(tangentDelta, -tangentYawRate * dt, tangentYawRate * dt);
        state.yaw += state.wallTangentYawDelta;
      }
      if (state.time - this.lastWallEvent > 0.6) {
        this.lastWallEvent = state.time;
        events.push({ type: "wall", t: state.time, speed: horizontalSpeed, position: { ...state.position }, uid: state.uid, magnitude: wall.contacts });
      }
    }
    // Walls may bleed forward speed but must never reverse it: bouncing back
    // off a crossing rail makes the motor drive the car the wrong way and it
    // stays wedged against the rail forever.
    if (preWallForwardSpeed > 0.2) {
      const headingX = Math.sin(state.yaw);
      const headingZ = Math.cos(state.yaw);
      const afterForwardSpeed = state.velocity.x * headingX + state.velocity.z * headingZ;
      if (afterForwardSpeed < 0) {
        state.velocity.x -= afterForwardSpeed * headingX;
        state.velocity.z -= afterForwardSpeed * headingZ;
      }
    }

    // Keep the chassis aligned with its actual travel direction. A guided
    // mini car's rollers and tyres prevent it from ever travelling backwards:
    // if physics spins the heading past 90 degrees relative to velocity, the
    // body is pulled back toward the velocity heading. This stops the car
    // from ending up travelling backwards indefinitely through a banked
    // changer, which looks broken and is not physical for a wheeled vehicle.
    const horizontalSpeedAfterWalls = Math.hypot(state.velocity.x, state.velocity.z);
    if (state.grounded && this.powered) {
      const velocityHeading = Math.atan2(state.velocity.x, state.velocity.z);
      const headingError = angleDelta(state.yaw, velocityHeading);
      if (horizontalSpeedAfterWalls > 0.12 && Math.abs(headingError) > Math.PI / 2) {
        const recoverRate = 4;
        this.reverseRecoveryTime += dt;
        const headingX = Math.sin(state.yaw);
        const headingZ = Math.cos(state.yaw);
        const forwardComponent = state.velocity.x * headingX + state.velocity.z * headingZ;
        const wedged = wall.contacts === 0 && forwardComponent < -0.05 &&
          params.engineForce <= 0.2 && params.maxSpeed <= 2 && this.reverseRecoveryTime > 0.5;
        if (wedged) {
          // Weak motor + sticky walls can form a yaw/thrust limit cycle: the
          // chassis chases velocity while thrust rotates velocity away, and
          // the car spins in place. Reorient momentum back to the chassis to
          // break the cycle; keep yaw recovery for all normal tuning.
          const rightX = headingZ;
          const rightZ = -headingX;
          const along = state.velocity.x * headingX + state.velocity.z * headingZ;
          const lateral = state.velocity.x * rightX + state.velocity.z * rightZ;
          const correction = clamp(-headingError, -recoverRate * dt, recoverRate * dt);
          const cos = Math.cos(correction);
          const sin = Math.sin(correction);
          const newAlong = along * cos - lateral * sin;
          const newLateral = along * sin + lateral * cos;
          state.velocity.x = headingX * newAlong + rightX * newLateral;
          state.velocity.z = headingZ * newAlong + rightZ * newLateral;
        } else {
          state.yaw += clamp(headingError, -recoverRate * dt, recoverRate * dt);
        }
      } else {
        this.reverseRecoveryTime = 0;
      }
    }
    // A single substep can stack guide, wall-tangent and recovery rotations.
    // Wheeled cars cannot change heading that quickly; clamp the total so a
    // guide boundary or wall corner cannot produce a several-radian-per-second
    // visual flick. Keep the car usable by leaving guide intent untouched.
    state.yaw = previousYaw + clamp(angleDelta(previousYaw, state.yaw), -MAX_YAW_STEP, MAX_YAW_STEP);

    // Re-project onto the road after wall correction, so a wall never pushes the car through the floor.
    const afterGround = this.world.sampleGround(state.position.x, state.position.z, state.position.y + 0.5, 2.0, this.guide.targetY);
    const landingGap = afterGround ? state.position.y - RIDE_HEIGHT - afterGround.y : Infinity;
    const airborneNow = landingGap > GROUND_SNAP && (landingGap > 0.12 || !afterGround);
    if (afterGround && !airborneNow && state.velocity.y <= 2.5) {
      state.position.y = afterGround.y + RIDE_HEIGHT;
      const landingImpactSpeed = -state.velocity.y;
      const landingSin = Math.sin(state.yaw);
      const landingCos = Math.cos(state.yaw);
      const afterSurface = surfaceFrame(afterGround.normal, state.yaw, this.landingSurfaceScratch, landingSin, landingCos);
      state.velocity.y = surfaceFollowRate(
        state.velocity.x * landingSin + state.velocity.z * landingCos,
        afterSurface,
        state.velocity.x * landingCos - state.velocity.z * landingSin,
      );
      if (!state.grounded && wasGrounded === false && state.airborneTime > 0.08 && state.time - this.lastLandingEvent > 0.5) {
        this.lastLandingEvent = state.time;
        // Report the actual impact speed (pre-clearance vertical component),
        // not the horizontal-only speed left after the landing projection.
        events.push({ type: "landing", t: state.time, speed: Math.hypot(state.velocity.x, state.velocity.z, Math.max(0, landingImpactSpeed)), position: { ...state.position }, uid: afterGround.uid || state.uid });
      }
      state.grounded = true;
      state.airborneTime = 0;
      this.lastSurfaceNormal = afterGround.normal;
      state.uid = afterGround.uid || state.uid;
      state.laneIndex = afterGround.laneIndex;
      state.surfaceY = afterGround.y;
    } else {
      state.grounded = false;
    }

    if (wasGrounded && !state.grounded && state.time - this.lastAirborneEvent > 0.2) {
      this.lastAirborneEvent = state.time;
      events.push({
        type: "airborne",
        t: state.time,
        speed: length(state.velocity),
        position: { ...state.position },
        uid: state.uid,
      });
    }

    if (!afterGround && state.position.y < -0.6 && state.time - this.lastLandingEvent > 1) {
      this.lastLandingEvent = state.time;
      events.push({ type: "offtrack", t: state.time, speed: length(state.velocity), position: { ...state.position }, uid: state.uid });
      if (this.spawn) {
        this.reset(this.spawn.position, this.spawn.yaw);
        return;
      }
    }

    // A powered car wedged against geometry gets a small nudge along the wall,
    // avoiding permanent stalls. Use horizontal speed: on a steep slope the
    // vertical follow component can exceed the threshold while the car is
    // actually stuck with zero forward motion.
    const horizontalSpeed = Math.hypot(state.velocity.x, state.velocity.z);
    if (state.grounded && this.powered && !this.braking && horizontalSpeed < 0.12) {
      this.lowSpeedTime += dt;
      if (this.lowSpeedTime > 0.8) {
        let nudgeX = forward.x;
        let nudgeZ = forward.z;
        if (wall.normal) {
          // Slide along the wall we are actually touching.
          const tangentX = -wall.normal.z;
          const tangentZ = wall.normal.x;
          const along = tangentX * forward.x + tangentZ * forward.z >= 0 ? 1 : -1;
          nudgeX = tangentX * along;
          nudgeZ = tangentZ * along;
        } else {
          // No active contact means the car is wedged at a seam or a
          // crossable rail. Steer toward the guide target instead of blindly
          // pushing along the heading, which can point into the obstacle.
          const target = this.guide.targetAhead(state.position, 1.1, forward, state.position.y);
          if (target) {
            const dx = target.x - state.position.x;
            const dz = target.z - state.position.z;
            if (Math.hypot(dx, dz) > 0.1) {
              nudgeX = dx;
              nudgeZ = dz;
            }
          }
        }
        const nudgeLength = Math.hypot(nudgeX, nudgeZ);
        if (nudgeLength > 0.1) {
          state.velocity.x += (nudgeX / nudgeLength) * 0.12;
          state.velocity.z += (nudgeZ / nudgeLength) * 0.12;
        }
        this.lowSpeedTime = 0;
      }
    } else {
      this.lowSpeedTime = 0;
    }

    state.speed = length(state.velocity);
    state.distance += Math.hypot(state.position.x - previousPositionX, state.position.z - previousPositionZ);
    // Report the real yaw rate the chassis underwent this step. Dynamics,
    // guide steering, wall rollers and the reverse-recovery guard all rotate
    // yaw; using only the dynamics term makes visual lean and telemetry
    // under-report guide-driven turns by several rad/s.
    state.yawRate = angleDelta(previousYaw, state.yaw) / dt;
    state.time += dt;

    // Cornering scrub: on a roller-guided car the guide/walls choose the path,
    // but the tyres still have to supply the centripetal force. When the
    // requested lateral acceleration exceeds what the friction circle allows,
    // the excess is paid for with speed (understeer) rather than the car
    // carrying full throttle through every bend. Wall contact is excluded:
    // there the rollers provide the cornering force, not the tyres.
    if (state.grounded && state.wallContacts === 0 && !this.braking) {
      const horizontal = Math.hypot(state.velocity.x, state.velocity.z);
      // Tyres provide centripetal force when the *velocity* path curves. The
      // chassis can rotate without changing that path (reverse-recovery,
      // guide re-aiming) and charging scrub for those rotations made straight
      // running lose speed after a spin or correction.
      if (hasPreviousVelocityHeading) {
        const velocityHeading = Math.atan2(state.velocity.x, state.velocity.z);
        const pathYawRate = angleDelta(previousVelocityHeading, velocityHeading) / dt;
        const lateralDemand = horizontal * Math.abs(pathYawRate);
        // Use the same friction-circle limit the tyre model computed this step,
        // including normal load, load transfer and longitudinal demand.
        if (horizontal > 0.5 && lateralDemand > this.corneringGripLimit) {
          const excess = lateralDemand - this.corneringGripLimit;
          const scrubFactor = Math.max(0.9, 1 - CORNER_SCRUB_RATE * excess * dt / horizontal);
          state.velocity.x *= scrubFactor;
          state.velocity.z *= scrubFactor;
          state.speed = length(state.velocity);
          // The tires are saturated even when lateral slip is near zero: the
          // guide asked for more centripetal force than the friction circle
          // can supply, and the excess was paid for with understeer scrub.
          state.slipping = true;
        }
      }
    }

    // Visual tilt: pitch follows the road slope; roll combines road banking
    // with the centrifugal lean from cornering so bends read visually.
    if (state.grounded) {
      const surfaceNormal = this.lastSurfaceNormal;
      const bankRoll = Math.asin(clamp(-surfaceNormal.x * right.x - surfaceNormal.z * right.z, -0.6, 0.6));
      const tiltBlend = Math.min(1, dt * 5);
      // +yawRate turns right; the body leans outward (left), which is +roll
      // about the forward axis. Add it to the road banking, then clamp total.
      const centrifugalRoll = dot(state.velocity, forward) * state.yawRate * ROLL_PER_LATERAL_ACCEL;
      const targetRoll = clamp(bankRoll + centrifugalRoll, -MAX_VISUAL_TILT, MAX_VISUAL_TILT);
      const targetPitch = clamp(Math.asin(clamp(surfaceNormal.x * forward.x + surfaceNormal.z * forward.z, -0.6, 0.6)), -MAX_VISUAL_TILT, MAX_VISUAL_TILT);
      state.roll += (targetRoll - state.roll) * tiltBlend;
      state.pitch += (targetPitch - state.pitch) * tiltBlend;
    } else {
      // With no road under the wheels the body has no roll/pitch input and
      // naturally settles level instead of freezing at its launch attitude.
      const levelRate = Math.min(1, dt * 3);
      state.roll += (0 - state.roll) * levelRate;
      state.pitch += (0 - state.pitch) * levelRate;
    }
  }
}



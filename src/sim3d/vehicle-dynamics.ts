import { DEFAULT_PHYSICS_PARAMS, type PhysicsParams } from "./freebody-types";
import { clamp } from "@/lib/math";

export interface SurfaceFrame {
  /** Unit vector along travel projected onto the surface. */
  forward: { x: number; z: number };
  /** Surface-normal components; y is always positive. */
  normal: { x: number; y: number; z: number };
  /** Signed slope along travel: positive means downhill (gravity assists). */
  slope: number;
  /** Signed component of the surface normal perpendicular to travel. On a
   * banked corner this points toward the inside of the turn and raises tyre
   * load as centripetal force presses the car into the surface. */
  lateralNormal: number;
  /** Signed height gradient along travel's right-hand side; positive means
   * road height increases as the car moves right. */
  lateralSlope: number;
}

export interface DynamicsInput {
  forwardSpeed: number;
  lateralSpeed: number;
  /** Chassis yaw rate supplied by the guide/wall steering solver. */
  yawRate: number;
  wheelbase: number;
  powered: boolean;
  braking?: boolean;
  surface: SurfaceFrame | null;
  params: PhysicsParams;
  dt: number;
}

export interface DynamicsOutput {
  forwardSpeed: number;
  lateralSpeed: number;
  /** Diagnostic yaw acceleration; the solver applies steering separately. */
  yawAcceleration: number;
  longitudinalAcceleration: number;
  lateralAcceleration: number;
  /** Available lateral acceleration (m/s^2) after the friction circle. */
  lateralGripLimit: number;
  slipping: boolean;
}

/** Mini 4WD tyres briefly exceed steady-state grip during launches and stops. */
const PEAK_GRIP_FACTOR = 1.4;
/** Keep a little steering authority even when the friction circle is fully
 * spent on braking, so a hard stop never feels like driving on ice. */
const MIN_LATERAL_SHARE = 0.08;
/** Read-only flat fallback for a missing or corrupted surface frame. */
const FLAT_SURFACE: SurfaceFrame = {
  forward: { x: 0, z: 0 },
  normal: { x: 0, y: 1, z: 0 },
  slope: 0,
  lateralNormal: 0,
  lateralSlope: 0,
};

/**
 * Determine the slope and forward direction from a road surface normal.
 *
 * Slope is `n·forward / n.y`: positive means the surface descends along travel,
 * so gravity accelerates the car. Negative means an uphill climb.
 */
export function surfaceFrame(
  normal: { x: number; y: number; z: number },
  heading: number,
  out?: SurfaceFrame,
  forwardX = Math.sin(heading),
  forwardZ = Math.cos(heading),
): SurfaceFrame {
  const result = out ?? {
    forward: { x: 0, z: 0 },
    normal: { x: 0, y: 0, z: 0 },
    slope: 0,
    lateralNormal: 0,
    lateralSlope: 0,
  };
  // 航向/投影向量可能来自导入或遥测；非有限分量会让前向与坡度一起变成 NaN。
  result.forward.x = Number.isFinite(forwardX) ? forwardX : 0;
  result.forward.z = Number.isFinite(forwardZ) ? forwardZ : 0;
  // 法线可能来自导入/遥测数据；非有限分量会让 Math.max 返回 NaN，
  // 污染 slope/lateralSlope 并让整车动力学步进失效。
  // 法线可能来自损坏的反序列化数据；非对象容器按平地法线处理，
  // 避免读取分量时抛错或将 NaN 写入坡度/侧倾。
  const candidate = normal && typeof normal === "object" ? normal : null;
  const readComponent = (key: "x" | "y" | "z"): number => {
    if (!candidate) return Number.NaN;
    try {
      return candidate[key];
    } catch {
      return Number.NaN;
    }
  };
  const rawX = readComponent("x");
  const rawY = readComponent("y");
  const rawZ = readComponent("z");
  const finiteNormal = Number.isFinite(rawX) && Number.isFinite(rawY) && Number.isFinite(rawZ);
  const normalX = finiteNormal ? rawX : 0;
  const normalZ = finiteNormal ? rawZ : 0;
  const normalY = finiteNormal ? Math.max(0.2, rawY) : 1;
  result.normal.y = normalY;
  result.normal.x = normalX;
  result.normal.z = normalZ;
  result.slope = clamp((normalX * result.forward.x + normalZ * result.forward.z) / normalY, -2, 2);
  // right = (cos heading, -sin heading); the normal's lateral component is
  // what converts centripetal acceleration into extra tyre load on a bank.
  result.lateralNormal = normalX * result.forward.z - normalZ * result.forward.x;
  result.lateralSlope = -result.lateralNormal / normalY;
  return result;
}

/** Motor force curve: strong from rest, tapering to the rated force near top speed. */
export function motorForce(params: PhysicsParams, speed: number, powered: boolean): number {
  if (!powered) return 0;
  // 速度可能来自上一子步的数值发散；非有限值会让倍率变 NaN 并污染整车动力步进。
  const safeSpeed = Number.isFinite(speed) ? Math.abs(speed) : 0;
  // 动力调参可能来自损坏的反序列化数据；非对象容器不能直接读取字段。
  // 复用 stepDynamics 的钳制辅助函数回到缺省值，与整车动力步保持一致。
  const safeParams = sanitizedParams(params);
  // 动力调参可能来自损坏的存档/导入数据；非有限字段按缺省值参与，避免 NaN 动力。
  const maxSpeed = Number.isFinite(safeParams.maxSpeed) ? safeParams.maxSpeed : DEFAULT_PHYSICS_PARAMS.maxSpeed;
  const engineForce = Number.isFinite(safeParams.engineForce) ? safeParams.engineForce : DEFAULT_PHYSICS_PARAMS.engineForce;
  const stallForce = Number.isFinite(safeParams.stallForce) ? safeParams.stallForce : DEFAULT_PHYSICS_PARAMS.stallForce;
  const ratio = clamp(safeSpeed / Math.max(0.1, maxSpeed), 0, 1);
  // stallForce is a launch multiplier over engineForce, so tuning engineForce
  // always changes the whole curve. With a fixed absolute stall value the
  // motor slider was dead below that value.
  const stall = engineForce * Math.max(1, stallForce);
  return stall + (engineForce - stall) * ratio;
}

/**
 * Semi-implicit vehicle step in the local car frame.
 *
 * Longitudinal: motor - quadratic aero drag - rolling resistance - gravity.
 * Lateral: a tire model relaxes lateral slip toward zero, capped by a friction
 * circle whose radius depends on normal load and longitudinal demand. The yaw
 * response to that lateral force gives cornering behaviour; saturation makes
 * the car understeer wide instead of magically sticking to a path.
 */
export function stepDynamics(input: DynamicsInput, out?: DynamicsOutput): DynamicsOutput {
  // 时间步可能来自外部调用方或反序列化的调试数据；非有限值会让制动上限、
  // 速度积分与摩擦圆全部变成 NaN/Infinity 并污染整车状态。非有限步长按
  // 零时长处理，与 smoothFactor 等相邻工具的防御语义一致。
  const dt = Number.isFinite(input.dt) ? Math.max(0, input.dt) : 0;
  // 调参对象可能来自旧存档或 JSON/as 强转；非有限参数会让阻力、抓地力、
  // 制动限幅和速度包络变成 NaN 或无穷，污染整车状态。只替换非有限项，
  // 保留所有有限调参（含 0 重力、极低抓地力）的原有物理行为。
  const sanitized = sanitizedParams(input.params);
  // maxSpeed 可能来自直接调参/损坏的存档；负值会让下面 clamp 的上下界反转，
  // 把静止车辆瞬间钳到 -maxSpeed*0.35。按零车速上限处理，保持车辆可恢复。
  // 滚阻是耗散项，负值会反转符号并给滑行车辆注入能量；按零阻力处理。
  // 风阻同理，负系数会把阻力变成推进力；按零处理。
  // 抓地系数是摩擦上限，负值会反转 traction clamp 的上下界并驱动静止车辆；按零处理。
  // wheelGrip 是横滑衰减率，负值会把侧滑放大而非耗散；按最低有限抓地率处理。
  // gravity 合法下限为 0，负值会让法向载荷和摩擦上限变号；按零重力处理。
  // engineForce 是驱动力矩，负值会让电机从静止反向驱动车辆；按零处理。
  // driveBias 合法下限为 0，负值会让加速载荷转移反向、反而增加抓地力；按零处理。
  const params = sanitized.maxSpeed < 0 || sanitized.rollingResistance < 0 ||
    sanitized.dragCoefficient < 0 || sanitized.lateralGripMu < 0 ||
    sanitized.wheelGrip < 0 || sanitized.gravity < 0 ||
    sanitized.engineForce < 0 || sanitized.driveBias < 0
    ? {
        ...sanitized,
        maxSpeed: Math.max(0, sanitized.maxSpeed),
        rollingResistance: Math.max(0, sanitized.rollingResistance),
        dragCoefficient: Math.max(0, sanitized.dragCoefficient),
        lateralGripMu: Math.max(0, sanitized.lateralGripMu),
        wheelGrip: Math.max(0.1, sanitized.wheelGrip),
        gravity: Math.max(0, sanitized.gravity),
        engineForce: Math.max(0, sanitized.engineForce),
        driveBias: Math.max(0, sanitized.driveBias),
      }
    : sanitized;
  // 速度/横摆角速度可能来自上一子步的数值发散；非有限值会让摩擦圆、
  // 侧滑衰减与 scrub 全部变成 NaN。按零输入处理，保持求解器可恢复。
  const speed = Number.isFinite(input.forwardSpeed) ? input.forwardSpeed : 0;
  const lateralSpeed = Number.isFinite(input.lateralSpeed) ? input.lateralSpeed : 0;
  const yawRate = Number.isFinite(input.yawRate) ? input.yawRate : 0;
  // 路面帧可能由调用方复用/反序列化；非有限分量会让法向载荷、坡度力或
  // 侧倾载荷变成 NaN，污染每一个输出。按平地处理，保持求解器可恢复。
  // 只读取用到的三个分量，避免每个物理子步分配临时对象。
  // 路面帧可能来自损坏的反序列化数据；非对象或缺少法线容器的项按平地处理，
  // 避免读取 normal.y 时抛错或把 NaN 注入法向载荷与坡度。
  const candidateSurface = input.surface;
  const sourceSurface = candidateSurface && typeof candidateSurface === "object" ? candidateSurface : FLAT_SURFACE;
  const normal = sourceSurface.normal && typeof sourceSurface.normal === "object" ? sourceSurface.normal : null;
  const surfaceNormalY = normal && Number.isFinite(normal.y) && normal.y > 0 ? normal.y : 1;
  const surfaceLateralNormal = Number.isFinite(sourceSurface.lateralNormal) ? sourceSurface.lateralNormal : 0;
  const surfaceSlope = Number.isFinite(sourceSurface.slope) ? sourceSurface.slope : 0;
  const mass = Math.max(0.01, params.massKg);
  const gravityForce = mass * params.gravity;
  // gravity 允许取 0（调参 JSON 的合法下限）；直接作除数会得到 0/0=NaN 并
  // 污染银行载荷与载荷转移。零重力下没有重量产生的额外载荷，用正的下限
  // 参与这两处除法；正常重力下与原来完全一致。法向载荷仍由 gravityForce
  // 决定，零重力时抓地力自然为 0，不会凭空产生抓地。
  const gravityDivisor = Math.max(0.1, params.gravity);
  // Tyre load is the component of weight perpendicular to the road. On a
  // slope that is mg*cos(theta), so both rolling resistance and available
  // grip fall as the road gets steeper. The downhill gravity component below
  // must keep using the full mg. On a bank, centripetal acceleration presses
  // the car into the road: the lateral normal component times the lateral
  // (centripetal) acceleration adds load. Clamp it so a near-vertical wall can
  // never manufacture unlimited grip, and keep the existing model unchanged
  // on flat roads where lateralNormal is zero.
  const corneringAcceleration = -lateralSpeed * params.wheelGrip + speed * yawRate;
  const bankLoad = clamp(surfaceLateralNormal * corneringAcceleration / gravityDivisor, 0, 1);
  const normalLoad = gravityForce * (surfaceNormalY + 0.3 * bankLoad);
  const peakGripForce = PEAK_GRIP_FACTOR * params.lateralGripMu * normalLoad;

  // A mini 4WD has a fixed drive axle: the motor always pushes the car along
  // +forward (the chassis heading), never along the sign of travel. Reversing
  // torque with velocity made a car sliding backwards relative to its chassis
  // accelerate further backwards instead of recovering. Drag and rolling
  // resistance below still oppose the actual direction of travel.
  const drive = motorForce(params, Math.abs(speed), input.powered && !input.braking);
  const aero = params.dragCoefficient * speed * Math.abs(speed);
  // Rolling resistance is a roughly constant Coulomb force, not a viscous
  // drag that fades to zero as speed approaches zero. The old tanh(speed/0.15)
  // form left an exponential creep that never truly stopped. Smooth only the
  // sign change near zero so the fixed-step solver stays stable.
  const rollingLimit = params.rollingResistance * normalLoad;
  // Rolling resistance is a body/drivetrain loss, not a tyre force used for
  // cornering, so it must not consume the friction circle below. It still
  // cannot exceed what the contact patch could transmit: without this cap a
  // low-grip setup could brake harder via rolling resistance than the tyre
  // friction limit allows.
  const rollingForceLimit = Math.min(
    rollingLimit,
    peakGripForce,
  );
  const rolling = rollingForceLimit * Math.tanh(speed / 0.02);
  const slopeForce = gravityForce * surfaceSlope / Math.sqrt(1 + surfaceSlope ** 2);
  // The no-reverse cap must account for gravity pushing the car along its
  // direction of travel. Capping the brake at |speed|*mass/dt alone lets a
  // braked car creep down a slope: at low speed the cap shrinks below the
  // downhill force, so gravity keeps accelerating it. Gravity that opposes
  // travel already helps the brake and needs no extra allowance.
  const gravityAssist = Math.max(0, Math.sign(speed) * slopeForce);
  const brake = input.braking && Math.abs(speed) > 1e-6
    ? Math.sign(speed) * Math.min(
        Math.abs(params.brakeForce) * normalLoad,
        peakGripForce,
        Math.abs(speed) * mass / dt + gravityAssist,
      )
    : 0;
  // Once stopped, a brake can hold the car against gravity. Without this the
  // grip-capped brake lets a steep downhill push a braked car backwards.
  // The hold must also respect the configured brake capacity: using only the
  // tyre limit let a weak brake freeze the car on a grade it could not hold.
  const hold = input.braking && Math.abs(speed) <= 1e-6
    ? clamp(slopeForce, -Math.min(peakGripForce, Math.abs(params.brakeForce) * normalLoad), Math.min(peakGripForce, Math.abs(params.brakeForce) * normalLoad))
    : 0;
  // Traction limit: the driven wheels can only put down mu*normalLoad before
  // spinning. Without this, the stall force (2.6N on a 0.15kg car) produced
  // 17 m/s^2, nearly twice the tyre friction limit, i.e. impossible launch
  // acceleration. Rolling resistance, drag and gravity are not traction-limited.
  // A short launch burst is allowed above steady-state grip (mini 4WDs do
  // spin their wheels off the line), but capped well below the old unbounded
  // 1.86x overshoot that gave impossible acceleration everywhere.
  const tractionForce = clamp(drive, -peakGripForce, peakGripForce);
  const longitudinalForce = tractionForce - brake - aero - rolling + slopeForce - hold;
  const longitudinalAcceleration = clamp(longitudinalForce / mass, -25, 25);

  // Lateral grip falls as the tires spend capacity on driving/braking. Weight
  // transfer under acceleration shifts grip rearward, which also stabilises
  // corner exit (rear-biased drive) without faking a steering input.
  const tireLongitudinalAcceleration = (Math.abs(tractionForce) + Math.abs(brake)) / mass;
  const loadTransfer = clamp(tireLongitudinalAcceleration / gravityDivisor, 0, 1) * params.driveBias;
  const gripMu = Math.max(0.05, params.lateralGripMu * (1 - 0.35 * loadTransfer));
  // Use the same normal load as the longitudinal forces above: on a banked
  // corner centripetal force presses the car into the road, which raises the
  // available grip. Leaving bankLoad out here gave rolling/braking more grip
  // on a bank while cornering got less, which is physically inconsistent.
  const gripBudget = gripMu * params.gravity * (surfaceNormalY + 0.3 * bankLoad);
  // Friction circle: tyres have one shared grip budget. Heavy throttle or
  // braking spends part of it longitudinally, leaving less for cornering, so
  // the car understeers wide instead of cornering on rails. A floor keeps the
  // steering response usable because this model's drive force exceeds what
  // tyres could physically transmit.
  // Use only the tyre's own longitudinal force for the friction circle.
  // Gravity and aero drag also appear in longitudinalAcceleration but do not
  // consume tyre grip: coasting downhill should not rob cornering ability.
  const tireLongUtil = tireLongitudinalAcceleration;
  const longUtil = Math.min(1.5, tireLongUtil / Math.max(0.1, gripBudget));
  const strength = clamp(params.frictionCircleStrength, 0, 1);
  const lateralShare = Math.max(MIN_LATERAL_SHARE, Math.sqrt(Math.max(1 - strength, 1 - strength * longUtil * longUtil)));
  const gripLimit = gripBudget * lateralShare;
  const demand = -lateralSpeed * params.wheelGrip;
  const lateralAcceleration = clamp(demand, -gripLimit, gripLimit);

  let forwardSpeed = speed + longitudinalAcceleration * dt;
  // An unpowered car that reaches zero stays there when gravity is too weak
  // to overcome rolling resistance. Without this hold the constant resistance
  // would reverse the speed every step and make a stopped car jitter.
  if (
    !input.powered &&
    !input.braking &&
    Math.abs(forwardSpeed) <= rollingForceLimit * dt / mass + 1e-9 &&
    Math.abs(slopeForce) <= rollingForceLimit &&
    slopeForce * forwardSpeed >= 0
  ) {
    forwardSpeed = 0;
  }
  // Brakes must never push the car backwards: once the requested stop is
  // reached the tyres simply hold the wheels, they do not motor in reverse.
  if (
    input.braking &&
    Math.abs(speed) > 1e-6 &&
    (Math.sign(forwardSpeed) !== Math.sign(speed) || Math.abs(forwardSpeed) < 1e-9)
  ) {
    forwardSpeed = 0;
  }
  forwardSpeed = clamp(forwardSpeed, -params.maxSpeed * 0.35, params.maxSpeed);

  let integratedLateralSpeed = lateralSpeed + lateralAcceleration * dt;
  // Keep energy bounded when lateral grip saturates: excess slip is bled off
  // by scrub, but never converted into forward propulsion.
  if (Math.abs(integratedLateralSpeed) > gripLimit / Math.max(1, params.wheelGrip * 0.25)) {
    integratedLateralSpeed *= Math.exp(-0.8 * dt);
  }

  // Tyre scrub: the lateral friction that kills sideways slip dissipates
  // kinetic energy. Bleeding that energy out of forward speed makes hard
  // corners cost speed, instead of the car carrying full throttle exit speed
  // through every bend. Only the energy actually removed from lateral motion
  // is deducted, so straight-line acceleration is unaffected.
  const beforeLateralSpeedSquared = lateralSpeed ** 2;
  const afterLateralSpeedSquared = integratedLateralSpeed ** 2;
  if (afterLateralSpeedSquared < beforeLateralSpeedSquared && Math.abs(speed) > 0.1) {
    // Kinetic energy actually removed from the lateral motion. Using the
    // squared speed difference here would remove energy proportional to dt²,
    // making scrub vanish at 240 Hz but be strong at 60 Hz. The real delta is
    // linear in dt and makes high-speed slides cost noticeably more speed.
    const scrubEnergy = 0.5 * mass * (beforeLateralSpeedSquared - afterLateralSpeedSquared);
    const forwardMagnitude = Math.abs(forwardSpeed);
    const scrubSpeedLoss = 0.2 * scrubEnergy / (mass * Math.max(0.1, forwardMagnitude));
    // Dissipation can remove at most the motion that exists: cap the loss at
    // |forwardSpeed| so scrub can never reverse a braked car that the earlier
    // no-reverse guard had already brought almost to a stop.
    const appliedLoss = Math.min(scrubSpeedLoss, gripLimit * dt, forwardMagnitude);
    forwardSpeed -= Math.sign(forwardSpeed) * appliedLoss;
  }
  // Scrub is dissipative: it must never push the car past the speed envelope.
  // The pre-scrub clamp alone is not enough because the loss is divided by a
  // floored speed, which can exceed the remaining magnitude at very low
  // maxSpeed settings and flip a small reverse speed into a larger one.
  forwardSpeed = clamp(forwardSpeed, -params.maxSpeed * 0.35, params.maxSpeed);

  // 轴距可能来自损坏的反序列化数据；非有限值会让 yawAcceleration 变成 NaN/0，
  // 污染诊断输出。按与下方相同的下限回退，保持正常取值不变。
  const wheelbase = Number.isFinite(input.wheelbase) ? Math.max(0.05, input.wheelbase) : 0.05;
  const yawAcceleration = clamp(lateralAcceleration / wheelbase, -8, 8);
  // Retained for callers/tests that report tyre-induced yaw acceleration; the
  // integrated yawRate is owned by the guide/wall solver in VehicleSimulation.

  const result = out ?? {
    forwardSpeed: 0,
    lateralSpeed: 0,
    yawAcceleration: 0,
    longitudinalAcceleration: 0,
    lateralAcceleration: 0,
    lateralGripLimit: 0,
    slipping: false,
  };
  result.forwardSpeed = forwardSpeed;
  result.lateralSpeed = integratedLateralSpeed;
  result.yawAcceleration = yawAcceleration;
  result.longitudinalAcceleration = longitudinalAcceleration;
  result.lateralAcceleration = lateralAcceleration;
  result.lateralGripLimit = gripLimit;
  result.slipping = Math.abs(lateralSpeed) > gripLimit / Math.max(1, params.wheelGrip);
  return result;
}

const paramsSanitizeCache = new WeakMap<PhysicsParams, PhysicsParams>();

function safeParamValue(params: PhysicsParams, key: keyof PhysicsParams): number {
  try {
    return params[key];
  } catch {
    return Number.NaN;
  }
}

function sanitizedParams(requested: PhysicsParams): PhysicsParams {
  // 调参对象可能来自损坏的存档/遥测 JSON；非对象容器读取字段会抛错，
  // 按缺省物理参数处理，保持求解器可用。
  if (!requested || typeof requested !== "object") return DEFAULT_PHYSICS_PARAMS;
  const cached = paramsSanitizeCache.get(requested);
  if (cached) return cached;
  const keys = Object.keys(DEFAULT_PHYSICS_PARAMS) as Array<keyof PhysicsParams>;
  const values = keys.map((key) => safeParamValue(requested, key));
  if (values.every((value) => Number.isFinite(value))) {
    paramsSanitizeCache.set(requested, requested);
    return requested;
  }
  const safe = {} as PhysicsParams;
  for (let index = 0; index < keys.length; index++) {
    const key = keys[index]!;
    const value = values[index]!;
    safe[key] = Number.isFinite(value) ? value : DEFAULT_PHYSICS_PARAMS[key];
  }
  paramsSanitizeCache.set(requested, safe);
  return safe;
}

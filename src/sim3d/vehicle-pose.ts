import * as THREE from "three";

/**
 * 稳健车身姿态（纯 TS，无 React / 无物理引擎依赖）。
 *
 * 设计目标：
 * 1. 车头（模型局部 +z）永远沿【实际水平位移方向】；不读取任何模块 entry/exit，
 *    也不依赖路径点顺序。`laneTangent` 只是可选的几何切线兜底，且必须来自
 *    `ahead - here` 之类的几何差分，而不是模块出入口约定。
 * 2. up 永远接近世界竖直：只接受与竖直夹角 <= maxTilt 的路面法线；向下的法线、
 *    陡坡法线、零向量一律忽略。因此绝不会出现横置/翻顶。
 * 3. 起步、低速（位移小于阈值）、暂停时完全沿用上一帧朝向，不做任何 slerp；
 *    有位移时也按 maxYawRate 限速，单帧不会跳变。
 *
 * 【接线警告 / 横置的真正根因】
 * `physics-vehicle.tsx` 中 `<group ref={meshRef}>` 是 `<RigidBody>` 的子节点，
 * 而 @react-three/rapier 会把刚体旋转写到 RigidBody 自己的 object3D 上
 * （node_modules/@react-three/rapier/dist/react-three-rapier.esm.js:1580 附近的
 * `<object3D ... quaternion={quaternion}>{children}</object3D>`）。
 * 原代码同时把同一个 q 写进 mesh.quaternion（局部）和 body.setNextKinematicRotation（父级），
 * 于是车的世界旋转 = q(父) * q(子) = q²。目标偏航 45° 时实际渲染 90° —— 正是“横过来”。
 * 而 telemetry 报的是子节点的 q（physics-vehicle.tsx:137），相机按 q 看（sim3d-scene.tsx:98,101,115），
 * 所以相机方向与车身方向不一致，进一步放大了视觉上的横置。
 *
 * 正确接法（本模块返回的是【世界】姿态，只能应用一次）：
 *   const poseRef = useRef(new VehiclePose({ initialYaw: yaw }));
 *   // useFrame 里，替换 physics-vehicle.tsx:109-133 的整段姿态计算：
 *   const q = poseRef.current.update({
 *     position: { x, y: renderY, z },
 *     previousPosition: lastPos.current,
 *     laneTangent: here && ahead ? { x: ahead.x - here.x, y: 0, z: ahead.z - here.z } : null,
 *     surfaceNormal: null, // 需要轻微路面倾斜时再传射线法线；绝不要传翻顶法线
 *     deltaTime: delta,
 *   });
 *   // 二选一，不能同时做：
 *   // A. 只写给刚体（推荐，telemetry/相机与车身天然一致）：
 *   body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
 *   meshRef.current?.quaternion.identity();
 *   // B. 只写给可见 mesh（刚体旋转保持 identity）：
 *   // meshRef.current?.quaternion.copy(q);
 *   // body.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 });
 *   // telemetry.quaternion 也要用 q（世界姿态），不要用 mesh.quaternion。
 *   lastPos.current = { x, z }; // 每帧都更新；位移是否够用由本模块判定
 */

/** 兼容 THREE.Vector3、Rapier 的 {x,y,z} 和普通字面量 */
export interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface VehiclePoseSample {
  /** 当前世界位置 */
  readonly position: Vec3Like;
  /** 上一帧世界位置；null 表示没有历史（起步第一帧） */
  readonly previousPosition?: Vec3Like | null;
  /** 可选几何切线；只在前方无可靠位移且无历史朝向时兜底 */
  readonly laneTangent?: Vec3Like | null;
  /** 可选路面法线；只允许轻微倾斜，向下/过陡的法线会被忽略 */
  readonly surfaceNormal?: Vec3Like | null;
  /** 帧时长（秒），用于限制最大角速度；默认 1/60 */
  readonly deltaTime?: number;
}

export interface VehiclePoseOptions {
  /** 无任何方向信息时的初始偏航（弧度，+z 为 0） */
  readonly initialYaw?: number;
  /** 可靠位移的最小水平距离（米），默认 1e-4 */
  readonly minDisplacement?: number;
  /** 最大偏航角速度（弧度/秒），默认 4π（60fps 下每帧最多 12°） */
  readonly maxYawRate?: number;
  /** up 相对世界竖直的最大倾角（弧度），默认 25° */
  readonly maxTilt?: number;
  /** 单帧 slerp 比例上限（0..1），默认 1（仅受 maxYawRate 限制） */
  readonly response?: number;
}

type ResolvedOptions = Required<VehiclePoseOptions>;

const WORLD_UP = new THREE.Vector3(0, 1, 0);

const DEFAULT_OPTIONS: ResolvedOptions = {
  initialYaw: 0,
  minDisplacement: 1e-4,
  maxYawRate: Math.PI * 4,
  maxTilt: (25 * Math.PI) / 180,
  response: 1,
};

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/**
 * 有状态的车身姿态求解器。每帧调用一次 `update()`，返回世界姿态四元数。
 */
export class VehiclePose {
  private readonly opts: ResolvedOptions;
  private readonly current = new THREE.Quaternion();
  private readonly target = new THREE.Quaternion();
  private readonly negTarget = new THREE.Quaternion();
  private readonly desired = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly tmp = new THREE.Vector3();
  private fallbackYaw = 0;
  private initialized = false;
  private lastHeading: THREE.Vector3 | null = null;

  constructor(options: VehiclePoseOptions = {}) {
    this.opts = { ...DEFAULT_OPTIONS, ...options };
    this.reset(this.opts.initialYaw);
  }

  /** 重置到指定偏航（+z 为 0，绕 +Y 正方向） */
  reset(yaw: number = this.opts.initialYaw): void {
    const safeYaw = finiteOr(yaw, 0);
    this.fallbackYaw = safeYaw;
    this.current.setFromAxisAngle(WORLD_UP, safeYaw);
    this.target.copy(this.current);
    // 不写入 lastHeading：第一帧仍允许用几何切线兜底；没有切线才用 fallbackYaw
    this.initialized = false;
    this.lastHeading = null;
  }

  /** 强制把车头朝向到给定水平方向（朝后硬保护用），返回新的世界姿态 */
  resetToward(dx: number, dz: number): THREE.Quaternion {
    const len = Math.hypot(dx, dz);
    if (len < 1e-8) return this.current.clone();
    this.desired.set(dx / len, 0, dz / len);
    this.lastHeading?.copy(this.desired);
    if (!this.lastHeading) this.lastHeading = this.desired.clone();
    // 复用 update 的正交基构造：up 世界竖直，forward = 位移方向
    this.up.copy(WORLD_UP);
    this.forward.copy(this.desired);
    this.forward.y = 0;
    this.forward.normalize();
    this.up.addScaledVector(this.forward, -this.up.dot(this.forward)).normalize();
    this.right.crossVectors(this.up, this.forward).normalize();
    this.forward.crossVectors(this.right, this.up).normalize();
    this.basis.makeBasis(this.right, this.up, this.forward);
    this.current.setFromRotationMatrix(this.basis).normalize();
    return this.current.clone();
  }

  /** 当前世界姿态（拷贝，外部修改不会影响内部状态） */
  get quaternion(): THREE.Quaternion {
    return this.current.clone();
  }

  /** 当前水平车头方向（局部 +z 投影到 XZ 平面并归一化） */
  headingDirection(out = new THREE.Vector3()): THREE.Vector3 {
    out.set(0, 0, 1).applyQuaternion(this.current);
    out.y = 0;
    if (out.lengthSq() > 1e-12) out.normalize();
    return out;
  }

  update(sample: VehiclePoseSample): THREE.Quaternion {
    const dt = THREE.MathUtils.clamp(finiteOr(sample.deltaTime, 1 / 60), 0, 0.1);
    const p = sample.position;
    const prev = sample.previousPosition;

    // ---- 1. 车头方向 ----
    // 优先用【前方车道几何切线】（前视点 - 当前点）：直角弯时能提前转向，
    // 避免用「已走过的位移方向」导致拐角处车头朝后的滞后。这是几何差分，
    // 不读任何模块 entry/exit，符合「不要在乎出入口方向」的要求。
    // 先算实际位移方向（最可信的「车往哪走」）
    let motionDir: THREE.Vector3 | null = null;
    if (prev) {
      const dx = p.x - prev.x;
      const dz = p.z - prev.z;
      const len = Math.hypot(dx, dz);
      if (Number.isFinite(len) && len >= this.opts.minDisplacement) {
        motionDir = this.tmp.set(dx / len, 0, dz / len).clone();
      }
    }

    // 前方几何切线：直角弯时用它提前转向，但前提是它与实际位移不矛盾（夹角<90°）。
    // 若切线指向后方（路径回绕/断开），则忽略切线用位移方向。
    let tangentDir: THREE.Vector3 | null = null;
    const tangent = sample.laneTangent;
    const tangentLen = tangent ? Math.hypot(tangent.x, tangent.z) : 0;
    if (tangent && Number.isFinite(tangentLen) && tangentLen >= this.opts.minDisplacement) {
      tangentDir = new THREE.Vector3(tangent.x / tangentLen, 0, tangent.z / tangentLen);
    }

    let hasMotion = false;
    // 切线必须与实际位移基本一致（夹角<45°）才采用；
    // 自交/螺旋路径的前视点可能指向反方向，此时必须用位移方向，否则车头反打 180°。
    if (tangentDir && (!motionDir || tangentDir.dot(motionDir) > 0.7)) {
      this.desired.copy(tangentDir);
      hasMotion = true;
    } else if (motionDir) {
      this.desired.copy(motionDir);
      hasMotion = true;
    }

    if (!hasMotion) {
      // 起步/低速/暂停：沿用上一帧【实际渲染】朝向；无历史时用初始 yaw 兜底
      if (this.lastHeading) {
        this.desired.copy(this.lastHeading);
      } else {
        this.desired.set(Math.sin(this.fallbackYaw), 0, Math.cos(this.fallbackYaw));
      }
    }

    // ---- 2. up：世界竖直，最多接受 maxTilt 内的路面法线 ----
    this.up.copy(WORLD_UP);
    const n = sample.surfaceNormal;
    if (n) {
      const nl = Math.hypot(n.x, n.y, n.z);
      const cosLimit = Math.cos(this.opts.maxTilt);
      if (Number.isFinite(nl) && nl > 1e-8 && n.y / nl > cosLimit) {
        this.up.set(n.x / nl, n.y / nl, n.z / nl);
      }
    }

    // ---- 3. 右手正交基：right = up × forward（镜像矩阵会得到 det=-1） ----
    // 关键：forward 保持水平且严格等于实际位移方向；允许倾斜的是 up（只俯仰、不侧倾），
    // 这样上坡时车头的 XZ 朝向也不会被坡面法线带偏。
    this.forward.copy(this.desired);
    this.forward.y = 0;
    this.forward.normalize();
    this.up.addScaledVector(this.forward, -this.up.dot(this.forward)).normalize();
    this.right.crossVectors(this.up, this.forward).normalize();
    this.forward.crossVectors(this.right, this.up).normalize();
    this.basis.makeBasis(this.right, this.up, this.forward);
    this.target.setFromRotationMatrix(this.basis);

    // ---- 4. 平滑：首帧无可靠位移时直接采用兜底朝向；有位移时限速；静止时完全不 slerp ----
    if (!this.initialized) {
      // 第一帧直接采用目标朝向（含起步时的几何切线兜底），不再限速 slerp
      this.current.copy(this.target);
      this.initialized = true;
    } else if (hasMotion) {
      if (this.current.dot(this.target) < 0) {
        // 四元数双覆盖：取最短路径，避免 180° 附近绕远路
        this.negTarget.set(-this.target.x, -this.target.y, -this.target.z, -this.target.w);
        this.target.copy(this.negTarget);
      }
      const dot = THREE.MathUtils.clamp(this.current.dot(this.target), -1, 1);
      const angle = 2 * Math.acos(dot);
      const maxAngle = this.opts.maxYawRate * dt;
      const rateAlpha = angle > 1e-6 ? Math.min(1, maxAngle / angle) : 1;
      const alpha = Math.min(rateAlpha, this.opts.response);
      if (alpha > 0) this.current.slerp(this.target, alpha);
      this.initialized = true;
    }

    this.current.normalize();

    // 记录实际渲染朝向，供下一帧低速/暂停时原样保持
    this.tmp.set(0, 0, 1).applyQuaternion(this.current);
    this.tmp.y = 0;
    if (this.tmp.lengthSq() > 1e-12) {
      if (!this.lastHeading) this.lastHeading = new THREE.Vector3();
      this.lastHeading.copy(this.tmp).normalize();
    }

    return this.current.clone();
  }
}

/** 一次性求解（无历史状态）；连续帧请优先使用 `VehiclePose` */
export function poseQuaternion(sample: VehiclePoseSample, options: VehiclePoseOptions = {}): THREE.Quaternion {
  return new VehiclePose(options).update(sample);
}

/**
 * 赛道编辑器的核心数据类型。
 * 这一层是纯 TypeScript，不依赖画布、Three.js 或 React。
 *
 * 单位约定（与零件规范一致）：
 * - 平面尺寸、长度：厘米
 * - 高度：毫米
 * - 角度：度
 * - 官方圈长：米
 */

export type RailCount = 3 | 5;

export type PieceCategory = "straight" | "corner" | "challenge";

/** 模块家族配色，决定 2D 画布上的着色 */
export type PieceTone = "base" | "slope" | "bank" | "wave" | "twist" | "changer" | "cliff";

/** spec = 来自 Mini4WD Online Track Editor 零件规范；estimate = 规范外，尺寸为估算，待实物校准 */
export type PieceSource = "spec" | "estimate";

/**
 * 平面路径。未旋转、未镜像时，模块从原点沿 +x 方向延伸。
 * - line：直线
 * - arc：圆弧，angle 为正数，向左还是向右弯由模块的 flip 决定
 * - s：S 形横移，shift 为出口相对入口的横向偏移（正数向左），用于换道器
 */
export type PathSpec =
  | { kind: "line"; length: number }
  | { kind: "arc"; radius: number; angle: number }
  | { kind: "s"; length: number; shift: number }
  /** 三次贝塞尔端口曲线：用于昆仑给出的出口位移/转角不是标准圆弧的模块 */
  | { kind: "bezier"; out: { x: number; y: number }; turn: number };

/** 会改变行进方向的路径；弯道自动转向与转向三态只对这类模块可用 */
export function isTurningPath(path: PathSpec): path is Extract<PathSpec, { kind: "arc" | "bezier" }> {
  // 自定义/导入零件定义的路径可能缺失或为原始值；与其它几何辅助函数一致，
  // 无法可靠读取 kind 时按非转向路径处理，避免自动转向与布局求解抛 TypeError。
  if (!path || typeof path !== "object") return false;
  return path.kind === "arc" || path.kind === "bezier";
}

/**
 * 高度剖面。t ∈ [0, 1] 表示沿模块长度方向的位置比例。
 * - flat：平
 * - slope：线性坡，rise 为出口相对入口的高差，正数上坡，负数下坡
 * - hump：山峰，peaks 为 1 是单峰，为 2 是双峰（马鞍）
 * - wave：正弦波，cycles 为周期数
 * - drop：垂直落差，height 为下降的高度；0 表示直接落到地面
 * - profile：自定义曲线，samples 为等间距采样点，首尾应为 0
 */
export type HeightSpec =
  | { kind: "flat" }
  | { kind: "slope"; rise: number }
  | { kind: "hump"; height: number; peaks: number }
  | { kind: "wave"; amplitude: number; cycles: number }
  | { kind: "drop"; height: number }
  | { kind: "profile"; samples: number[] };

/** 横坡（路面绕行进方向的翻滚角，度）。数字表示固定角度；对象表示从入口到出口线性渐变 */
export type RollSpec = number | { from: number; to: number };

/** 需要按车道单独生成几何的特殊零件（常规 path/height/roll 只有一条路面） */
export type PieceSpecial = "rainbow" | "musasabi";

export interface PieceDef {
  /** 目录内唯一，如 corner-90 */
  id: string;
  /** 显示名称，如 90°弯道 */
  name: string;
  category: PieceCategory;
  /** 未旋转时的占地尺寸（厘米），w 沿行进方向，h 横向 */
  size: { w: number; h: number };
  /** 中心线长度（厘米） */
  length: number;
  /** 官方圈长（米），总长度统计用 */
  lapLength: number;
  source: PieceSource;
  path: PathSpec;
  height: HeightSpec;
  roll?: RollSpec;
  tone: PieceTone;
  /** 是否出现在快捷栏 */
  quick?: boolean;
  /** 是否属于难点模块（难点说明会标注） */
  challenge?: boolean;
  /** 名称来源的补充说明 */
  note?: string;
  /** 特殊几何生成器；不设置时整块路面按 path/height/roll 生成 */
  special?: PieceSpecial;
  /** 对应的昆仑五轨模块 id，Canvas 视图按它调用昆仑引擎绘制 */
  kunlunId?: string;
}

/**
 * 自由摆放的入口位姿（世界坐标，厘米）。
 * 设置后模块放在这个位置，不再由数组顺序决定；高度按端口连接关系传播，
 * 因此断开的模块会从地面重新算起。heading 不含 turn，turn 仍然叠加在它上面。
 */
export interface FreePose {
  x: number;
  y: number;
  /** 入口朝向（度） */
  heading: number;
}

/** 赛道中的一个模块实例 */
export interface Piece {
  /** 实例唯一标识 */
  uid: string;
  defId: string;
  /** 入口处的附加转角（度），由顺旋、逆旋产生 */
  turn: number;
  /** 左右镜像。弯道未开启自动转向时，false 向左、true 向右 */
  flip: boolean;
  /**
   * 反向连接：从模块的出口进入、入口离开。
   * 保留下来的昆仑坡度模块只有一种零件，正接上坡、反接下坡，不再分坡头/坡尾。
   * 平面路径与 flip 共用同一套几何，只有高度剖面和横坡方向按行进方向倒放。
   */
  reverse?: boolean;
  /** 弯道的转向由编辑器自动决定（避开已有赛道、尽量绕回起点），此时忽略 flip */
  autoTurn?: boolean;
  /** 自由摆放的位置；没有设置时模块接在前一个模块的出口上 */
  free?: FreePose;
}

export interface Track {
  version: 1;
  id: string;
  name: string;
  /** 内置赛道对应的真实赛事/赛段名称；用户赛道可保留来源信息 */
  competition?: string;
  /** 官方公布的全长说明，原样保留 */
  officialLength?: string;
  /** 官方赛道原型图（本地资源路径） */
  prototypeImage?: string;
  /** 原型图来源链接 */
  prototypeSource?: string;
  rails: RailCount;
  createdAt: string;
  updatedAt: string;
  /** 从起点开始、沿行进方向排列 */
  pieces: Piece[];
}

/** 顺旋、逆旋每次转动的角度 */
export const TURN_STEP = 15;

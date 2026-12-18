/** 速度曲线采样至少需要两个点才能连成线段。 */
export const MIN_SPARKLINE_SAMPLES = 2;

import { formatSample, safeToFixedDigits } from "./sample-format";

/** 采样容器来自持久化/外部上报；非数组时按空窗口处理，避免迭代或索引取值时崩溃。 */
export function safeSpeedSamples(samples: number[] | null | undefined): number[] {
  return Array.isArray(samples) ? samples : [];
}

/** 量程下限，避免低速时把少量采样放大成剧烈波动。 */
export const SPARKLINE_MIN_MAX = 20;

/** 速度采样的有效口径：速度不能为负，非有限暂停值与负值都不参与曲线、统计和标记。 */
function validSpeed(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** 曲线的纵轴量程与横向步进，绘制路径与事件标记共用同一缩放。 */
export function sparklineScale(samples: number[], width: number): { max: number; step: number; maxIndex: number } {
  let max = SPARKLINE_MIN_MAX;
  for (const value of samples) if (validSpeed(value) && value > max) max = value;
  const divisor = samples.length - 1;
  const finiteWidth = Number.isFinite(width) ? Math.max(0, width) : 0;
  const step = divisor > 0 ? finiteWidth / divisor : 0;
  return { max, step, maxIndex: Math.max(0, samples.length - 1) };
}

/** 单个采样点在 viewBox 内的坐标。 */
export function sparklinePoint(index: number, value: number, height: number, max: number, step: number): { x: number; y: number } {
  // 索引可能来自事件标记（持久化/导入数据里可能是 NaN 或越界值）；非有限索引按 0 处理，
  // 否则 cx 会变成 NaN，SVG 直接丢掉圆点还可能在控制台报错。
  const safeIndex = Number.isFinite(index) ? index : 0;
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const ratio = validSpeed(value) ? Math.max(0, Math.min(1, value / safeMax)) : 0;
  // step 来自取景/持久化数据，非有限值会让 SVG 坐标变成 NaN；按零步进退化到左边缘。
  const safeStep = Number.isFinite(step) ? step : 0;
  return { x: safeIndex * safeStep, y: height - ratio * (height - 2) - 1 };
}

/**
 * 事件标记的可绘制坐标：索引越界、值非有限或颜色缺失时返回 null。
 * 暂停期写入的空采样若照常绘制，会被画在曲线底部伪装成「0 速度事件」。
 */
export function markerSparklinePoint(
  index: number,
  samples: number[],
  height: number,
  scale: { max: number; step: number },
  colorOf: (type: string) => string | undefined,
  type: string,
): { x: number; y: number; color: string } | null {
  if (!Number.isInteger(index) || index < 0 || index >= samples.length) return null;
  const value = samples[index]!;
  if (!validSpeed(value)) return null;
  const color = colorOf(type);
  if (!color) return null;
  return { ...sparklinePoint(index, value, height, scale.max, scale.step), color };
}

/**
 * SVG 路径，按索引逐点生成，保留一位小数以缩小 DOM 字符串。
 * 非有限采样（暂停期的空值）不画在曲线底部伪装成 0 速度；出现缺口后重新起笔。
 */
export function sparklinePath(samples: number[], width: number, height: number, scale: { max: number; step: number }): string {
  const segments: string[] = [];
  let penDown = false;
  for (let index = 0; index < samples.length; index++) {
    if (!validSpeed(samples[index]!)) {
      penDown = false;
      continue;
    }
    const { x, y } = sparklinePoint(index, samples[index]!, height, scale.max, scale.step);
    segments.push(`${penDown ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
    penDown = true;
  }
  return segments.join(" ");
}

/** 曲线窗口内的最高车速，供调参时观察峰值。 */
export function peakSpeed(samples: number[]): number {
  let peak = 0;
  // 持久化状态里的采样容器可能被写坏；按空窗口处理，避免 HUD 汇总时抛 TypeError。
  if (!Array.isArray(samples)) return 0;
  for (const value of samples) if (validSpeed(value) && value > peak) peak = value;
  return peak;
}

/** 由累计里程（米）与行驶时长（秒）计算平均车速（km/h）；非法输入返回 0。 */
export function averageSpeedKmh(distanceMeters: number, seconds: number): number {
  if (!Number.isFinite(distanceMeters) || !Number.isFinite(seconds)) return 0;
  if (distanceMeters < 0 || seconds <= 0) return 0;
  const speed = (distanceMeters / seconds) * 3.6;
  // 距离/时长本身有限也可能在换算时溢出；无穷速度不是有效遥测，按 0 处理。
  return Number.isFinite(speed) ? speed : 0;
}

/** HUD 均速显示：无有效里程/时长时按 0 显示，避免刚进入模拟器就出现破折号。 */
export function formatAverageSpeed(distanceMeters: number, seconds: number, digits = 1): string {
  // toFixed 对 |value| >= 1e21 返回科学计数法；与其余 HUD 文案统一钳到定点可靠范围。
  const speed = Math.min(averageSpeedKmh(distanceMeters, seconds), 1e15);
  return speed.toFixed(safeToFixedDigits(digits));
}

/** 固定小数位显示；非有限值回退到占位符，避免 HUD 上出现 NaN/Infinity 文本。 */
export function formatMetric(value: number, digits: number, fallback = "—"): string {
  return formatSample(value, safeToFixedDigits(digits), fallback);
}

/** 速度曲线窗口内的算术平均；只计入有限采样，空窗口返回 0。 */
export function windowAverage(samples: number[]): number {
  let sum = 0;
  let count = 0;
  if (!Array.isArray(samples)) return 0;
  for (const value of samples) {
    if (!validSpeed(value)) continue;
    sum += value;
    count++;
  }
  if (Number.isFinite(sum)) return count > 0 ? sum / count : 0;
  // 单项有限但求和溢出时，改用按数量缩放的增量均值，保持结果有限且口径一致。
  let average = 0;
  let seen = 0;
  // 上面已经确认是数组；这里直接逐项累加，避免再构造临时数组。
  for (const value of samples) {
    if (!validSpeed(value)) continue;
    seen++;
    average = average * ((seen - 1) / seen) + value / seen;
  }
  return average;
}

/** 窗口内有限采样的数量，供绘制前判断是否足够连成曲线。 */
export function countFiniteSamples(samples: number[]): number {
  let count = 0;
  if (!Array.isArray(samples)) return 0;
  for (const value of samples) if (validSpeed(value)) count++;
  return count;
}

/** 速度曲线整体趋势：比较窗口前后各一半的均值，差在 1 km/h 内视为持平。 */
export function speedTrend(samples: number[]): "上升" | "下降" | "持平" {
  if (!Array.isArray(samples) || samples.length < MIN_SPARKLINE_SAMPLES) return "持平";
  const middle = Math.floor(samples.length / 2);
  // sparklineSummary 在模拟器每次更新时都会调用，直接在原数组上分段累加，
  // 避免 slice 出两个临时数组造成逐帧分配。口径与 windowAverage 一致：只计有限采样。
  let firstSum = 0;
  let firstCount = 0;
  let secondSum = 0;
  let secondCount = 0;
  // 极大采样会让任一半求和溢出：同时维护增量均值，溢出时用它比较趋势。
  let firstAverage = 0;
  let secondAverage = 0;
  for (let index = 0; index < samples.length; index++) {
    const value = samples[index]!;
    if (!validSpeed(value)) continue;
    if (index < middle) {
      firstSum += value;
      firstCount++;
      firstAverage = firstAverage * ((firstCount - 1) / firstCount) + value / firstCount;
    } else {
      secondSum += value;
      secondCount++;
      secondAverage = secondAverage * ((secondCount - 1) / secondCount) + value / secondCount;
    }
  }
  if (Number.isFinite(firstSum)) firstAverage = firstCount > 0 ? firstSum / firstCount : 0;
  if (Number.isFinite(secondSum)) secondAverage = secondCount > 0 ? secondSum / secondCount : 0;
  // 数组长度足够但某一段没有有效采样时，两段均值无从比较，不能把单侧数据误报成上升/下降。
  if (firstCount === 0 || secondCount === 0) return "持平";
  const delta = secondAverage - firstAverage;
  if (delta > 1) return "上升";
  if (delta < -1) return "下降";
  return "持平";
}

/** 速度曲线的无障碍摘要文本，供 svg 的 aria-label 使用。 */
export function sparklineSummary(samples: number[]): string {
  // 模拟器每次更新都会生成摘要；原先 countFiniteSamples/peakSpeed/windowAverage/speedTrend
  // 各自遍历一次采样窗口。这里单次遍历同时统计数量、峰值与前后半段均值，保持与原口径一致。
  const source = Array.isArray(samples) ? samples : [];
  const middle = Math.floor(source.length / 2);
  let validCount = 0;
  let peak = 0;
  let sum = 0;
  let firstCount = 0;
  let secondCount = 0;
  let firstAverage = 0;
  let secondAverage = 0;
  for (let index = 0; index < source.length; index++) {
    const value = source[index]!;
    if (!validSpeed(value)) continue;
    validCount++;
    if (value > peak) peak = value;
    sum += value;
    if (index < middle) {
      firstCount++;
      firstAverage = firstAverage * ((firstCount - 1) / firstCount) + value / firstCount;
    } else {
      secondCount++;
      secondAverage = secondAverage * ((secondCount - 1) / secondCount) + value / secondCount;
    }
  }
  if (validCount === 0) return "速度曲线，暂无采样";
  // 与 HUD 文案统一走定点格式化：极大有限值钳到可靠范围，避免无障碍文本出现科学计数法。
  const averageValue = Number.isFinite(sum) ? sum / validCount : windowAverage(source);
  const peakText = formatSample(peak, 0, "0");
  const average = formatSample(averageValue, 0, "0");
  // 趋势判定复用与 speedTrend 完全相同的两段均值与阈值。
  const trend = firstCount === 0 || secondCount === 0
    ? "持平"
    : secondAverage - firstAverage > 1
      ? "上升"
      : secondAverage - firstAverage < -1
        ? "下降"
        : "持平";
  return `速度曲线，最近 ${validCount} 个采样，最高 ${peakText} 公里每小时，平均 ${average} 公里每小时，整体${trend}`;
}

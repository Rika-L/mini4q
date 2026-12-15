/**
 * 判断当前浏览器能否通过系统分享面板分享文件。
 * 部分 WebView 的 canShare 实现会抛异常而非返回 false，这里吞掉异常退化到下载，
 * 避免整个图片保存流程因为一次能力探测失败而中断。
 */
export function canShareFiles(
  navigatorLike: { share?: unknown; canShare?: (data: { files: File[] }) => boolean },
  file: File,
): boolean {
  if (typeof navigatorLike.share !== "function" || typeof navigatorLike.canShare !== "function") return false;
  try {
    return navigatorLike.canShare({ files: [file] });
  } catch {
    return false;
  }
}

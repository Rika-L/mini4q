/**
 * 判断当前浏览器能否通过系统分享面板分享文件。
 * 部分 WebView 的 canShare 实现会抛异常而非返回 false，这里吞掉异常退化到下载，
 * 避免整个图片保存流程因为一次能力探测失败而中断。
 */
export function canShareFiles(
  navigatorLike: { share?: unknown; canShare?: (data: { files: File[] }) => boolean },
  file: File,
): boolean {
  if (!navigatorLike || typeof navigatorLike !== "object") return false;
  if (typeof navigatorLike.share !== "function" || typeof navigatorLike.canShare !== "function") return false;
  try {
    return navigatorLike.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * 系统分享失败后是否仍应下载文件作为兜底。
 * 用户主动取消分享不能重复下载；其它失败仍需保证用户能保存图片。
 */
export function shouldDownloadAfterShareError(error: unknown): boolean {
  return !(error instanceof DOMException && error.name === "AbortError");
}

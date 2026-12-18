/** 把 dataURL 作为文件下载（用于 3D 截图等浏览器内生成的图片）。 */
export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = typeof dataUrl === "string" ? dataUrl : "";
  link.download = typeof fileName === "string" ? fileName : "";
  clickDownloadLink(link);
}

/** 触发一次链接下载并确保临时节点从 DOM 移除。 */
function clickDownloadLink(link: HTMLAnchorElement): void {
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
  }
}

/**
 * 把 Blob 作为文件下载。立刻 revoke 会让 Safari/Firefox 在读取前丢失 URL，
 * 因此延后到下一帧释放，既保证下载开始又不长期占用内存。
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  let url: string;
  try {
    // 受限 WebView/隐私模式可能禁用 object URL；损坏的 blob 容器也不能让下载流程抛错。
    if (!blob || typeof blob !== "object" || typeof URL.createObjectURL !== "function") {
      throw new Error("object URL unavailable");
    }
    url = URL.createObjectURL(blob);
    if (typeof url !== "string" || url.length === 0) throw new Error("invalid object URL");
  } catch {
    return;
  }
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = typeof fileName === "string" ? fileName : "";
    clickDownloadLink(link);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

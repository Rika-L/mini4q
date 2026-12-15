/** 把 dataURL 作为文件下载（用于 3D 截图等浏览器内生成的图片）。 */
export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** 触发一次链接下载并确保临时节点从 DOM 移除。 */
function clickDownloadLink(link: HTMLAnchorElement): void {
  document.body.appendChild(link);
  try {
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
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  try {
    clickDownloadLink(link);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

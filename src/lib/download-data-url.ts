/** 把 dataURL 作为文件下载（用于 3D 截图等浏览器内生成的图片）。 */
export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

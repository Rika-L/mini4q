/**
 * 复制纯文本到剪贴板。优先用异步 Clipboard API；在不安全上下文或内嵌 WebView
 * 里该 API 可能缺失，退回到临时 textarea + execCommand("copy")。
 */
export async function copyText(text: string): Promise<boolean> {
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  if (nav && typeof nav === "object" && nav.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text);
      return true;
    } catch {
      // 权限被拒时继续尝试兼容路径
    }
  }
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  const active = document.activeElement as HTMLElement | null;
  let copied = false;
  try {
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    // iOS Safari 的 execCommand 只认显式选区，单靠 select() 在部分版本里复制为空。
    try {
      textarea.setSelectionRange(0, text.length);
    } catch {
      // 少数 WebView 不支持对 readonly textarea 设置选区，保留 select() 的结果继续尝试。
    }
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  } finally {
    // select() 或 execCommand() 抛错时也必须清理临时节点并恢复焦点
    textarea.remove();
    active?.focus?.();
  }
  return copied;
}

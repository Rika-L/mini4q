/** 编辑快捷键共用的模态判定：Base UI 打开态、右键菜单与原生 dialog[open]。 */
export function modalPresenceSelector(): string {
  return [
    '[role="dialog"][data-open]',
    '[role="alertdialog"][data-open]',
    '[role="dialog"][data-state="open"]',
    '[role="alertdialog"][data-state="open"]',
    '[role="menu"]',
    "dialog[open]",
  ].join(", ");
}

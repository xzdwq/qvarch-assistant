import { Menu, type BrowserWindow, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron'

/**
 * The text's own right-click menu (copy what is selected; cut, paste in a field) — the app's window and the browser's
 * popups. Where the page shows a menu of its own (the notes' tree, a note's editor), the page takes the click and this
 * one never shows.
 */
export function editMenuItems(p: ContextMenuParams): MenuItemConstructorOptions[] {
  if (p.isEditable)
    return [
      { label: 'Вырезать', role: 'cut', enabled: p.editFlags.canCut },
      { label: 'Копировать', role: 'copy', enabled: p.editFlags.canCopy },
      { label: 'Вставить', role: 'paste', enabled: p.editFlags.canPaste },
      { label: 'Выделить всё', role: 'selectAll' },
    ]
  return p.selectionText.trim() ? [{ label: 'Копировать', role: 'copy' }] : []
}

/** The window's text gets that menu (nothing selected, not a field — none). */
export function attachEditMenu(win: BrowserWindow): void {
  win.webContents.on('context-menu', (_e, p) => {
    const items = editMenuItems(p)
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win })
  })
}

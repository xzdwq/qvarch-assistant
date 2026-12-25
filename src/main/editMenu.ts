import { clipboard, Menu, type BrowserWindow, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron'
import { linkAddress } from '../shared/notebook/linkActions'
import { menuWord } from '../shared/wordAt'
import { wordAtPoint } from './textAtPoint'

/**
 * The text's own right-click menu (copy what is selected; cut, paste in a field) — the app's window and the browser's
 * popups. Where the page shows a menu of its own (the notes' tree, a note's editor), the page takes the click and this
 * one never shows. `word` — the word clicked on: copied when nothing is selected.
 */
export function editMenuItems(p: ContextMenuParams, word?: string): MenuItemConstructorOptions[] {
  const copyWord: MenuItemConstructorOptions | undefined = !p.selectionText && word ? { label: `Копировать «${menuWord(word).replace(/&/g, '&&')}»`, click: () => clipboard.writeText(word) } : undefined
  if (p.isEditable)
    return [
      { label: 'Вырезать', role: 'cut', enabled: p.editFlags.canCut },
      copyWord ?? { label: 'Копировать', role: 'copy', enabled: p.editFlags.canCopy },
      { label: 'Вставить', role: 'paste', enabled: p.editFlags.canPaste },
      { label: 'Выделить всё', role: 'selectAll' },
    ]
  if (p.selectionText.trim()) return [{ label: 'Копировать', role: 'copy' }]
  // (a link: its address, whatever it is called)
  const address = /^(https?|mailto):/i.test(p.linkURL) ? linkAddress(p.linkURL) : undefined
  if (address) return [{ label: 'Копировать адрес', click: () => clipboard.writeText(address) }]
  return copyWord ? [copyWord] : []
}

/** The window's text gets that menu (nothing selected, no word there, not a field — none). */
export function attachEditMenu(win: BrowserWindow): void {
  win.webContents.on('context-menu', async (_e, p) => {
    const items = editMenuItems(p, p.selectionText ? undefined : await wordAtPoint(win.webContents, p.x, p.y))
    if (items.length && !win.isDestroyed()) Menu.buildFromTemplate(items).popup({ window: win })
  })
}

import { clipboard, Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import { isSearchText } from '../../shared/browser'
import type { FieldEditState } from '../../shared/browser/api'

/** Native menus of the section — they open over the pages (the app's own menus would hide under them). */

/** A native menu of choices: '-' — a line, '#…' — a heading, `checked` — the current one. The picked id, or nothing. */
export function chooseMenu(items: Array<{ id: string; label: string; checked?: boolean }>, x: number, y: number, win: BrowserWindow | undefined): Promise<string | undefined> {
  return new Promise((res) => {
    let picked: string | undefined
    Menu.buildFromTemplate(
      items.map((i): MenuItemConstructorOptions =>
        i.id === '-' ? { type: 'separator' } : i.id.startsWith('#') ? { label: i.label, enabled: false } : { label: i.label, type: i.checked === undefined ? 'normal' : 'checkbox', checked: !!i.checked, click: () => (picked = i.id) },
      ),
    ).popup({
      window: win,
      x: Math.round(x),
      y: Math.round(y),
      // the click comes before the close
      callback: () => setTimeout(() => res(picked), 0),
    })
  })
}

/**
 * The address line's right-click menu, as a browser's: the field's own editing (undo, cut, copy, paste, delete,
 * select all — Chromium's own commands on the field with the typing, as in any text field) and «Вставить и перейти»
 * (or «… и найти» — the clipboard's text is not an address). At the pointer. The clipboard's text when that was
 * picked, else nothing.
 */
export async function addressMenu(field: FieldEditState, win: BrowserWindow | undefined): Promise<string | undefined> {
  const clip = ((await clipboard.readText().catch(() => '')) ?? '').trim()
  return new Promise((res) => {
    let go = false
    Menu.buildFromTemplate([
      { role: 'undo', label: 'Отменить', enabled: field.canUndo },
      { type: 'separator' },
      { role: 'cut', label: 'Вырезать', enabled: field.hasSelection },
      { role: 'copy', label: 'Копировать', enabled: field.hasSelection },
      { role: 'paste', label: 'Вставить', enabled: !!clip },
      { label: isSearchText(clip) ? 'Вставить и найти' : 'Вставить и перейти', enabled: !!clip, click: () => (go = true) },
      { role: 'delete', label: 'Удалить', enabled: field.hasSelection },
      { type: 'separator' },
      { role: 'selectAll', label: 'Выделить всё', enabled: field.hasText },
    ]).popup({ window: win, callback: () => setTimeout(() => res(go ? clip : undefined), 0) })
  })
}

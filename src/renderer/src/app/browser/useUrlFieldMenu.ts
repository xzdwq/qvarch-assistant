/**
 * The address line's right-click menu: a native one (main's addressMenu) — it opens over the pages like any menu of
 * the system, at the pointer; its editing is Chromium's own on the field (undo, the clipboard, select all), its
 * «Вставить и перейти» sends the clipboard's text as typed.
 */
export function useUrlFieldMenu(go: (text: string) => void) {
  async function openMenu(el: HTMLInputElement): Promise<void> {
    // (the field has the typing: the menu's editing acts on it)
    el.focus()
    const field = { canUndo: document.queryCommandEnabled('undo'), hasSelection: (el.selectionEnd ?? 0) > (el.selectionStart ?? 0), hasText: !!el.value }
    const text = await window.qa.browser('addressMenu', field)
    if (text) go(text)
  }
  return { openMenu }
}

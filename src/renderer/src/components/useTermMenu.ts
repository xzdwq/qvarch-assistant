import { ref } from 'vue'
import type { Terminal } from '@xterm/xterm'
import type { ILinkProviderOptions } from '@xterm/addon-web-links'
import { openUrl } from '../lib/links'
import type { MenuItem } from './MenuButton.vue'

/**
 * A terminal's right-click menu: the link under the pointer (the app's Браузер, the system's, its address copied),
 * the selection copied, the clipboard pasted, the output searched, all selected, the screen cleared. The link is known from the links
 * addon's hover (`linkHover` goes into its options).
 */
export function useTermMenu(deps: { term: () => Terminal | undefined; paste: () => void; clear: () => void; find: () => void }) {
  /** The link under the pointer now. */
  const link = ref<string>()
  const linkHover: ILinkProviderOptions = {
    hover: (_e, text) => (link.value = text),
    leave: () => (link.value = undefined),
  }
  /** The menu shown: where, and its items as they were at the right click. */
  const menu = ref<{ x: number; y: number; items: MenuItem[] }>()

  function linkItems(url: string): MenuItem[] {
    return [
      { label: 'Открыть во встроенном браузере', icon: 'globe', run: () => openUrl(url, true) },
      { label: 'Открыть в системном браузере', icon: 'external', run: () => openUrl(url, false) },
      { label: 'Копировать ссылку', icon: 'link', run: () => navigator.clipboard.writeText(url) },
    ]
  }
  function items(): MenuItem[] {
    const term = deps.term()
    const selected = !!term?.hasSelection()
    return [
      ...(link.value ? linkItems(link.value) : []),
      {
        label: 'Копировать',
        icon: 'copy',
        separated: true,
        disabled: !selected,
        run: () => {
          const t = deps.term()
          if (!t?.hasSelection()) return
          void navigator.clipboard.writeText(t.getSelection())
          t.clearSelection()
        },
      },
      { label: 'Вставить', icon: 'clipboard', run: deps.paste },
      { label: 'Найти…', icon: 'search', separated: true, run: deps.find },
      { label: 'Выделить всё', icon: 'checkSquare', run: () => deps.term()?.selectAll() },
      { label: 'Очистить экран', icon: 'trash', run: deps.clear },
    ]
  }
  /** A right click on the terminal: the menu at the pointer. */
  function openMenu(e: MouseEvent): void {
    e.preventDefault()
    menu.value = { x: e.clientX, y: e.clientY, items: items() }
  }
  /** The menu gone (an item picked, a click elsewhere, Esc): the typing goes to the shell again. */
  function closeMenu(): void {
    menu.value = undefined
    deps.term()?.focus()
  }
  return { linkHover, menu, openMenu, closeMenu }
}

import { onBeforeUnmount, onMounted } from 'vue'
import { closeTab, curPane, layout, toggleReading, toggleSplit } from '@nb/workspace/paneLayout'
import { hasKeys } from '@renderer/lib/views'
import type { NoteEditor } from './noteEditors'

/** One shortcut of the notes screen (with Ctrl / ⌘): when it applies and what it does. */
interface Shortcut {
  when: (key: string, e: KeyboardEvent) => boolean
  run: (e: KeyboardEvent) => void
}

/** A field the user types in (it has its own Ctrl+A). A button or a block's part is not one. */
const isTextField = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || !!t.closest('input, textarea, select'))

/**
 * The notes screen's shortcuts: Ctrl+N — a new note, Ctrl+Shift+F — search, Ctrl+W — close, Ctrl+\ — split, Ctrl+Tab — next tab,
 * Ctrl+E — the reading mode, Ctrl+A outside a text field — the current pane's note chosen whole (not the page with both panes).
 */
export function useNotebookKeys(actions: { newNote: () => unknown; openSearch: () => unknown; curEditor: () => NoteEditor | undefined }) {
  const shortcuts: Shortcut[] = [
    { when: (k, e) => k === 'n' && !e.shiftKey, run: () => void actions.newNote() },
    { when: (k, e) => k === 'f' && e.shiftKey, run: () => void actions.openSearch() },
    {
      when: (k) => k === 'w',
      run: () => {
        const p = curPane()
        if (p?.active) closeTab(layout.cur, p.active)
      },
    },
    { when: (_k, e) => e.key === '\\', run: () => toggleSplit() },
    {
      when: (_k, e) => e.key === 'Tab',
      run: (e) => {
        const p = curPane()
        const i = p.tabs.findIndex((t) => t.path === p.active)
        if (p.tabs.length) p.active = p.tabs[(i + (e.shiftKey ? -1 : 1) + p.tabs.length) % p.tabs.length].path
      },
    },
    { when: (_k, e) => e.code === 'KeyE' && !e.shiftKey && !e.altKey && !e.defaultPrevented, run: () => toggleReading(curPane()) },
    // (by the physical key: any keyboard layout; a board / a view in the pane — their own keys)
    {
      when: (_k, e) => e.code === 'KeyA' && !e.shiftKey && !e.altKey && !e.defaultPrevented && !isTextField(e.target) && !!actions.curEditor(),
      run: () => actions.curEditor()?.selectAll(),
    },
  ]
  function onKey(e: KeyboardEvent): void {
    // (the notes stay when another section is shown — their keys do not; nor while the other area of a split is in use)
    if (!(e.ctrlKey || e.metaKey) || !hasKeys('notebook')) return
    const k = e.key.toLowerCase()
    const s = shortcuts.find((x) => x.when(k, e))
    if (!s) return
    e.preventDefault()
    s.run(e)
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}

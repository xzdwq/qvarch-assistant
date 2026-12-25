import { inject, provide, ref, watch, type InjectionKey } from 'vue'
import { outsideNotice } from '@nb/workspace/outsideCopy'
import { NoteEditors } from './noteEditors'
import { curPane } from '@nb/workspace/paneLayout'
import { useTreeEditing } from './useTreeEditing'
import { useVaultActions } from './useVaultActions'
import { useDocTransfer } from './useDocTransfer'
import { useNoteVoice } from './useNoteVoice'
import { useVaultSearch } from './useVaultSearch'
import { useTabDrag } from './useTabDrag'
import { useNoteEvents } from './useNoteEvents'
import { useVarsPanel } from './useVarsPanel'
import { useTreeMenu } from './useTreeMenu'
import { useNotebookKeys } from './useNotebookKeys'
import { useImagePicker } from './useImagePicker'

/** A word for a moment at the bottom of the notes (an error, «exported»…). */
function useToast() {
  const msg = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  function say(t: string, ms = 4000): void {
    msg.value = t
    clearTimeout(timer)
    timer = setTimeout(() => (msg.value = ''), ms)
  }
  // (longer: where the other version of a note is has to be read)
  watch(outsideNotice, (n) => n && say(n.text, 12_000), { immediate: true })
  return { msg, say: (t: string) => say(t) }
}

/**
 * The notes screen's state and actions, made once by NotebookView and shared with its parts (the side, the panes,
 * the menus) — the vault's state itself lives in @nb/workspace.
 */
function createNotebookScreen() {
  const toast = useToast()
  const editors = new NoteEditors()
  const editing = useTreeEditing()
  const actions = useVaultActions(toast.say, editing, editors)
  const transfer = useDocTransfer(toast.say, editing.focus)
  const voice = useNoteVoice(toast.say, editors)
  const search = useVaultSearch()
  const tabs = useTabDrag()
  const events = useNoteEvents(editors)
  const vars = useVarsPanel()
  const menu = useTreeMenu(editing.focus)
  const images = useImagePicker(toast.say, editors)
  useNotebookKeys({ newNote: () => actions.newNote(), openSearch: () => search.toggleSearch(true), curEditor: () => editors.of(curPane()) })
  /** What a board says about itself (shown in its status line), by path. */
  const boardInfo = ref<Record<string, string>>({})
  /** The window of a new document of the safe is open. */
  const safeNew = ref(false)
  return { toast, editors, editing, actions, transfer, voice, search, tabs, events, vars, menu, images, boardInfo, safeNew }
}
export type NotebookScreen = ReturnType<typeof createNotebookScreen>

const SCREEN: InjectionKey<NotebookScreen> = Symbol('notebookScreen')
/** Made by the screen (NotebookView) for its parts. */
export function provideNotebookScreen(): NotebookScreen {
  const s = createNotebookScreen()
  provide(SCREEN, s)
  return s
}
/** The screen's state in one of its parts. */
export function useNotebookScreen(): NotebookScreen {
  const s = inject(SCREEN)
  if (!s) throw new Error('useNotebookScreen() outside the notes screen')
  return s
}

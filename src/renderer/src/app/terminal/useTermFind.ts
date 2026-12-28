import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { findProblem, foundLabel, isFindKey, NOTHING_FOUND, textToFind, type TermFindQuery, type TermFound } from '@shared/terminalFind'
import { termPlaceOf } from '@shared/terminalDock'
import { termDock } from '../../lib/termDock'
import type { TermShells } from './useTermShells'

/**
 * The search in the terminals' output: one bar for both panes, searching the terminal in front of the current pane —
 * the focus goes to another terminal, the search goes with it (the same text, counted there). Opened by Ctrl+F, the
 * button by the zoom, the right click's menu; Esc in the bar closes it.
 */
export function useTermFind(shells: Pick<TermShells, 'byId' | 'curId' | 'paneRefs'>) {
  const { byId, curId, paneRefs } = shells
  const asked = ref(false)
  const query = reactive<TermFindQuery>({ text: '', matchCase: false, regex: false })
  const found = ref<TermFound>(NOTHING_FOUND)
  const input = ref<HTMLInputElement>()
  /** The panes' box (its keys are the terminal's). */
  const root = ref<HTMLElement>()

  /** On screen: opened, and there is a terminal to search. */
  const open = computed(() => asked.value && !!byId(curId.value))
  const current = computed<TermFindQuery | undefined>(() => (open.value ? { ...query } : undefined))
  /** What a terminal searches: the query — the one in front, nothing — the others. */
  const queryFor = (id: string): TermFindQuery | undefined => (id === curId.value ? current.value : undefined)
  const label = computed(() => foundLabel(query, found.value))
  const problem = computed(() => findProblem(query))
  /** The terminal searched, by name. */
  const where = computed(() => byId(curId.value)?.title ?? '')
  const pane = () => (curId.value ? paneRefs.get(curId.value) : undefined)

  watch([curId, open], () => (found.value = NOTHING_FOUND))
  function onFound(id: string, r: TermFound): void {
    if (id === curId.value) found.value = r
  }

  /** The bar opened, the cursor in it; one line selected in the terminal becomes what is searched. */
  function openFind(): void {
    if (!byId(curId.value)) return
    if (document.activeElement !== input.value || !input.value) {
      const picked = textToFind(pane()?.ownSelection() ?? '', query.regex)
      if (picked) query.text = picked
    }
    asked.value = true
    void nextTick(() => {
      input.value?.focus()
      input.value?.select()
    })
  }
  /** Closed: the marks go, the typing goes to the shell again. */
  function closeFind(): void {
    asked.value = false
    pane()?.focus()
  }
  const toggleFind = (): void => (open.value ? closeFind() : openFind())
  const step = (dir: 'up' | 'down'): void => pane()?.findStep(dir)

  /** The key heard before the shell and before the section over the panel (its own Ctrl+F). */
  function onKey(e: KeyboardEvent): void {
    const at = e.target as Node
    const inPanes = !!root.value?.contains(at)
    // (nothing focused — the terminal's section on screen answers for the window)
    const nowhere = at === document.body && termDock.sectionShown && termPlaceOf(termDock) === 'section'
    if (!inPanes && !nowhere) return
    if (!isFindKey(e, inPanes && at !== input.value && !!pane()?.inFullScreenProgram())) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) openFind()
  }
  onMounted(() => window.addEventListener('keydown', onKey, true))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
  return { open, query, input, root, label, problem, where, found, queryFor, onFound, openFind, closeFind, toggleFind, step }
}

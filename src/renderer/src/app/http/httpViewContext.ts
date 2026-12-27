import { computed, inject, provide, ref, watch, type InjectionKey } from 'vue'
import { FOLDER_TABS, REQUEST_TABS } from './httpFeatures'
import { useHttpCollection } from './useHttpCollection'
import { useHttpRunner } from './useHttpRunner'
import { pointerTravel } from '../../lib/cssZoom'

const SIDE_KEY = 'qa.http.side'
const HIDDEN_KEY = 'qa.http.hidden'

/** The requests panel: its width (dragged, like the notebook's), hidden or not, and which of its drawers is open. */
function useHttpSide() {
  const sideW = ref(Math.min(560, Math.max(200, Number(localStorage.getItem(SIDE_KEY)) || 280)))
  /** The requests panel hidden (like the notebook's): the request takes the width. */
  const sideHidden = ref(localStorage.getItem(HIDDEN_KEY) === '1')
  watch(sideHidden, (v) => {
    try {
      localStorage.setItem(HIDDEN_KEY, v ? '1' : '0')
    } catch {
      // fine
    }
  })
  /** The feature whose page is in the request's place, and the one whose drawer is under the tree (their ids). */
  const page = ref<string>()
  const drawer = ref<string>()
  const openOf = (at: typeof page) => (id: string) => computed({ get: () => at.value === id, set: (on) => void (at.value = on ? id : at.value === id ? undefined : at.value) })
  /** Whose variables are shown: an environment's (its id), none — the common ones. */
  const varsOf = ref<string>()
  function dragSide(e: PointerEvent): void {
    e.preventDefault()
    const d = pointerTravel(e)
    const w0 = sideW.value
    const move = (ev: PointerEvent) => (sideW.value = Math.min(560, Math.max(200, w0 + d(ev).x)))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
      try {
        localStorage.setItem(SIDE_KEY, String(sideW.value))
      } catch {
        // fine
      }
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  return { sideW, sideHidden, page, drawer, pageOpen: openOf(page), drawerOpen: openOf(drawer), varsOf, dragSide }
}

/** Everything the HTTP section's parts share: the collection, the runs, the side panel, the open tab. */
function createHttpView() {
  const collection = useHttpCollection()
  const runner = useHttpRunner(collection)
  const side = useHttpSide()
  // (whatever way a request is opened — a new one, a pasted one, a chain's step — it is what is shown)
  watch(collection.sel, () => (side.page.value = undefined))
  /** The open tab of a request and of a folder (kept while other nodes are selected). */
  const tab = ref(REQUEST_TABS[0].id)
  const folderTab = ref(FOLDER_TABS[0].id)
  return { collection, runner, side, tab, folderTab }
}
export type HttpView = ReturnType<typeof createHttpView>
const HTTP_VIEW: InjectionKey<HttpView> = Symbol('httpView')

/** The HTTP section's shared state, made by the section and given to its parts. */
export function provideHttpView(): HttpView {
  const view = createHttpView()
  provide(HTTP_VIEW, view)
  return view
}
/** The HTTP section's shared state, inside one of its parts. */
export function useHttpView(): HttpView {
  const view = inject(HTTP_VIEW)
  if (!view) throw new Error('useHttpView: outside the HTTP section')
  return view
}

import type { Component } from 'vue'
import type { HttpBodyMode, HttpFolder, HttpNode, HttpRequest } from '@shared/http'
import type { MenuItem } from '../../components/MenuButton.vue'
import { HTTP_FEATURES } from './httpFeatures'
import type { HttpCollection } from './useHttpCollection'

/** A tab's screen: the component and what it is given (the node, the folders it lies in — the outermost first). */
export interface HttpTabView<T extends HttpNode> {
  view: Component
  bind: (node: T, folders: HttpFolder[]) => Record<string, unknown>
}
/** What a feature shows (`features/<id>/view.ts`, its `view`); every part is its own to have or not. */
export interface HttpFeatureView {
  /** By the ids of its spec's tabs. */
  requestTabs?: Record<string, HttpTabView<HttpRequest>>
  folderTabs?: Record<string, HttpTabView<HttpFolder>>
  /** Buttons over the request and over its answer (given `req`), over the collection's tree. */
  requestBar?: Component
  answerBar?: Component
  treeBar?: Component
  /** A page in the request's place, a drawer under the tree — opened by its own button (`side.pageOpen`, `drawerOpen`). */
  page?: Component
  drawer?: Component
  /** The editor of a kind of body, in the «Тело» tab (given `req`). */
  bodies?: Partial<Record<HttpBodyMode, Component>>
  /** Lives while the section is open, over all of it (given `root`). */
  over?: Component
  /** What it adds to the tree's «+». */
  adds?: (c: HttpCollection) => MenuItem[]
}

/** The features' screens, found by the build. */
const FOUND = import.meta.glob<HttpFeatureView>('./features/*/view.ts', { eager: true, import: 'view' })
const BY_ID = new Map(Object.entries(FOUND).map(([file, v]) => [file.split('/')[2], v]))
const VIEWS = HTTP_FEATURES.flatMap((f) => {
  const view = BY_ID.get(f.id)
  return view ? [{ id: f.id, view }] : []
})
type Part = 'requestBar' | 'answerBar' | 'treeBar' | 'page' | 'drawer' | 'over'

/** The features' components of a place, in the features' order. */
export const partsOf = (part: Part): Array<{ id: string; view: Component }> => VIEWS.flatMap(({ id, view }) => (view[part] ? [{ id, view: view[part] }] : []))
export const addsOf = (c: HttpCollection): MenuItem[] => VIEWS.flatMap(({ view }) => view.adds?.(c) ?? [])

/** The body kinds with an editor of a feature's own. */
export const BODY_VIEWS = new Map(VIEWS.flatMap(({ view }) => Object.entries(view.bodies ?? {})))

const tabsOf = <T extends HttpNode>(pick: (v: HttpFeatureView) => Record<string, HttpTabView<T>> | undefined) => new Map(VIEWS.flatMap(({ view }) => Object.entries(pick(view) ?? {})))
/** The tabs' screens by their ids (every tab of a spec has one — the tests check it). */
export const REQUEST_TAB_VIEWS = tabsOf((v) => v.requestTabs)
export const FOLDER_TAB_VIEWS = tabsOf((v) => v.folderTabs)

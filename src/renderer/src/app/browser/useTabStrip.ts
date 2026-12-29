import { reactive, ref, watch, type Ref } from 'vue'
import { addToGroup, browserId, groupOf, isPinned, leaveGroup, newGroup, pinTab, stripItems, ungroup, unpinTab, type BrowserTab, type StripItem, type TabGroup } from '@shared/browser'
import type { MenuItem } from '../../components/MenuButton.vue'
import { bLayout, type BPane } from '../../lib/browser'

/** How a group is named on the strip: its name, else how many tabs it has. */
export const groupLabel = (g: TabGroup): string => g.name || `${g.tabs.length} вкл.`

/**
 * The panes' strips of tabs as the person works with them: which group is open (the one of the tab shown — folded
 * again by its head; another tab shown — every group folded; in a column — each group on its own), a tab's menu (pin, groups, its sound, close), a group's
 * editor (its name, colour, undone, closed). The rules of the strip are shared/browser/tabStrip's.
 */
export function useTabStrip(deps: { inColumn: Ref<boolean>; byId: (id?: string) => BrowserTab | undefined; show: (pi: number, id: string) => void; closeTab: (id: string) => void; focusPage: (id: string) => void }) {
  /** Groups folded by their head while their tab is shown (forgotten once another tab is shown). */
  const folded = reactive(new Set<string>())
  watch(
    () => bLayout.panes.map((p) => p.active).join(),
    () => folded.clear(),
  )
  /** A group kept open while one of its tabs is dragged (dragged out of it, it does not fold under the pointer). */
  const heldOpen = ref<string>()
  /** The open group of a pane's row: the one of its shown tab (not folded by its head), or the one held while dragging. */
  function openGroupOf(p: BPane): string | undefined {
    const g = p.active ? groupOf(p, p.active) : undefined
    if (heldOpen.value && p.groups?.some((x) => x.id === heldOpen.value)) return heldOpen.value
    return g && !folded.has(g.id) ? g.id : undefined
  }
  /** A pane's tabs as drawn: a row opens one group, a column — every group not folded (the shown tab always seen). */
  function itemsOf(p: BPane): StripItem[] {
    if (deps.inColumn.value) return stripItems(p, (g) => !g.folded, true)
    const open = openGroupOf(p)
    return stripItems(p, (g) => g.id === open)
  }
  /** A group's head clicked: open — folded; folded — opened (in a row — on the tab of it shown last). */
  function clickGroup(pi: number, g: TabGroup): void {
    if (deps.inColumn.value) return void (g.folded = !g.folded)
    const p = bLayout.panes[pi]
    if (openGroupOf(p) === g.id) return void folded.add(g.id)
    folded.delete(g.id)
    const id = p.active && g.tabs.includes(p.active) ? p.active : (g.last ?? g.tabs[0])
    deps.show(pi, id)
    deps.focusPage(id)
  }
  /** A group's tabs playing sound (its folded head shows it). */
  const groupAudible = (g: TabGroup) => g.tabs.some((id) => deps.byId(id)?.audible)

  function toggleMute(id: string): void {
    const t = deps.byId(id)
    if (t) window.qa.browser('mute', id, !t.muted)
  }

  // ---------- a tab's menu (its right click) ----------
  const tabMenu = ref<{ x: number; y: number; items: MenuItem[] }>()
  function groupItems(p: BPane, id: string): MenuItem[] {
    const own = groupOf(p, id)
    const others = (p.groups ?? []).filter((g) => g !== own)
    return [
      { label: 'Добавить в новую группу', icon: 'layers', separated: true, run: () => newGroup(p, [id], browserId()) },
      ...others.map((g) => ({ label: `В группу «${groupLabel(g)}»`, icon: 'layers', run: () => addToGroup(p, id, g.id) })),
      ...(own ? [{ label: 'Убрать из группы', icon: 'x', run: () => leaveGroup(p, id) }] : []),
    ]
  }
  function openTabMenu(e: MouseEvent, pi: number, id: string): void {
    const p = bLayout.panes[pi]
    const t = deps.byId(id)
    if (!p || !t) return
    const pinned = isPinned(p, id)
    const sound: MenuItem[] = t.audible || t.muted ? [{ label: t.muted ? 'Включить звук' : 'Выключить звук', icon: t.muted ? 'volume' : 'volumeOff', separated: true, run: () => toggleMute(id) }] : []
    tabMenu.value = {
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: pinned ? 'Открепить' : 'Закрепить', icon: 'pin', run: () => (pinned ? unpinTab(p, id) : pinTab(p, id)) },
        ...(pinned ? [] : groupItems(p, id)),
        ...sound,
        { label: 'Закрыть', icon: 'x', separated: true, disabled: pinned, title: pinned ? 'Закреплённую вкладку сначала открепите' : undefined, run: () => deps.closeTab(id) },
      ],
    }
  }

  // ---------- a group's editor (its head's right click) ----------
  const groupEdit = ref<{ pi: number; id: string; anchor: HTMLElement }>()
  const editedGroup = () => {
    const e = groupEdit.value
    return e ? bLayout.panes[e.pi]?.groups?.find((g) => g.id === e.id) : undefined
  }
  function openGroupEditor(e: MouseEvent, pi: number, g: TabGroup): void {
    groupEdit.value = { pi, id: g.id, anchor: e.currentTarget as HTMLElement }
  }
  /** The group undone: its tabs stay where they are, ungrouped. */
  function ungroupEdited(): void {
    const e = groupEdit.value
    const p = e && bLayout.panes[e.pi]
    if (p && e) ungroup(p, e.id)
    groupEdit.value = undefined
  }
  /** The group's tabs closed (a pinned one is in no group). */
  function closeEditedGroup(): void {
    const g = editedGroup()
    groupEdit.value = undefined
    for (const id of g?.tabs ?? []) deps.closeTab(id)
  }
  return { openGroupOf, itemsOf, clickGroup, heldOpen, groupAudible, toggleMute, tabMenu, openTabMenu, groupEdit, editedGroup, openGroupEditor, ungroupEdited, closeEditedGroup }
}

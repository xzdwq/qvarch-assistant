import { inject, nextTick, onBeforeUnmount, onMounted, provide, ref, type InjectionKey, type Ref } from 'vue'
import { AGENT_PANEL_MODES, PANEL_WIDTH, isPanelKey, type AgentPanelMode, type AgentPanelSide } from '@shared/agent/panel'
import { ROW_SIDES } from '@shared/panelSides'
import { PANEL_GROUPINGS, PANEL_SORTS, type PanelGrouping, type PanelSort } from '@shared/agent/panelList'
import { storedRef } from '@renderer/lib/storedRef'
import { openChatsInPanel, roomOf } from '@renderer/lib/chat'
import { onAppLink } from '@renderer/lib/links'
import { parseChatLink } from '@shared/notebook/links'
import { ownChatIds } from '@renderer/lib/ownChats'
import { isLocal } from '@renderer/lib/localChatRooms'

/** The agent panel's state: shown or not, how and on which side, its list's grouping and order, which chat is open in it, how wide. */
export interface AgentPanelState {
  open: Ref<boolean>
  mode: Ref<AgentPanelMode>
  /** The window's side it is on. */
  side: Ref<AgentPanelSide>
  /** How its list of every chat is grouped and ordered. */
  group: Ref<PanelGrouping>
  sort: Ref<PanelSort>
  /** The chat open in it (none — the list). */
  room: Ref<string | undefined>
  width: Ref<number>
  toggle: () => void
  /** Shown (with this chat open). */
  show: (room?: string) => void
  /** A word for the person from outside the panel (a chat's link that opens nothing): shown once by the panel. */
  notice: Ref<string>
  /** Called by the panel once it is in the page (its code loads on the first opening): takes the typing if asked to. */
  mounted: () => void
}

const KEY: InjectionKey<AgentPanelState> = Symbol('agentPanel')
const oneOf = <T extends string>(list: readonly T[], r: Ref<T>, fallback: T): Ref<T> => {
  if (!list.includes(r.value)) r.value = fallback
  return r
}

/** The typing put into the panel: its chat's input, else its list's search. */
function focusPanel(): void {
  void nextTick(() =>
    requestAnimationFrame(() => {
      const panel = document.querySelector<HTMLElement>('[data-agent-panel]')
      panel?.querySelector<HTMLElement>('textarea, input')?.focus()
    }),
  )
}

/** Made once by the window (the logo opens it from any section; Ctrl+J — from the keyboard, the typing put into it). */
export function provideAgentPanel(): AgentPanelState {
  const open = ref(false)
  /** Opened from the keyboard: the typing goes into it as soon as it is there. */
  let typeHere = false
  const room = storedRef<string | undefined>('qa.agent.panel.room', undefined)
  const state: AgentPanelState = {
    open,
    mode: oneOf(AGENT_PANEL_MODES, storedRef<AgentPanelMode>('qa.agent.panel.mode', 'popup'), 'popup'),
    side: oneOf(ROW_SIDES,storedRef<AgentPanelSide>('qa.agent.panel.side', 'left'), 'left'),
    group: oneOf(PANEL_GROUPINGS, storedRef<PanelGrouping>('qa.agent.panel.group', 'places'), 'places'),
    sort: oneOf(PANEL_SORTS, storedRef<PanelSort>('qa.agent.panel.sort', 'updated'), 'updated'),
    room,
    width: storedRef('qa.agent.panel.width', PANEL_WIDTH.initial),
    toggle: () => void (open.value = !open.value),
    show: (id) => {
      if (id) room.value = id
      open.value = true
    },
    notice: ref(''),
    mounted: () => {
      if (typeHere) focusPanel()
      typeHere = false
    },
  }
  // (heard before anything in the window takes it: an editor, a terminal)
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || !isPanelKey(e)) return
    e.preventDefault()
    e.stopPropagation()
    state.toggle()
    typeHere = open.value
    if (open.value) focusPanel()
  }
  // (a chat's link clicked anywhere — a note, a chat, a message: the chat opened here; not one's — the list, said why)
  onAppLink('chat', (url) => {
    const id = parseChatLink(url)
    if (id && roomOf(id)) return state.show(id)
    room.value = undefined
    open.value = true
    state.notice.value = 'Чата по этой ссылке нет среди ваших: вы не в нём или он удалён'
  })
  // (a chat of one's own lives in no note: asked to open — the panel shows it)
  openChatsInPanel((id) => (ownChatIds.value.has(id) || isLocal(id)) && (state.show(id), true))
  onMounted(() => window.addEventListener('keydown', onKey, true))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
  provide(KEY, state)
  return state
}
/** The panel, if this window has one (the island's has none). */
export const agentPanelIfAny = (): AgentPanelState | undefined => inject(KEY, undefined)
export function useAgentPanel(): AgentPanelState {
  const s = inject(KEY)
  if (!s) throw new Error('agent panel: not provided')
  return s
}

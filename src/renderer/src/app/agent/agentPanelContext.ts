import { inject, provide, ref, type InjectionKey, type Ref } from 'vue'
import { AGENT_PANEL_MODES, AGENT_PANEL_TABS, PANEL_WIDTH, type AgentPanelMode, type AgentPanelTab } from '@shared/agent/panel'
import { storedRef } from '@renderer/lib/storedRef'

/** The agent panel's state: shown or not, how, which list, which chat is open in it, how wide. */
export interface AgentPanelState {
  open: Ref<boolean>
  mode: Ref<AgentPanelMode>
  tab: Ref<AgentPanelTab>
  /** The chat open in it (none — the list). */
  room: Ref<string | undefined>
  width: Ref<number>
  toggle: () => void
  /** Shown (with this chat open). */
  show: (room?: string) => void
}

const KEY: InjectionKey<AgentPanelState> = Symbol('agentPanel')
const oneOf = <T extends string>(list: readonly T[], r: Ref<T>, fallback: T): Ref<T> => {
  if (!list.includes(r.value)) r.value = fallback
  return r
}

/** Made once by the window (the logo opens it from any section). */
export function provideAgentPanel(): AgentPanelState {
  const open = ref(false)
  const room = storedRef<string | undefined>('qa.agent.panel.room', undefined)
  const state: AgentPanelState = {
    open,
    mode: oneOf(AGENT_PANEL_MODES, storedRef<AgentPanelMode>('qa.agent.panel.mode', 'popup'), 'popup'),
    tab: oneOf(AGENT_PANEL_TABS, storedRef<AgentPanelTab>('qa.agent.panel.tab', 'own'), 'own'),
    room,
    width: storedRef('qa.agent.panel.width', PANEL_WIDTH.initial),
    toggle: () => void (open.value = !open.value),
    show: (id) => {
      if (id) room.value = id
      open.value = true
    },
  }
  provide(KEY, state)
  return state
}
export function useAgentPanel(): AgentPanelState {
  const s = inject(KEY)
  if (!s) throw new Error('agent panel: not provided')
  return s
}

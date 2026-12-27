import { computed, type Component, type Ref } from 'vue'
import HttpEnvSection from '../blocks/http/HttpEnvSection.vue'
import HttpKindSection from '../blocks/http/HttpKindSection.vue'
import LoopLimits from '../blocks/loop/LoopLimits.vue'
import type { BlockInfo } from '../domain/blockInfo'
import { LOOP_MAX, type LoopInfo } from '../domain/loop'
import { noteRun } from '@nb/engine'
import { fieldPaths } from '@shared/notebook/hiddenFields'
import HideSection from './HideSection.vue'
import RunOnSection from './RunOnSection.vue'
import { runOnSetting } from './runOn'

/**
 * A block's settings behind the gear in its head (RunHead): each a section of the menu, in the order of
 * BLOCK_SETTING_SECTIONS. A new setting = its field here, its section component, a line in the registry.
 */

/** What a block hides from the AI (`hide`), how that is changed, the fields it may pick from. */
export interface HideSetting {
  /** none — nothing hidden; [] — all of it; else these fields. */
  hide?: readonly string[]
  set(hide: readonly string[] | undefined): void
  /** The fields of its value now (its last result) — offered when picking. */
  fields(): string[]
}
/** A loop's limits: how its passes go (`serial` — always one by one, a browser scenario inside). */
export interface LoopSetting {
  info: LoopInfo
  serial: boolean
  set(patch: Partial<Pick<LoopInfo, 'parallel' | 'max' | 'pause'>>): void
}
/** A request's environment of the HTTP section (none — the one picked there). */
export interface HttpEnvSetting {
  name?: string
  set(name: string | undefined): void
}
/** What a request block is (plain HTTP or GraphQL) and whether it takes the built-in browser's sign-in. */
export interface HttpKindSetting {
  graphql: boolean
  setGraphql(on: boolean): void
  login: boolean
  setLogin(on: boolean): void
  /** The sign-in is set apart from what such a request does by itself. */
  ownLogin: boolean
  /** Seconds: for the answer, then for a stream (none — the defaults). */
  timeout?: number
  setTimeout(sec: number | undefined): void
  /** A stream run by hand goes on till it is stopped. */
  live: boolean
  setLive(on: boolean): void
}
/** The values a block is run by (none — by hand, in its place). */
export interface RunOnSetting {
  names: readonly string[]
  set(names: readonly string[]): void
  /** The values of the note that may run it (`used` — its text has the name), looked for when asked. */
  offered(): Array<{ name: string; used: boolean }>
  /** In a loop its passes run it. */
  inLoop: boolean
}
/** The settings a block has (a block without one — no such section). */
export interface BlockSettings {
  loop?: LoopSetting
  httpKind?: HttpKindSetting
  httpEnv?: HttpEnvSetting
  runOn?: RunOnSetting
  hide?: HideSetting
}
export type BlockSettingKey = keyof BlockSettings

/** A section of the gear's menu: its title, its component (gets `setting`), whether it is set (the gear lit). */
interface SettingSection<K extends BlockSettingKey> {
  key: K
  title: string
  component: Component
  isSet(s: NonNullable<BlockSettings[K]>): boolean
}
const section = <K extends BlockSettingKey>(s: SettingSection<K>) => s as unknown as SettingSection<BlockSettingKey>
export const BLOCK_SETTING_SECTIONS: ReadonlyArray<SettingSection<BlockSettingKey>> = [
  section({ key: 'loop', title: 'Проходы цикла', component: LoopLimits, isSet: ({ info }) => info.parallel > 1 || info.max !== LOOP_MAX || !!info.pause }),
  section({ key: 'httpKind', title: 'Запрос', component: HttpKindSection, isSet: (s) => s.ownLogin || !!s.timeout || s.live }),
  section({ key: 'httpEnv', title: 'Окружение HTTP', component: HttpEnvSection, isSet: (s) => !!s.name }),
  section({ key: 'runOn', title: 'Запускать по значению', component: RunOnSection, isSet: (s) => s.names.length > 0 }),
  section({ key: 'hide', title: 'Скрыть от ИИ', component: HideSection, isSet: (s) => !!s.hide }),
]

type Fence = { info: Ref<BlockInfo>; patchInfo(p: Partial<BlockInfo>): void }
/** A fenced block's `hide` read and written in its info line; its fields — from the value it published. */
export function hideSetting(fence: Fence, notePath: () => string): HideSetting {
  return {
    get hide() {
      return fence.info.value.hide
    },
    set: (hide) => fence.patchInfo({ hide: hide ? [...hide] : undefined }),
    fields: () => {
      const name = fence.info.value.name
      return name ? fieldPaths(noteRun(notePath()).ctx[name]?.value) : []
    },
  }
}
/** The settings of a block that gives a value (it may hide it from the AI). */
export const valueBlockSettings = (fence: Fence, notePath: () => string) => computed<BlockSettings>(() => (void fence.info.value.hide, { hide: hideSetting(fence, notePath) }))
/** The settings of a block that runs: what runs it, what of its value it hides from the AI. */
export const runBlockSettings = (fence: Fence & { body: Ref<string> }, at: { path: string; line: number }) =>
  computed<BlockSettings>(() => (void fence.info.value.hide, { runOn: runOnSetting(fence, at), hide: hideSetting(fence, () => at.path) }))

import { computed, type Component, type Ref } from 'vue'
import LoopLimits from '../blocks/loop/LoopLimits.vue'
import type { BlockInfo } from '../domain/blockInfo'
import { LOOP_MAX, type LoopInfo } from '../domain/loop'
import { noteRun } from '@nb/engine'
import { fieldPaths } from '@shared/notebook/hiddenFields'
import HideSection from './HideSection.vue'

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
/** The settings a block has (a block without one — no such section). */
export interface BlockSettings {
  loop?: LoopSetting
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

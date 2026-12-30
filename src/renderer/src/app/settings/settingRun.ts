import type { ActionRun } from '@shared/actions/action'
import { planLine } from '@shared/actions/plan'
import type { ActionValue } from '@shared/values/value'
import { cssHex } from '../../lib/cssColor'
import { steppedNumber, type AppSettings, type SettingField } from './settingField'
import { settingAction } from './settingFields'
import { saveSettings } from './settingStores'

/** A value as it is kept: a colour's variant — the colour its variable has now, a number — by its step. */
export function keptValue(f: SettingField, v: ActionValue): ActionValue {
  if (typeof v === 'number') return steppedNumber(f, v)
  const cssVar = f.options?.find((o) => o.id === v)?.cssVar
  return (cssVar && cssHex(cssVar)) || v
}
/** The setting's value now, as its variants name it (a colour of one's own — as it is). */
export function shownValue(f: SettingField, s: AppSettings): ActionValue {
  const v = f.read(s)
  return f.options?.find((o) => keptValue(f, o.id) === v)?.id ?? v
}
/** Set from the search or by the AI: only this value is kept, every window follows. */
export const settingRun =
  (f: SettingField): ActionRun =>
  async ({ value }) => {
    const kept = keptValue(f, value)
    await saveSettings(f.write(kept))
    return { said: planLine([{ do: f.id, with: { value: typeof kept === 'number' ? kept : value } }], () => settingAction(f)) }
  }

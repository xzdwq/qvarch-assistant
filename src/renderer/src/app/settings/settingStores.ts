import type { PublicSettings } from '@shared/types'
import { setWorkPref, workPrefs } from '../../lib/agent/workFeed'
import { appZoom, setAppZoom } from '../../lib/appZoom'
import { browserSettings, setBrowserSettings } from '../../lib/browser'
import type { AppSettings, AppSettingsPatch, KeptApart } from './settingField'

/** Where what is not in the app's settings is kept: what it is now (followed), a part of it set. */
interface SettingStore<T> {
  now: () => T
  save: (patch: Partial<T>) => unknown
}
const STORES: { [K in keyof KeptApart]: SettingStore<KeptApart[K]> } = {
  browser: { now: () => browserSettings.value, save: setBrowserSettings },
  agentWork: {
    now: () => workPrefs.value,
    save: (p) => {
      if (p.show) setWorkPref('show', p.show)
      if (p.think) setWorkPref('think', p.think)
    },
  },
  window: { now: () => ({ zoom: appZoom.value }), save: (p) => p.zoom !== undefined && setAppZoom(p.zoom) },
}
const APART = Object.keys(STORES) as Array<keyof KeptApart>

/** The app's settings with everything kept apart from them, as they are now. */
export const withStores = (s: PublicSettings): AppSettings => ({ ...s, browser: STORES.browser.now(), agentWork: STORES.agentWork.now(), window: STORES.window.now() })

const saveApart = <K extends keyof KeptApart>(key: K, patch: Partial<KeptApart[K]>): unknown => STORES[key].save(patch)
/** Each part of a patch kept in its own place; the app's settings after it (undefined — none of them changed). */
export async function saveSettings(patch: AppSettingsPatch): Promise<PublicSettings | undefined> {
  const own = { ...patch }
  for (const key of APART) {
    const part = patch[key]
    delete own[key]
    if (part) await saveApart(key, part)
  }
  return Object.keys(own).length ? window.qa.updateSettings(own) : undefined
}

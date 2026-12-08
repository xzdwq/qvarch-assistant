import { computed, ref, watch } from 'vue'
import { DATE_PRESETS, DEFAULT_DATE_FORMAT, isDateFormat, searchFormats } from '@shared/dateFormat'

/**
 * How dates are written in notes: the format a new date takes (the last one chosen) and the formats one wrote oneself
 * (kept with the presets: the editor finds dates of all of them). Kept on this computer.
 */
const KEY = 'qa.dateFormats'
const CUSTOM_MAX = 8

interface Prefs {
  current: string
  custom: string[]
}
function read(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>
    const custom = Array.isArray(p.custom) ? p.custom.filter((f): f is string => typeof f === 'string' && isDateFormat(f)).slice(0, CUSTOM_MAX) : []
    return { current: typeof p.current === 'string' && isDateFormat(p.current) ? p.current : DEFAULT_DATE_FORMAT, custom }
  } catch {
    return { current: DEFAULT_DATE_FORMAT, custom: [] }
  }
}
const prefs = ref<Prefs>(read())
watch(prefs, (p) => localStorage.setItem(KEY, JSON.stringify(p)), { deep: true })

/** The format a new date is written in. */
export const dateFormat = computed(() => prefs.value.current)
/** The formats offered: the presets, then one's own. */
export const dateFormatsOffered = computed(() => [...DATE_PRESETS, ...prefs.value.custom.filter((f) => !(DATE_PRESETS as readonly string[]).includes(f))])
/** The formats dates are found in (each with a time and without). */
export const dateFormatsKnown = computed(() => searchFormats([prefs.value.current, ...dateFormatsOffered.value]))

/** A format chosen: new dates take it; one's own is kept with the presets. */
export function chooseDateFormat(fmt: string): void {
  if (!isDateFormat(fmt)) return
  const base = fmt.replace(/\s*H{1,2}:mm$/, '')
  const custom = (DATE_PRESETS as readonly string[]).includes(base) ? prefs.value.custom : [base, ...prefs.value.custom.filter((f) => f !== base)].slice(0, CUSTOM_MAX)
  prefs.value = { current: base, custom }
}

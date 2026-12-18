import { reactive, ref, shallowRef, watch } from 'vue'
import { cleanSplit, type SplitLayout } from '@shared/appSplit'
import { readStored, writeStored } from './storedRef'

/**
 * The main window's split as it stands (shared/appSplit): the section in it, its side and share — remembered; which
 * area takes the keyboard (the one last pressed in); the split area's box, where its section is moved while shown
 * there. Where the window goes (the sections, the split's actions) — lib/views.
 */
const KEY = 'qa.appSplit'
export const split = reactive<SplitLayout>(cleanSplit(readStored<unknown>(KEY, null, (v): v is unknown => true)))
watch(split, () => writeStored(KEY, { ...split }), { deep: true })

/** The two areas of the window. */
export const AREAS = ['main', 'split'] as const
export type Area = (typeof AREAS)[number]
/** The area the person last pressed in (its section's keys work; the other's wait). */
export const focusedArea = ref<Area>('main')
export const focusArea = (a: Area): void => void (focusedArea.value = a)

/** The split area's box (mounted — its section moved into it; gone — back into the main area). */
export const splitHost = shallowRef<HTMLElement>()
/** The box mounted (`el`) or gone (only that box — a newer one stays). */
export function setSplitHost(el: HTMLElement | undefined, gone?: HTMLElement): void {
  if (el) splitHost.value = el
  else if (splitHost.value === gone) splitHost.value = undefined
}

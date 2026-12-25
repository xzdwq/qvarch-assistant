import { ref, shallowRef } from 'vue'
import type { SafeDoc } from '@shared/safe/safe'

/** The safe's documents as listed (names and dates only) — by themselves: a tab's title needs nothing more. */
export const safeList = shallowRef<SafeDoc[]>([])
/** The safe has its own PIN (documents may take it). */
export const safeHasPin = ref(false)
export const safeDocOf = (id: string): SafeDoc | undefined => safeList.value.find((d) => d.id === id)
export const safeTitleOf = (id: string): string => safeDocOf(id)?.title ?? 'Сейф'

import { ref } from 'vue'

/** «Проверка»'s note being written: its form's fields. */
export interface BugDraft {
  title: string
  steps: string
  expected: string
  actual: string
  folder: string
  shot: boolean
  openAfter: boolean
}

/**
 * The note being written and the findings picked for it — kept while the panel is hidden or another one is shown
 * (cancelled or made — gone); `bugBusy` — it is being made now.
 */
export const bugDraft = ref<BugDraft>()
export const bugPicked = ref(new Set<string>())
export const bugBusy = ref(false)

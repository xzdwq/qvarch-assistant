import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { textStats } from '@nb/domain/noteFacts'

const PAUSE_MS = 300

/** A text's words and characters for the status line: counted at once when it opens, then as typing pauses. */
export function useTextStats(text: () => string): Ref<string> {
  const stats = ref(textStats(text()))
  let timer: ReturnType<typeof setTimeout> | undefined
  const count = () => {
    timer = undefined
    stats.value = textStats(text())
  }
  watch(text, (now, was) => {
    // (the text only came in: nothing to wait for)
    if (!was) return count()
    // while one types on, counted once in the pause's time, not put off to the end
    timer ??= setTimeout(count, PAUSE_MS)
  })
  onScopeDispose(() => clearTimeout(timer))
  return stats
}

import { computed, ref, type Ref } from 'vue'
import { MENTION_KINDS, MENTION_KIND_RULES, mentionMatches, type MentionItem, type MentionKind } from '@shared/agent/mentionSources'

/** «@» and what is typed after it right before the cursor (a word's start). */
const AT = /(?:^|[\s(«"'])@([^\s@]{0,30})$/

/** Each kind's items, read when «@» is typed (a kind the input's owner has none of — left out). */
export type MentionSources = Partial<Record<MentionKind, () => readonly MentionItem[]>>

/**
 * «@» in a message's input: the room's members, notes, pinned folders matching what is typed (each kind as its rule
 * says); ↑ ↓ pick, Enter / Tab put the item's text in, Esc closes. The list is drawn by the input's owner.
 */
export function useMentionInput(text: Ref<string>, input: Ref<HTMLTextAreaElement | undefined>, sources: MentionSources) {
  const caret = ref(0)
  const pick = ref(0)
  const closedAt = ref(-1)
  const query = computed(() => {
    const m = AT.exec(text.value.slice(0, caret.value))
    return m && caret.value - m[1].length - 1 !== closedAt.value ? m[1] : undefined
  })
  const options = computed(() => {
    const q = query.value
    if (q === undefined) return []
    return MENTION_KINDS.flatMap((k) => {
      const read = sources[k]
      return read ? mentionMatches(k, read(), q) : []
    })
  })
  /** The cursor's place followed (typing, clicks, arrows). */
  function track(): void {
    caret.value = input.value?.selectionStart ?? text.value.length
    if (pick.value >= options.value.length) pick.value = 0
  }
  /** An item's text put in place of «@…». */
  function choose(i: MentionItem): void {
    const at = caret.value
    const start = at - (query.value?.length ?? 0) - 1
    const put = MENTION_KIND_RULES[i.kind].text(i)
    text.value = `${text.value.slice(0, start)}${put}${text.value.slice(at)}`
    const to = start + put.length
    requestAnimationFrame(() => {
      input.value?.setSelectionRange(to, to)
      input.value?.focus()
      track()
    })
  }
  /** The list closed where it is (Esc, a press outside): open again by a new «@». */
  const dismiss = () => void (closedAt.value = caret.value - (query.value?.length ?? 0) - 1)
  /** The list's keys (true — the key was the list's). */
  function onKey(e: KeyboardEvent): boolean {
    const n = options.value.length
    if (!n) return false
    const KEYS: Record<string, () => void> = {
      ArrowDown: () => (pick.value = (pick.value + 1) % n),
      ArrowUp: () => (pick.value = (pick.value - 1 + n) % n),
      Enter: () => choose(options.value[pick.value]),
      Tab: () => choose(options.value[pick.value]),
      Escape: dismiss,
    }
    const fn = KEYS[e.key]
    if (!fn) return false
    e.preventDefault()
    fn()
    return true
  }
  return { options, pick, track, choose, dismiss, onKey }
}

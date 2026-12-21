import { onMounted, watch } from 'vue'
import type { StateEffectType } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { sameData } from '../../shared/sameData'

/**
 * Reactive data kept in an editor's state: sent by its effect once the editor is mounted, then again whenever it
 * changes by value (a recount giving the same data sends nothing). Call in setup after the editor is made on mount.
 */
export function mirrorToEditor<T>(view: () => EditorView | undefined, source: () => T, effect: StateEffectType<T>): void {
  let sent: { value: T } | undefined
  const send = (value: T) => {
    const v = view()
    if (!v) return
    sent = { value }
    v.dispatch({ effects: effect.of(value) })
  }
  watch(source, (value) => {
    if (!sent || !sameData(value, sent.value)) send(value)
  })
  onMounted(() => send(source()))
}

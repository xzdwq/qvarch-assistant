import { EditorView } from '@codemirror/view'

/**
 * The editor's changes told to whoever draws from its heights (the minimap): the text, the heights, the viewport.
 * An extension of the editor plus a subscription per view.
 */
const listeners = new WeakMap<EditorView, Set<() => void>>()

export const minimapFeed = EditorView.updateListener.of((u) => {
  if (u.docChanged || u.geometryChanged || u.viewportChanged) listeners.get(u.view)?.forEach((f) => f())
})

/** Calls `f` on each such change of the view; returns the unsubscribe. */
export function onViewChange(view: EditorView, f: () => void): () => void {
  let set = listeners.get(view)
  if (!set) listeners.set(view, (set = new Set()))
  set.add(f)
  return () => void set.delete(f)
}

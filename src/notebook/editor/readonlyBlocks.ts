import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view'

/**
 * The components of a read-only note: they run, open and copy as ever, but nothing in them edits the note. One guard
 * over all of them (ui/blockReadonly names the marks): their fields — read-only the moment they take the focus, their
 * boxes and lists do not change, nothing is dropped or dragged; what is marked `nb-edit` / `nb-still` — editor.css.
 */

/** What draws itself in the note and has fields of its own. */
const PARTS = '.cm-comp, .cm-noteprops'
const LIVE = '.nb-live'
const STILL = '.nb-edit, .nb-still'
/** A field made read-only by the guard (given back when the note is edited again). */
const HELD = 'data-held'

/** The element of a component's part that must not edit (none — not one, or it writes elsewhere). */
function guarded(e: Event): Element | undefined {
  const t = e.target
  if (!(t instanceof Element) || !t.closest(PARTS)) return undefined
  return t.closest(LIVE) && !t.closest(STILL) ? undefined : t
}
const stop = (e: Event): void => {
  e.preventDefault()
  e.stopPropagation()
}
const stopOn = (which: string) => (e: Event, t: Element) => void (t.closest(which) && stop(e))

const GUARDS: Record<string, (e: Event, t: Element) => void> = {
  // (before the field's own handlers: a field with a list of suggestions does not open it)
  focus(_e, t) {
    if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) || t.readOnly) return
    t.readOnly = true
    t.setAttribute(HELD, '')
  },
  click: stopOn(`input[type="checkbox"], input[type="radio"], ${STILL}`),
  mousedown: stopOn('select'),
  keydown(e, t) {
    if (t instanceof HTMLSelectElement && (e as KeyboardEvent).key !== 'Tab') stop(e)
  },
  paste: stop,
  drop: stop,
  dragstart: stop,
}

export const readonlyBlocks = [
  EditorView.editorAttributes.of((v) => ({ class: v.state.readOnly ? 'cm-readonly' : '' })),
  ViewPlugin.define((view) => {
    const on = (e: Event) => {
      if (!view.state.readOnly) return
      const t = guarded(e)
      if (t) GUARDS[e.type]?.(e, t)
    }
    const types = Object.keys(GUARDS)
    for (const type of types) view.dom.addEventListener(type, on, true)
    return {
      update(u: ViewUpdate): void {
        if (!u.startState.readOnly || u.state.readOnly) return
        for (const f of view.dom.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`[${HELD}]`)) {
          f.readOnly = false
          f.removeAttribute(HELD)
        }
      },
      destroy(): void {
        for (const type of types) view.dom.removeEventListener(type, on, true)
      },
    }
  }),
]

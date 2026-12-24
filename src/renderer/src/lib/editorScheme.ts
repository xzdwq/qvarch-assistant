import { watch } from 'vue'
import { Compartment } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { darkScheme } from './themeSignal'

/**
 * Which of CodeMirror's own defaults (what an editor's look leaves out) are taken: the dark ones or the light — by the
 * app's scheme. Another scheme sets only this part anew: the text, the cursor, the undo and the blocks stay.
 */
const scheme = new Compartment()
const now = () => EditorView.darkTheme.of(darkScheme())

/** The editor's part (among its extensions). */
export const editorScheme = () => scheme.of(now())
/** Keeps the editor's part in step with the app's scheme (called in the setup of the component it stands in). */
export const followScheme = (view: () => EditorView | undefined): void => void watch(darkScheme, () => view()?.dispatch({ effects: scheme.reconfigure(now()) }))

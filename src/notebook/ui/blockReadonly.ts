import { inject, provide, ref, watch, type InjectionKey, type Ref } from 'vue'

/**
 * Whether the note a component stands in may only be read (the reading mode, a shared note of a reader's): given by
 * the editor to every component of the note, one flag for all. What edits the note's text is marked in the markup by
 * a class and handled in one place (editor/readonlyBlocks):
 * - `nb-edit` — a control that changes the text: not shown;
 * - `nb-still` — one that also says what is set (a language, a server): shown, takes no clicks;
 * - `nb-live` — fields that do not write into the note (a chat's message, a filter): typed into as ever. Every other
 *   field of a component is read-only by itself.
 */
export const BLOCK_READONLY: InjectionKey<Readonly<Ref<boolean>>> = Symbol('block-readonly')
const EDITABLE: Readonly<Ref<boolean>> = ref(false)

/** The flag of the note this component is in (outside a note — false). */
export const useBlockReadonly = (): Readonly<Ref<boolean>> => inject(BLOCK_READONLY, EDITABLE)
/** What is inside is not the note's text (a chat): its own fields and editors stay as they are. */
export const provideNotNoteText = (): void => provide(BLOCK_READONLY, EDITABLE)
/** The note becomes read-only: what was typed and waits to be written is written now (the text still takes it). */
export function onReadonlyStart(flush: () => void): void {
  watch(useBlockReadonly(), (on) => on && flush(), { flush: 'sync' })
}

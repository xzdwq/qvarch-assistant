import { Annotation, EditorState, Transaction } from '@codemirror/state'

/**
 * A read-only text (the reading mode, a shared note of a reader's) is changed by no one's hands here, whatever asks
 * for it: only by what comes from outside (marked remote) and by what was asked for before (`askedBefore`: a
 * recording that ends).
 */

/** A change asked for before the text became read-only: let through. */
export const askedBefore = Annotation.define<boolean>()
export const readOnlyGuard = EditorState.transactionFilter.of((tr) => (tr.docChanged && tr.startState.readOnly && !tr.annotation(Transaction.remote) && !tr.annotation(askedBefore) ? [] : tr))

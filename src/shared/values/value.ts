/** A value an action takes or gives: plain data (a note — its path, a tab — its id). */
export type ActionValue = string | number | boolean

/**
 * A type of values: a folder `shared/values/<type>/` (its id — the folder's name), its `value.ts` — how a text is read
 * as one and how one is shown. Actions name the types they take and give (`takes`, `gives`): chains are made by them.
 */
export interface ValueType {
  title: string
  example: string
  /** The value a whole text is; none — it is not one. */
  read: (text: string) => ActionValue | undefined
  /** How it is shown (none — as it is). */
  show?: (value: ActionValue) => string
  /** It stands out among the words of a query by itself (an address, a task's key). */
  spotted?: true
  /** A whole query may be one (an example to count): done with it before anything is looked for. */
  whole?: (text: string) => boolean
  /** What it comes to, as words to go on typing from (an example's answer); none — nothing. */
  goesOn?: (value: ActionValue) => string | undefined
  /** Nobody types it (an id): only picked, or given by a step before. */
  picked?: true
  /** Such a value is a thing of this kind (its key): picked among them. */
  thing?: string
}

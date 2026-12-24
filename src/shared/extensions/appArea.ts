/**
 * A part of the app an extension's background may use (`ext.app.<id>`): a module — `app/<id>.ts` says what it is and
 * its methods (read by the person in the editor and by the AI), `main/extensions/app/<id>.ts` does them.
 */
export interface AppArea {
  order: number
  title: string
  icon: string
  /** What an extension given this area may do, in a sentence. */
  about: string
  /** Each method and how it is called (the help's lines). */
  methods: Readonly<Record<string, string>>
}

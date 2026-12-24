import type { FormSpec, FormValues } from './extForm'

/** A form waiting for the person. */
export interface WaitingForm {
  /** Its number (a new form — a new one, even with the same id). */
  n: number
  extId: string
  /** The extension's name (said in the window). */
  name: string
  spec: FormSpec
  /** Who asked (one form of an extension's taken away by it). */
  ask?: string
}

/** The extensions' forms: one shown at a time, the rest wait; one event told twice (the same id; none — every call is a new one) gives one form. */
export class FormQueue {
  private list: Array<WaitingForm & { done: (v: FormValues | null) => void }> = []
  private last = 0

  /** `changed` — which form is shown (or how many wait) changed. */
  constructor(private readonly changed: () => void = () => undefined) {}

  get size(): number {
    return this.list.length
  }
  current(): WaitingForm | undefined {
    return this.list[0]
  }
  /** A form shown in its turn: the values accepted; null — cancelled, or it is there already. */
  add(extId: string, name: string, spec: FormSpec, ask?: string): Promise<FormValues | null> {
    if (spec.id && this.list.some((f) => f.extId === extId && f.spec.id === spec.id)) return Promise.resolve(null)
    return new Promise((done) => {
      this.list = [...this.list, { n: ++this.last, extId, name, spec, ask, done }]
      this.changed()
    })
  }
  /** The person's answer to the form shown. */
  answer(v: FormValues | null): void {
    const [f, ...rest] = this.list
    if (!f) return
    this.list = rest
    f.done(v)
    this.changed()
  }
  /** An extension's forms taken away (it is off, changed, or its background fell); `ask` — that one only. */
  drop(extId: string, ask?: string): void {
    const gone = this.list.filter((f) => f.extId === extId && (ask === undefined || f.ask === ask))
    if (!gone.length) return
    this.list = this.list.filter((f) => !gone.includes(f))
    for (const f of gone) f.done(null)
    this.changed()
  }
}

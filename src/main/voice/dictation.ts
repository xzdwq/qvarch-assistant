import { DICTATION_IDLE, DICTATION_MAX_SEC, joinPhrase, type DictationState } from '../../shared/voice/dictation'
import { DictatedText } from '../../shared/voice/dictatedText'
import type { DictationArea } from '../../shared/voice/dictationRules'
import type { SpeechLanguage } from '../../shared/voice/speechModels'
import type { DictationField } from './dictationField'
import type { ListenEvents, Listening } from './speechEngine'

/** The window did not answer that its microphone is off: the dictation ends without it. */
const SOUND_END_MS = 5_000

export interface DictationDeps {
  /** why speech cannot be made words now */
  problem(): string | undefined
  /** the language spoken in a place (undefined — there is no field) */
  language(area: DictationArea | undefined): SpeechLanguage
  listen(language: SpeechLanguage, events: ListenEvents): Listening
  /** a text as the rules of its place make it */
  format(text: string, area: DictationArea): string
  /** the window is told each change (it turns the microphone on and off by the phase) */
  changed(s: DictationState): void
}
/** One dictation, from its start to its text put in. */
interface Session {
  /** from when the field is found: the language is its place's */
  listening?: Listening
  /** the sound before that */
  early: Float32Array[]
  /** the field it started in (found a moment after the start) */
  field: Promise<DictationField | undefined>
  /** what went into it */
  text?: DictatedText
  /** the phrases go in one after another */
  typing: Promise<void>
  limit: ReturnType<typeof setTimeout>
  soundEnd?: ReturnType<typeof setTimeout>
}

/**
 * Dictation into the field the caret is in: one press starts it, the next one ends it. The field is the one of the
 * start: while the focus is elsewhere its text waits (never typed into another field), and goes in when the focus is
 * back or at the end. No field to go to — the text stays shown, to be copied.
 */
export class Dictation {
  private now: DictationState = DICTATION_IDLE
  private session?: Session

  constructor(private readonly deps: DictationDeps) {}

  get state(): DictationState {
    return this.now
  }
  /** The microphone is on, or the last words are being read. */
  get active(): boolean {
    return !!this.session
  }

  /** The key pressed: starts (`field` — finds the one with the caret) or ends. */
  toggle(field: () => Promise<DictationField | undefined>): void {
    if (this.session) return this.stop()
    this.start(field)
  }

  private start(find: () => Promise<DictationField | undefined>): void {
    const problem = this.deps.problem()
    if (problem) return this.set({ ...DICTATION_IDLE, phase: 'error', error: problem })
    const session: Session = {
      early: [],
      field: find().catch(() => undefined),
      typing: Promise.resolve(),
      limit: setTimeout(() => this.stop(), DICTATION_MAX_SEC * 1000),
    }
    this.session = session
    this.set({ ...DICTATION_IDLE, phase: 'listening' })
    void session.field.then((f) => this.session === session && this.hear(session, f))
  }
  /** The field is known (or that there is none): the speech is read in its language, from the first sound. */
  private hear(session: Session, field: DictationField | undefined): void {
    const language = this.deps.language(field?.area)
    session.listening = this.deps.listen(language, {
      phrase: (text) => void (session.typing = session.typing.then(() => this.type(session, text, false))),
      failed: (message) => this.fail(message, session),
    })
    for (const pcm of session.early.splice(0)) session.listening.push(pcm)
    this.set({ ...this.now, field: !!field, language })
  }
  /** A piece of the microphone's sound (16 kHz mono). */
  sound(pcm: Float32Array): void {
    const session = this.session
    if (session?.listening) session.listening.push(pcm)
    else session?.early.push(pcm)
  }
  /** No more speaking: the window turns the microphone off and says so (soundEnd). */
  stop(): void {
    const session = this.session
    if (!session || this.now.phase !== 'listening') return
    this.set({ ...this.now, phase: 'finishing' })
    session.soundEnd = setTimeout(() => void this.soundEnd(), SOUND_END_MS)
  }
  /** The last piece has come: the rest is read and put in. */
  async soundEnd(): Promise<void> {
    const session = this.session
    if (!session || this.now.phase !== 'finishing' || !session.soundEnd) return
    clearTimeout(session.soundEnd)
    session.soundEnd = undefined
    // (ended at once: the field may be still looked for)
    await session.field
    await session.listening?.finish()
    await session.typing
    await this.type(session, '', true)
    if (this.session !== session) return
    this.close()
    this.set(this.now.held ? { ...this.now, phase: 'held' } : DICTATION_IDLE)
  }
  /** Not wanted: what is in the field stays, the rest is dropped; a shown text or error is closed. */
  cancel(): void {
    const session = this.session
    this.close()
    session?.listening?.cancel()
    if (this.now.phase !== 'idle') this.set(DICTATION_IDLE)
  }
  /** It broke off (the microphone, the recognizer): said, with the text that had no place. */
  fail(message: string, of = this.session): void {
    if (!of || this.session !== of) return
    this.close()
    of.listening?.cancel()
    this.set({ ...this.now, phase: 'error', error: message })
  }

  /** The waiting text and a new phrase put into the field; `last` — the focus is brought back to it. */
  private async type(session: Session, phrase: string, last: boolean): Promise<void> {
    if (this.session !== session) return
    const text = this.now.held + joinPhrase(this.now.held.slice(-1), phrase)
    if (!text) return
    const field = await session.field
    let seen = await field?.look()
    if (last && seen?.place === 'away') {
      await field?.focus()
      seen = await field?.look()
    }
    // (cancelled meanwhile)
    if (this.session !== session) return
    const put = seen?.place === 'here' && (await this.insert(session, field!, seen.before, text))
    if (this.session !== session) return
    this.set({ ...this.now, held: put ? '' : text, field: !!seen && seen.place !== 'gone' })
  }
  /** Made by the rules of the field's place and put in (they may leave nothing of it); false — it was not taken. */
  private async insert(session: Session, field: DictationField, before: string, phrase: string): Promise<boolean> {
    const text = (session.text ??= new DictatedText((t) => this.deps.format(t, field.area)))
    const made = text.add(before, phrase)
    const put = !made || (await field.insert(made).then(() => true, () => false))
    if (put) text.taken()
    return put
  }
  private close(): void {
    clearTimeout(this.session?.limit)
    clearTimeout(this.session?.soundEnd)
    this.session = undefined
  }
  private set(s: DictationState): void {
    this.now = s
    this.deps.changed(s)
  }
}

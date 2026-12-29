import { describe, expect, it } from 'vitest'
import { Dictation } from '../../src/main/voice/dictation'
import type { DictationField, FieldPlace } from '../../src/main/voice/dictationField'
import type { ListenEvents } from '../../src/main/voice/speechEngine'

/** A text field on a page: typed at its end. */
class FakeField implements DictationField {
  text = ''
  area = 'other' as const
  place: FieldPlace = 'here'
  look = async () => ({ place: this.place, before: this.place === 'here' ? this.text.slice(-1) : '' })
  focus = async () => void (this.place === 'away' && (this.place = 'here'))
  insert = async (t: string) => void (this.text += t)
}
/** A dictation with a recognizer driven by hand; `last` — the phrase it tells only when the sound ends. */
function dictate(o: { problem?: string; last?: string; format?: (t: string) => string } = {}) {
  let events!: ListenEvents
  const seen = { phases: [] as string[], cancelled: 0, languages: [] as string[], sound: [] as number[] }
  const d = new Dictation({
    problem: () => o.problem,
    language: (area) => (area ? 'en' : 'auto'),
    listen: (language, e) => {
      events = e
      seen.languages.push(language)
      return { push: (pcm) => void seen.sound.push(pcm[0]), finish: async () => void (o.last && e.phrase(o.last)), cancel: () => void seen.cancelled++ }
    },
    format: (t) => o.format?.(t) ?? t,
    changed: (s) => seen.phases.at(-1) !== s.phase && seen.phases.push(s.phase),
  })
  return { d, seen, say: (t: string) => events.phrase(t), fail: (m: string) => events.failed(m) }
}
const settled = () => new Promise((r) => setTimeout(r, 5))

describe('dictation', () => {
  it('types phrases as they come, the last one at the end', async () => {
    const field = new FakeField()
    const { d, seen, say } = dictate({ last: 'Три.' })
    d.toggle(async () => field)
    await settled()
    say('Раз.')
    say('Два.')
    await settled()
    expect(field.text).toBe('Раз. Два.')
    d.toggle(async () => field)
    await settled()
    await d.soundEnd()
    expect(field.text).toBe('Раз. Два. Три.')
    expect(seen.phases).toEqual(['listening', 'finishing', 'idle'])
  })
  it('the focus elsewhere: the text waits, never typed into another field, and goes in at the end', async () => {
    const field = new FakeField()
    const { d, say } = dictate()
    d.toggle(async () => field)
    await settled()
    field.place = 'away'
    say('Раз.')
    await settled()
    expect(field.text).toBe('')
    expect(d.state).toMatchObject({ phase: 'listening', held: 'Раз.', field: true })
    say('Два.')
    d.stop()
    await d.soundEnd()
    expect(field.text).toBe('Раз. Два.')
    expect(d.state.phase).toBe('idle')
  })
  it('no field, or it is gone: the text stays shown', async () => {
    for (const field of [undefined, Object.assign(new FakeField(), { place: 'gone' as const })]) {
      const { d } = dictate({ last: 'Раз.' })
      d.toggle(async () => field)
      await settled()
      d.stop()
      await d.soundEnd()
      expect(d.state).toMatchObject({ phase: 'held', held: 'Раз.', field: false })
      d.cancel()
      expect(d.state.phase).toBe('idle')
    }
  })
  it('cancelled: what is typed stays, nothing more comes', async () => {
    const field = new FakeField()
    const { d, seen, say } = dictate()
    d.toggle(async () => field)
    await settled()
    say('Раз.')
    await settled()
    d.cancel()
    say('Два.')
    await settled()
    expect(field.text).toBe('Раз.')
    expect(seen.cancelled).toBe(1)
    expect(d.state.phase).toBe('idle')
  })
  it('the rules are about the whole text: the full stop between phrases comes back', async () => {
    const field = new FakeField()
    const { d, say } = dictate({ last: 'Три.', format: (t) => t.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase()) })
    d.toggle(async () => field)
    await settled()
    say('Раз.')
    await settled()
    expect(field.text).toBe('раз')
    say('Два.')
    d.stop()
    await d.soundEnd()
    expect(field.text).toBe('раз. Два. Три')
  })
  it('the rules leave nothing of a phrase: nothing is put, nothing waits', async () => {
    const field = new FakeField()
    const { d, say } = dictate({ format: () => '' })
    d.toggle(async () => field)
    await settled()
    say('Раз.')
    await settled()
    expect(field.text).toBe('')
    expect(d.state.held).toBe('')
    d.cancel()
  })
  it('heard in the language of its place; the sound before the field is found is not lost', async () => {
    let found!: (f: DictationField | undefined) => void
    const { d, seen } = dictate()
    d.toggle(() => new Promise((ok) => (found = ok)))
    d.sound(new Float32Array([1]))
    d.sound(new Float32Array([2]))
    expect(seen.languages).toEqual([])
    found(new FakeField())
    await settled()
    d.sound(new Float32Array([3]))
    expect(seen).toMatchObject({ languages: ['en'], sound: [1, 2, 3] })
    expect(d.state.language).toBe('en')
    d.cancel()
    d.toggle(async () => undefined)
    await settled()
    expect(seen.languages).toEqual(['en', 'auto'])
    d.cancel()
  })
  it('ended before the field is found: the words are still put in', async () => {
    let found!: (f: DictationField) => void
    const field = new FakeField()
    const { d } = dictate({ last: 'Раз.' })
    d.toggle(() => new Promise((ok) => (found = ok)))
    d.stop()
    const over = d.soundEnd()
    found(field)
    await over
    expect(field.text).toBe('Раз.')
    expect(d.state.phase).toBe('idle')
  })
  it('no model: said, the microphone is not turned on', async () => {
    const { d, seen } = dictate({ problem: 'Модель не скачана' })
    d.toggle(async () => undefined)
    await settled()
    expect(d.state).toMatchObject({ phase: 'error', error: 'Модель не скачана' })
    expect(seen.phases).toEqual(['error'])
  })
  it('broken off: the waiting text is kept with the reason, a new one may be started', async () => {
    const { d, say, fail } = dictate()
    d.toggle(async () => undefined)
    await settled()
    say('Раз.')
    await settled()
    fail('Процесс завершился')
    expect(d.state).toMatchObject({ phase: 'error', held: 'Раз.', error: 'Процесс завершился' })
    d.toggle(async () => undefined)
    await settled()
    expect(d.state.phase).toBe('listening')
    d.cancel()
  })
})

import { createContext, runInContext } from 'node:vm'
import type { WebContents } from 'electron'
import { describe, expect, it } from 'vitest'
import { fieldOf } from '../../src/main/voice/dictationField'
import { releaseScript } from '../../src/main/voice/heldKeys'
import { DICTATION_TAKER, type DictationTaker } from '../../src/shared/voice/dictation'

/** A page whose text area has the focus: its scripts really run, what is typed into it is kept. */
function pageWith(field: Record<string | symbol, unknown>) {
  const element = { tagName: 'TEXTAREA', type: 'textarea', value: '', selectionStart: 0, isConnected: true, closest: () => ({ getAttribute: () => 'terminal' }), ...field }
  const page = createContext({ document: { activeElement: element as unknown } })
  runInContext('window = globalThis', page)
  const typed: string[] = []
  const state = { broken: false }
  const mainFrame = {
    isDestroyed: () => false,
    executeJavaScript: async (s: string) => {
      if (state.broken) throw new Error('gone')
      return runInContext(s, page) as unknown
    },
  }
  const wc = { mainFrame, focusedFrame: null, isDestroyed: () => false, insertText: async (t: string) => void typed.push(t) }
  return { wc: wc as unknown as WebContents, typed, state }
}
/** A terminal's side: the text goes to its shell. */
function shell() {
  const s = { alive: true, got: [] as string[] }
  const taker: DictationTaker = { takes: () => s.alive, before: () => '>', insert: (t) => void s.got.push(t) }
  return { s, field: { [Symbol.for(DICTATION_TAKER)]: taker } }
}

describe('the field dictated into', () => {
  it('an ordinary one is typed into', async () => {
    const { wc, typed } = pageWith({ value: 'раз', selectionStart: 3 })
    const field = await fieldOf(wc, true)
    expect(await field?.look()).toEqual({ place: 'here', before: 'з' })
    await field?.insert(' два')
    expect(typed).toEqual([' два'])
  })
  it('its area is named by the app itself, a site has no say in it', async () => {
    expect((await fieldOf(pageWith({}).wc, true))?.area).toBe('terminal')
    expect((await fieldOf(pageWith({}).wc, false))?.area).toBe('page')
    expect((await fieldOf(pageWith({ closest: () => null, getRootNode: () => ({}) }).wc, true))?.area).toBe('other')
  })
  it('one that takes the text itself gets it as it is, nothing is typed', async () => {
    const { s, field: own } = shell()
    const { wc, typed } = pageWith(own)
    const field = await fieldOf(wc, true)
    expect(await field?.look()).toEqual({ place: 'here', before: '>' })
    await field?.insert(`it's "так" \\ \${x}`)
    expect(s.got).toEqual([`it's "так" \\ \${x}`])
    expect(typed).toEqual([])
  })
  it('its shell ended: no field at the start, gone later', async () => {
    const { s, field: own } = shell()
    const { wc } = pageWith(own)
    const field = await fieldOf(wc, true)
    s.alive = false
    expect((await field?.look())?.place).toBe('gone')
    expect(await fieldOf(wc, true)).toBeUndefined()
  })
  it('the page left meanwhile: the insert fails (the text is kept by the dictation)', async () => {
    const { wc, state, typed } = pageWith({})
    const field = await fieldOf(wc, true)
    state.broken = true
    await expect(field?.insert('раз')).rejects.toThrow()
    expect(typed).toEqual([])
  })
})

describe('the keys of a taken combination', () => {
  it('the element with the focus hears each modifier released, no other key', () => {
    const heard: string[] = []
    const activeElement = { dispatchEvent: (e: { type: string; key: string }) => heard.push(`${e.type} ${e.key}`) }
    class KeyboardEvent {
      key: string
      constructor(
        readonly type: string,
        o: { key: string },
      ) {
        this.key = o.key
      }
    }
    runInContext(releaseScript({ control: true, alt: false, shift: true, meta: false }), createContext({ document: { activeElement }, KeyboardEvent }))
    expect(heard).toEqual(['keyup Control', 'keyup Shift'])
    expect(releaseScript({ control: false, alt: false, shift: false, meta: false })).toBe('')
  })
})

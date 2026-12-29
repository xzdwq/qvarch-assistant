import { describe, expect, it } from 'vitest'
import { joinPhrase } from '../../src/shared/voice/dictation'
import { DEFAULT_DICTATION_HOTKEY, dictationHotkeyOr, hotkeyLabel, hotkeyOf, hotkeyProblem, matchesHotkey, type KeyPress } from '../../src/shared/voice/hotkey'
import { DEFAULT_SPEECH_MODEL, SPEECH_MODELS, speechLanguageOr, speechModel, speechModelOr } from '../../src/shared/voice/speechModels'

const press = (code: string, o: Partial<KeyPress> = {}): KeyPress => ({ code, ctrl: false, alt: false, shift: false, meta: false, ...o })

describe('the speech models', () => {
  it('each id and file once, every file pinned by its size and SHA-256', () => {
    expect(new Set(SPEECH_MODELS.map((m) => m.id)).size).toBe(SPEECH_MODELS.length)
    const files = SPEECH_MODELS.flatMap((m) => m.files)
    expect(new Set(files.map((f) => f.name)).size).toBe(files.length)
    for (const f of files) {
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(f.bytes).toBeGreaterThan(0)
    }
  })
  it('whisper models stay where they were downloaded before', () => {
    expect(speechModel('small')?.files.map((f) => f.name)).toEqual(['ggml-small.bin'])
  })
  it('an unknown model or language in the settings — the default', () => {
    expect(speechModelOr('gone').id).toBe(DEFAULT_SPEECH_MODEL)
    expect(speechLanguageOr(undefined)).toBe('auto')
    expect(speechLanguageOr('en')).toBe('en')
  })
})

describe('the dictation key', () => {
  it('is told by the place of the key, exactly with its modifiers', () => {
    expect(matchesHotkey(DEFAULT_DICTATION_HOTKEY, press('KeyM', { ctrl: true }))).toBe(true)
    expect(matchesHotkey(DEFAULT_DICTATION_HOTKEY, press('KeyM', { ctrl: true, shift: true }))).toBe(false)
    expect(matchesHotkey(DEFAULT_DICTATION_HOTKEY, press('KeyM'))).toBe(false)
    expect(matchesHotkey('', press('KeyM', { ctrl: true }))).toBe(false)
  })
  it('modifiers alone are no combination yet', () => {
    expect(hotkeyOf(press('ControlLeft', { ctrl: true }))).toBeUndefined()
    expect(hotkeyOf(press('Space', { ctrl: true, shift: true }))).toBe('Ctrl+Shift+Space')
  })
  it('is shown as on the keys', () => {
    expect(hotkeyLabel(DEFAULT_DICTATION_HOTKEY)).toBe('Ctrl + M')
    expect(hotkeyLabel('Alt+Shift+Space')).toBe('Alt + Shift + Пробел')
    expect(hotkeyLabel('')).toBe('не задано')
  })
  it('keys of typing and editing are refused', () => {
    for (const k of ['KeyM', 'Shift+KeyM', 'Ctrl+KeyC', 'Ctrl+Enter', 'Escape']) expect(hotkeyProblem(k), k).toBeTruthy()
    for (const k of ['Ctrl+KeyM', 'F9', 'Alt+Digit1', 'Ctrl+Shift+KeyC']) expect(hotkeyProblem(k), k).toBeUndefined()
  })
  it('a broken setting — the default; switched off stays off', () => {
    expect(dictationHotkeyOr(undefined)).toBe(DEFAULT_DICTATION_HOTKEY)
    expect(dictationHotkeyOr('KeyM')).toBe(DEFAULT_DICTATION_HOTKEY)
    expect(dictationHotkeyOr('')).toBe('')
  })
})

describe('a phrase joined to the text before the caret', () => {
  it('a space only where one is needed', () => {
    expect(joinPhrase('', 'Привет.')).toBe('Привет.')
    expect(joinPhrase('.', 'Привет.')).toBe(' Привет.')
    expect(joinPhrase(' ', 'Привет.')).toBe('Привет.')
    expect(joinPhrase('(', 'Привет.')).toBe('Привет.')
  })
  it('one line whatever was said; nothing said — nothing put', () => {
    expect(joinPhrase('а', ' раз\n\nдва ')).toBe(' раз два')
    expect(joinPhrase('а', '  ')).toBe('')
  })
})

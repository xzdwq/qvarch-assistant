import { describe, expect, it } from 'vitest'
import { parseKeyPress } from '../../src/shared/browser/inputKeys'

describe('parseKeyPress: keys as the protocol sends a person’s', () => {
  it('named keys: their code, key code and the text they type', () => {
    expect(parseKeyPress('Enter')).toEqual({ key: 'Enter', code: 'Enter', keyCode: 13, modifiers: 0, text: '\r' })
    expect(parseKeyPress('escape')).toEqual({ key: 'Escape', code: 'Escape', keyCode: 27, modifiers: 0 })
    expect(parseKeyPress('Space')).toMatchObject({ key: ' ', text: ' ', keyCode: 32 })
    expect(parseKeyPress('F5')).toMatchObject({ key: 'F5', keyCode: 116 })
  })
  it('combinations: modifiers as bits; with Control nothing is typed, with Shift — the capital', () => {
    expect(parseKeyPress('Control+A')).toEqual({ key: 'A', code: 'KeyA', keyCode: 65, modifiers: 2 })
    expect(parseKeyPress('Ctrl+Shift+Tab')).toEqual({ key: 'Tab', code: 'Tab', keyCode: 9, modifiers: 10 })
    expect(parseKeyPress('Shift+a')).toMatchObject({ key: 'A', text: 'A', modifiers: 8 })
    expect(parseKeyPress('Control++')).toMatchObject({ key: '+', modifiers: 2 })
  })
  it('single characters: letters and digits by their place, others by themselves', () => {
    expect(parseKeyPress('7')).toEqual({ key: '7', code: 'Digit7', keyCode: 55, modifiers: 0, text: '7' })
    expect(parseKeyPress('ж')).toEqual({ key: 'ж', code: '', keyCode: 0, modifiers: 0, text: 'ж' })
  })
  it('mistakes said plainly', () => {
    expect(parseKeyPress('Hyper+A')).toEqual({ error: expect.stringContaining('Не модификатор') })
    expect(parseKeyPress('Ententer')).toEqual({ error: expect.stringContaining('Неизвестная клавиша') })
  })
})

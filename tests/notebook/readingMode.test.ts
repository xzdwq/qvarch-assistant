import { describe, expect, it } from 'vitest'
import { EditorState, Transaction } from '@codemirror/state'
import { askedBefore, readOnlyGuard } from '../../src/notebook/editor/readOnlyGuard'
import { shownPiece } from '../../src/shared/shownText'
import { isNotchWheel, WheelGlide } from '../../src/shared/wheelGlide'

describe('a note only read', () => {
  const state = (readOnly: boolean) => EditorState.create({ doc: 'text', extensions: [readOnlyGuard, EditorState.readOnly.of(readOnly)] })
  const insert = { changes: { from: 0, insert: 'x' } }
  it('nothing here changes it, whatever asks; editing — as ever', () => {
    expect(state(true).update(insert).state.doc.toString()).toBe('text')
    expect(state(false).update(insert).state.doc.toString()).toBe('xtext')
  })
  it('what comes from outside and what was asked for before still comes', () => {
    expect(state(true).update({ ...insert, annotations: Transaction.remote.of(true) }).state.doc.toString()).toBe('xtext')
    expect(state(true).update({ ...insert, annotations: askedBefore.of(true) }).state.doc.toString()).toBe('xtext')
  })
  it('a selection still moves', () => {
    expect(state(true).update({ selection: { anchor: 2 } }).state.selection.main.head).toBe(2)
  })
})

describe('a text copied as it is seen', () => {
  const text = 'a **b** [[N|c]] d'
  const places = [
    { from: 2, to: 4, shown: '' },
    { from: 5, to: 7, shown: '' },
    { from: 8, to: 15, shown: 'c' },
  ]
  it('signs hidden, a link as its words', () => {
    expect(shownPiece(text, places, 0, text.length)).toBe('a b c d')
  })
  it('a part of it; one place inside another — the outer one', () => {
    expect(shownPiece(text, places, 4, 7)).toBe('b')
    expect(shownPiece(text, [...places, { from: 10, to: 11, shown: 'z' }], 0, text.length)).toBe('a b c d')
  })
})

describe('a mouse wheel made smooth', () => {
  it('a wheel’s notch, not a touchpad’s small steps nor a sideways turn', () => {
    expect(isNotchWheel({ deltaMode: 0, deltaX: 0, deltaY: 100, wheelDeltaY: -120 })).toBe(true)
    expect(isNotchWheel({ deltaMode: 0, deltaX: 0, deltaY: 7, wheelDeltaY: -21 })).toBe(false)
    expect(isNotchWheel({ deltaMode: 0, deltaX: 30, deltaY: 100, wheelDeltaY: -120 })).toBe(false)
  })
  it('goes the whole way, slowing down, and stops', () => {
    const g = new WheelGlide()
    g.add(100)
    const steps: number[] = []
    while (g.left && steps.length < 500) steps.push(g.step(16))
    expect(steps.reduce((a, b) => a + b, 0)).toBeCloseTo(100)
    expect(steps[0]).toBeGreaterThan(steps[5])
    expect(steps.length).toBeLessThan(40)
  })
  it('turned the other way — the way left is dropped', () => {
    const g = new WheelGlide()
    g.add(100)
    g.add(-50)
    expect(g.left).toBe(-50)
  })
})

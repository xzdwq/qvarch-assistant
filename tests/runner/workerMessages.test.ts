import { describe, expect, it } from 'vitest'
import { handleMessage, type ShellWorkerMessage } from '../../src/shared/runner/workerMessages'

describe('worker messages', () => {
  const seen: string[] = []
  const handlers = {
    pid: (m: { pid: number }) => void seen.push(`pid ${m.pid}`),
    out: (m: { stream: string; chunk: string }) => void seen.push(`${m.stream} ${m.chunk}`),
    end: (m: { exitCode: number }) => void seen.push(`end ${m.exitCode}`),
    error: (m: { message: string }) => void seen.push(`error ${m.message}`),
  }
  it('gives each message to its type’s handler', () => {
    seen.length = 0
    handleMessage<ShellWorkerMessage>({ type: 'pid', pid: 7 }, handlers)
    handleMessage<ShellWorkerMessage>({ type: 'out', stream: 'err', chunk: 'x' }, handlers)
    handleMessage<ShellWorkerMessage>({ type: 'end', exitCode: 0 }, handlers)
    expect(seen).toEqual(['pid 7', 'err x', 'end 0'])
  })
  it('ignores what is no message of the worker', () => {
    seen.length = 0
    for (const raw of [null, undefined, 5, 'end', { type: 'toString' }, { type: 'other' }, {}]) handleMessage<ShellWorkerMessage>(raw, handlers)
    expect(seen).toEqual([])
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import { cancelShellApproval, connectSsh, setSshConnector, type SshPassword } from '../../src/notebook/engine/shellApproval'
import { askPasswordInBlock, blockPasswordAskOf } from '../../src/notebook/engine/sshPasswordAsks'
import { runWaitOf } from '../../src/notebook/engine/runWaits'

/** A connector as the window's: asks as long as the password is not `right` (a wrong one — asked again). */
function connectorWanting(right: string) {
  return async (_id: string, ask: (reason: string) => Promise<SshPassword | undefined>) => {
    let reason = 'Нужен пароль: для u@h пароль не сохранён'
    for (;;) {
      const a = await ask(reason)
      if (!a) return false
      if (a.password === right) return true
      reason = 'Пароль для u@h не подошёл'
    }
  }
}
const inBlock = (key: string) => (reason: string, signal: AbortSignal) => askPasswordInBlock('n.md', key, reason, signal)
const tick = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => setSshConnector(undefined))

describe('an SSH password asked in the block of the run', () => {
  it('the field in its block, the run waiting; answered right — connected, the field and the wait gone', async () => {
    setSshConnector(connectorWanting('pw'))
    const r = connectSsh('s', 'slot-a', inBlock('a'))
    await tick()
    expect(blockPasswordAskOf('n.md', 'a')?.reason).toContain('не сохранён')
    expect(runWaitOf('n.md', 'a')?.prompt).toContain('пароль SSH')
    blockPasswordAskOf('n.md', 'a')!.answer({ password: 'pw', save: false })
    expect(await r).toBe('connected')
    expect(blockPasswordAskOf('n.md', 'a')).toBeUndefined()
    expect(runWaitOf('n.md', 'a')).toBeUndefined()
  })
  it('a wrong password: asked again in the same block, saying it did not fit', async () => {
    setSshConnector(connectorWanting('pw'))
    const r = connectSsh('s', 'slot-b', inBlock('b'))
    await tick()
    blockPasswordAskOf('n.md', 'b')!.answer({ password: 'bad', save: false })
    await tick()
    expect(blockPasswordAskOf('n.md', 'b')?.reason).toContain('не подошёл')
    blockPasswordAskOf('n.md', 'b')!.answer({ password: 'pw', save: true })
    expect(await r).toBe('connected')
  })
  it('«Отмена» in the block: cancelled', async () => {
    setSshConnector(connectorWanting('pw'))
    const r = connectSsh('s', 'slot-c', inBlock('c'))
    await tick()
    blockPasswordAskOf('n.md', 'c')!.answer()
    expect(await r).toBe('cancelled')
  })
  it('the run stopped while the password is asked: cancelled, the field and the wait gone', async () => {
    setSshConnector(connectorWanting('pw'))
    const r = connectSsh('s', 'slot-d', inBlock('d'))
    await tick()
    cancelShellApproval('slot-d')
    expect(await r).toBe('cancelled')
    expect(blockPasswordAskOf('n.md', 'd')).toBeUndefined()
    expect(runWaitOf('n.md', 'd')).toBeUndefined()
  })
  it('no password in time: timeout, the field gone', async () => {
    setSshConnector(connectorWanting('pw'))
    expect(await connectSsh('s', 'slot-e', inBlock('e'), 20)).toBe('timeout')
    expect(blockPasswordAskOf('n.md', 'e')).toBeUndefined()
  })
  it('the connection failing otherwise (no network): its error told to the run', async () => {
    setSshConnector(async () => {
      throw new Error('Не удалось подключиться: хост недоступен')
    })
    await expect(connectSsh('s', 'slot-f', inBlock('f'))).rejects.toThrow('хост недоступен')
  })
  it('no window: cancelled, nothing asked', async () => {
    expect(await connectSsh('s', 'slot-g', inBlock('g'))).toBe('cancelled')
    expect(blockPasswordAskOf('n.md', 'g')).toBeUndefined()
  })
})

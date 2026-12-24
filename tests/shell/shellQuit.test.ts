import { spawn } from 'node:child_process'
import { once } from 'node:events'
import type { WebContents } from 'electron'
import { describe, expect, it } from 'vitest'
import { ShellRuns, type ShellRunResult } from '../../src/main/shell/shellRuns'
import type { ProcessSupervisor, RunOptions } from '../../src/main/process/processSupervisor'

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe.runIf(process.platform === 'win32')('the app quits while a script runs here', () => {
  it('what the script started is killed before the stop returns', async () => {
    // a shell with a child of its own (told by its id)
    const child = 'setInterval(() => {}, 1000)'
    const root = spawn(process.execPath, ['-e', `const c = require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}]); console.log(c.pid); ${child}`], { windowsHide: true })
    const inner = Number(String((await once(root.stdout, 'data'))[0]))
    // (a supervisor whose worker told the shell's id and then nothing: the app is gone before it answers)
    let told: (() => void) | undefined
    const started = new Promise<void>((r) => (told = r))
    const local = {
      start: (_id: string, o: RunOptions<ShellRunResult>) => {
        o.onMessage({ type: 'pid', pid: root.pid }, { finish: () => undefined } as never)
        told?.()
        return new Promise<ShellRunResult>(() => undefined)
      },
      stopAll: () => undefined,
    } as unknown as ProcessSupervisor<ShellRunResult>
    // (a whole test run loads the machine: taskkill may take many seconds then)
    const runs = new ShellRuns(local, () => undefined, () => undefined, () => undefined, 60_000)
    void runs.run('r', { lang: 'powershell', script: '1', env: {} }, {} as WebContents)
    await started
    expect(alive(inner)).toBe(true)
    runs.stopAll('Приложение закрывается')
    expect(alive(inner)).toBe(false)
    expect(alive(root.pid!)).toBe(false)
  }, 90_000)
})

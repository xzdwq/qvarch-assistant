import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const script = readFileSync(join(__dirname, '../../resources/winprobe.ps1'), 'utf8')
const encoded = (s: string) => Buffer.from(s, 'utf16le').toString('base64')

describe('the system probe’s script', () => {
  it('fits into a command line (it is passed whole, encoded: Windows takes 32767 characters)', () => {
    expect(encoded(`& {\n${script}\n} -IntervalMs 100000 -Titles 1 -Keys 1`).length).toBeLessThan(32_000)
  })
  it.runIf(process.platform === 'win32')('the sound system’s sessions are read: the code compiles, an answer comes for both directions', () => {
    const from = script.indexOf('Add-Type', script.indexOf('Core Audio'))
    const code = script.slice(from, script.indexOf('$micRoot ='))
    // (its own errors are swallowed at work, here — thrown)
    const run = `$ErrorActionPreference='Stop'\n${code}\n$a=[QaAudio]::Active(1); $b=[QaAudio]::Active(0); Write-Output "ok $($a -is [string[]]) $($b -is [string[]])"`
    expect(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded(run)], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })).toContain('ok True True')
  }, 30_000)
})

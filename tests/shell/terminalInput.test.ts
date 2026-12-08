import { describe, expect, it } from 'vitest'
import { asksPersonForInput, refusedWithoutTerminal, runsInTerminal } from '../../src/shared/shell/terminalInput'

describe('a script that asks the person for a password', () => {
  it('sudo as a command anywhere a command starts', () => {
    expect(asksPersonForInput('sudo docker ps')).toBe(true)
    expect(asksPersonForInput("sudo docker exec -i db sh -c 'mysql' <<'SQL'\nSELECT 1;\nSQL")).toBe(true)
    expect(asksPersonForInput('cd /opt && sudo systemctl status app')).toBe(true)
    expect(asksPersonForInput('echo x | sudo tee /etc/x')).toBe(true)
    expect(asksPersonForInput('n=$(sudo cat /etc/shadow | wc -l)')).toBe(true)
    expect(asksPersonForInput('if true; then\n  sudo ls /root\nfi')).toBe(true)
    expect(asksPersonForInput('su - admin -c whoami')).toBe(true)
  })
  it('options with their values read through to the command', () => {
    expect(asksPersonForInput('sudo -u root ls')).toBe(true)
    expect(asksPersonForInput('sudo -iu root ls')).toBe(true)
    expect(asksPersonForInput('sudo --user=root ls')).toBe(true)
    expect(asksPersonForInput('sudo --user root ls')).toBe(true)
  })
  it('sudo told not to ask (-n, -S, -A, clustered, after a value option, long forms) — no terminal needed', () => {
    expect(asksPersonForInput('sudo -n ls')).toBe(false)
    expect(asksPersonForInput('sudo -nS ls')).toBe(false)
    expect(asksPersonForInput('sudo -u root -n ls')).toBe(false)
    expect(asksPersonForInput('sudo --non-interactive ls')).toBe(false)
    expect(asksPersonForInput('sudo --stdin ls')).toBe(false)
    expect(asksPersonForInput('sudo -A ls')).toBe(false)
  })
  it('a value that looks like an option is not one (-u -n: the user named «-n»)', () => {
    expect(asksPersonForInput('sudo -u -n ls')).toBe(true)
  })
  it('a line continued with \\ is one command', () => {
    expect(asksPersonForInput('sudo \\\n  -n ls')).toBe(false)
    expect(asksPersonForInput('sudo \\\n  ls')).toBe(true)
  })
  it('comments, other words, options of other commands — no', () => {
    expect(asksPersonForInput('# sudo ls\nls')).toBe(false)
    expect(asksPersonForInput('ls # then sudo it')).toBe(false)
    expect(asksPersonForInput('pseudo ls; sudoers=1; visudo -c')).toBe(false)
    expect(asksPersonForInput('ls --sudo')).toBe(false)
    expect(asksPersonForInput('df -h /')).toBe(false)
  })
  it('a later sudo that asks counts, even after one that does not', () => {
    expect(asksPersonForInput('sudo -n true; sudo ls')).toBe(true)
  })
})

describe('whether a run goes in a terminal', () => {
  it('bash on a server: the block asks, or its script asks the person', () => {
    expect(runsInTerminal({ kind: 'bash', ssh: 's', tty: true, script: 'ls' })).toBe(true)
    expect(runsInTerminal({ kind: 'bash', ssh: 's', script: 'sudo ls' })).toBe(true)
    expect(runsInTerminal({ kind: 'bash', ssh: 's', script: 'ls' })).toBe(false)
    expect(runsInTerminal({ kind: 'bash', ssh: 's', script: 'sudo -n ls' })).toBe(false)
  })
  it('never on this PC, never for another shell (a flag left in the line is ignored)', () => {
    expect(runsInTerminal({ kind: 'bash', tty: true, script: 'sudo ls' })).toBe(false)
    expect(runsInTerminal({ kind: 'powershell', ssh: 's', tty: true, script: 'sudo ls' })).toBe(false)
    expect(runsInTerminal({ kind: undefined, ssh: 's', tty: true, script: 'ls' })).toBe(false)
  })
})

describe('a run that had to ask the person and had no terminal', () => {
  it("sudo's and su's words for it", () => {
    expect(refusedWithoutTerminal('sudo: a password is required\n')).toBe(true)
    expect(refusedWithoutTerminal('sudo: a terminal is required to read the password; either use the -S option')).toBe(true)
    expect(refusedWithoutTerminal('sudo: no tty present and no askpass program specified')).toBe(true)
    expect(refusedWithoutTerminal('sudo: no password was provided')).toBe(true)
    expect(refusedWithoutTerminal('su: must be run from a terminal')).toBe(true)
  })
  it('other failures — no', () => {
    expect(refusedWithoutTerminal('permission denied while trying to connect to the Docker daemon socket')).toBe(false)
    expect(refusedWithoutTerminal('sudo: 3 incorrect password attempts')).toBe(false)
  })
})

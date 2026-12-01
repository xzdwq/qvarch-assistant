import { describe, expect, it } from 'vitest'
import { parseEnvLines, withEnv } from '../../src/shared/agent/agentEnv'
import { cleanProfile } from '../../src/shared/agent/profiles'

describe("an agent's environment variables", () => {
  it('lines as shells write them; anything else left out', () => {
    const text = ['ANTHROPIC_BASE_URL=http://localhost:8080', '', '# a comment', 'export MODEL="big one"', "set QUOTED='x=y'", 'not a line', '1BAD=x', ' SPACED = v ', 'EMPTY=', 'MODEL=last'].join('\n')
    expect(parseEnvLines(text)).toEqual({ ANTHROPIC_BASE_URL: 'http://localhost:8080', MODEL: 'last', QUOTED: 'x=y', SPACED: 'v', EMPTY: '' })
    expect(parseEnvLines(undefined)).toEqual({})
  })
  it('put over the environment: a name of another case replaced, not doubled', () => {
    const got = withEnv({ Path: 'C:\\a', HOME: 'h' }, { PATH: 'C:\\b', NEW: 'n' })
    expect(got).toEqual({ PATH: 'C:\\b', HOME: 'h', NEW: 'n' })
  })
  it('kept in the profile (none typed — no field)', () => {
    expect(cleanProfile({ provider: 'claude-code', env: 'A=1' }, 'me').env).toBe('A=1')
    expect('env' in cleanProfile({ provider: 'claude-code', env: '  ' }, 'me')).toBe(false)
  })
})

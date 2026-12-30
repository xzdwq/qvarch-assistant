import { describe, expect, it } from 'vitest'
import { UI_GROUPS } from '../../src/renderer/src/app/settings/pages/ui/settings'
import { settingForm, steppedNumber, type AppSettings, type SettingField } from '../../src/renderer/src/app/settings/settingField'
import { SETTING_FIELDS, settingField, settingsOf } from '../../src/renderer/src/app/settings/settingFields'
import { SETTINGS_PAGES } from '../../src/renderer/src/app/settings/settingsPages'
import { DEFAULT_WORK_PREFS } from '../../src/shared/agent/workPrefs'
import { DEFAULT_BROWSER_SETTINGS } from '../../src/shared/browser'
import { DEFAULT_CHAT } from '../../src/shared/transport/constants'
import { DEFAULT_UI } from '../../src/shared/ui'
import type { PublicSettings } from '../../src/shared/types'

const saved = {
  ...({
    schedule: { start: '09:00', end: '18:00', lunchStart: '13:00', lunchEnd: '14:00', workDays: [1] },
    captureTitles: false,
    countKeys: true,
    jira: { projects: [], syncMin: 15 },
    outlook: { source: 'local', syncMin: 10, meetings: true, presence: false },
    voice: { enabled: true, autoTranscribe: false, model: 'small', language: 'ru' },
    chat: DEFAULT_CHAT,
    safe: { idleMin: 5 },
    idleThresholdSec: 900,
    sampleIntervalMs: 3000,
    autoStart: true,
    island: { opacity: 0.85 },
    ui: DEFAULT_UI,
  } as unknown as PublicSettings),
  browser: DEFAULT_BROWSER_SETTINGS,
  agentWork: DEFAULT_WORK_PREFS,
  window: { zoom: 100 },
} as AppSettings

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
/** The settings with a patch over them, part by part. */
function over<T>(base: T, patch: unknown): T {
  if (!isPlain(base) || !isPlain(patch)) return patch as T
  return { ...base, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, over(base[k], v)])) }
}
const after = (f: SettingField, v: string | number | boolean): AppSettings => over(saved, f.write(v))

describe('the settings said as data', () => {
  it('each is read as its kind and written back as it was read', () => {
    for (const id of ['look.scheme', 'ui.zoom', 'browser.sleep', 'ai.workShown', 'general.log_note']) expect(SETTING_FIELDS.map((f) => f.id)).toContain(id)
    for (const f of SETTING_FIELDS) {
      const now = f.read(saved)
      expect(typeof now, f.id).toBe({ choice: 'string', color: 'string', flag: 'boolean', number: 'number' }[f.kind])
      expect(f.read(after(f, now)), f.id).toEqual(now)
      if (f.kind === 'choice') for (const o of f.options!) expect(f.read(after(f, o.id)), `${f.id}: ${o.id}`).toBe(o.id)
      if (f.kind === 'flag') for (const v of [true, false]) expect(f.read(after(f, v)), f.id).toBe(v)
      if (f.kind === 'number') for (const v of [f.min!, f.max!]) expect(f.read(after(f, v)), f.id).toBe(v)
    }
  })
  it('none writes more than its own: the rest of its part stays', () => {
    const s = after(settingField('ui.pillDate'), false)
    expect(s.ui.pill).toEqual({ ...DEFAULT_UI.pill, date: false })
    expect(settingField('ui.pillDate').write(false)).toEqual({ ui: { pill: { date: false } } })
    expect(settingField('general.log_terminal').write(true)).toEqual({ activityLog: { terminal: true } })
  })
  it('its whole name is its own: no two are called the same', () => {
    const titles = SETTING_FIELDS.map((f) => f.title)
    expect(titles.filter((t, i) => titles.indexOf(t) !== i)).toEqual([])
  })
  it('a page shows every one it says, each in one of its parts', () => {
    const groups = UI_GROUPS.map((g) => g.id)
    expect(settingsOf('ui').length).toBeGreaterThan(15)
    for (const f of settingsOf('ui')) expect(groups, f.id).toContain(f.group)
    // (a part with nothing in it is an empty box)
    for (const g of groups) expect(settingsOf('ui', g).length, g).toBeGreaterThan(0)
  })
  it('a span picked for the timeline makes its scale a set one; not set — the span means nothing', () => {
    const span = settingField('ui.timelineSpan')
    expect(span.idle!(saved)).toBe(true)
    expect(span.idle!(after(span, '120'))).toBe(false)
  })
})

describe('what the AI may set', () => {
  it('a page the AI has something to set in says so, and no other does', () => {
    for (const p of SETTINGS_PAGES) {
      const some = settingsOf(p.id).some((f) => f.ai === true)
      expect('tools' in p.ai && p.ai.tools.includes('app_do'), p.id).toBe(some)
    }
  })
  it('never what is written down of the person, a connection, the safe, the voice, the AIs’ own work', () => {
    for (const page of ['general', 'voice', 'safe', 'server', 'outlook', 'jira', 'ai']) for (const f of settingsOf(page)) expect(f.ai, f.id).not.toBe(true)
    for (const id of ['browser.history', 'browser.badCerts', 'browser.sitePermissions', 'browser.sandbox']) expect(settingField(id).ai, id).not.toBe(true)
  })
})

describe('a setting on its page', () => {
  it('a few short variants — buttons; many or long — a list; a number — a slider while its steps can be told apart', () => {
    expect(settingForm(settingField('look.scheme'), 'row')).toBe('buttons')
    expect(settingForm(settingField('ui.timelineStep'), 'column')).toBe('select')
    expect(settingForm(settingField('ui.countdown'), 'column')).toBe('select')
    expect(settingForm(settingField('ui.opacity'), 'column')).toBe('slider')
    expect(settingForm(settingField('ui.timelineLeft'), 'column')).toBe('input')
    expect(settingForm(settingField('look.accent'), 'row')).toBe('swatches')
  })
  it('a number is kept by its step, within its limits', () => {
    const zoom = settingField('ui.zoom')
    expect([123, 10, 999, Number.NaN].map((n) => steppedNumber(zoom, n))).toEqual([125, 50, 200, 50])
    expect(steppedNumber({ min: 1, max: 60 }, 7.4)).toBe(7)
  })
})

import { describe, expect, it } from 'vitest'
import type { PublicSettings } from '../../src/shared/types'
import { DEFAULT_UI } from '../../src/shared/ui'
import { settingsFormFrom, settingsPatchFrom, settingsSaved, uiPresetPrefs } from '../../src/shared/settingsForm'

/** Saved settings as the screen opens with them. */
function savedSettings(): PublicSettings {
  return {
    schedule: { start: '09:00', end: '18:00', lunchStart: '13:00', lunchEnd: '14:00', workDays: [1, 2, 3, 4, 5] },
    kinds: [
      { id: 'work', label: 'Работа', color: '#6366f1', icon: 'tag' },
      { id: 'break', label: 'Перерыв', color: '#94a3b8', icon: 'coffee' },
      { id: 'review', label: 'Ревью', color: '#14b8a6', icon: 'eye', productive: false },
    ],
    captureTitles: false,
    countKeys: true,
    jira: { clientId: 'app-id', projects: ['ABC', 'XYZ'], syncMin: 15 },
    outlook: { source: 'local', syncMin: 10, meetings: true, presence: false },
    voice: { enabled: true, autoTranscribe: false, model: 'small' },
    idleThresholdSec: 900,
    sampleIntervalMs: 3000,
    autoStart: true,
    island: { opacity: 0.85 },
    ui: JSON.parse(JSON.stringify(DEFAULT_UI)),
  } as PublicSettings
}

describe('settings form', () => {
  it('opens with the saved settings', () => {
    const f = settingsFormFrom(savedSettings())
    expect(f.jiraProjects).toBe('ABC, XYZ')
    expect(f.jiraSecret).toBe('')
    expect(f.micId).toBe('')
    // every kind gets an explicit productive flag: break is not productive, an unset one is
    expect(f.kinds.map((k) => k.productive)).toEqual([true, false, false])
  })

  it('only what was changed is sent; a field emptied is sent as empty', () => {
    const was = settingsFormFrom({ ...savedSettings(), jira: { clientId: 'app-id', site: 'https://example.com', projects: ['ABC'], syncMin: 15 } } as PublicSettings)
    const patch = settingsSaved({ ...was, jiraClientId: '', jiraSite: ' ' }, was)
    expect(Object.keys(patch)).toEqual(['jira'])
    expect(Object.entries(patch.jira!)).toEqual([['clientId', undefined], ['site', undefined]])
    expect(settingsSaved({ ...was }, was)).toEqual({})
  })
  it('saves the form back as settings: trimmed names, project keys from links', () => {
    const f = settingsFormFrom(savedSettings())
    f.kinds[0].label = '  Работа  '
    f.kinds.push({ id: 'k1', label: '   ', color: '#fff', icon: 'tag', productive: true })
    f.jiraClientId = '  '
    f.jiraProjects = 'abc, https://site.example/jira/software/projects/QQ/boards/1; abc'
    const p = settingsPatchFrom(f)
    expect(p.kinds?.map((k) => k.label)).toEqual(['Работа', 'Перерыв', 'Ревью'])
    expect(p.jira).toEqual({ clientId: undefined, site: undefined, projects: ['ABC', 'QQ'] })
    // what is set by a field of its own at once is not in the form (it would write an old value over)
    for (const own of ['island', 'autoStart', 'countKeys', 'activityLog', 'idleThresholdSec']) expect(p).not.toHaveProperty(own)
    expect(p.voice).not.toHaveProperty('enabled')
    // the secret never goes into the settings
    expect(JSON.stringify(p)).not.toContain('jiraSecret')
  })

  it('the Jira site: as typed (a host, a link into it) → its address; nothing typed — none', () => {
    const f = settingsFormFrom(savedSettings())
    expect(f.jiraSite).toBe('')
    for (const typed of ['Company.atlassian.net', 'https://company.atlassian.net/', 'company.atlassian.net/jira/software/projects/ABC/boards/1']) {
      f.jiraSite = typed
      expect(settingsPatchFrom(f).jira?.site).toBe('https://company.atlassian.net')
    }
    f.jiraSite = '   '
    expect(settingsPatchFrom(f).jira?.site).toBeUndefined()
    f.jiraSite = 'не адрес'
    expect(settingsPatchFrom(f).jira?.site).toBeUndefined()
  })

  it('the minimal preset hides the extras but keeps the timeline, the look and the menu', () => {
    const ui = savedSettings().ui
    ui.timeline.stepSec = 120
    const min = uiPresetPrefs('minimal', ui)
    expect(min.pill.combo).toBe(false)
    expect(min.island.wave).toBe(false)
    expect(min.timeline.stepSec).toBe(120)
    expect(min.pill).not.toBe(uiPresetPrefs('minimal', ui).pill)
    expect(min.theme).toBe(ui.theme)
    expect(min.menu).toBe(ui.menu)
    const full = uiPresetPrefs('full', ui)
    expect(full.island).toEqual(DEFAULT_UI.island)
    expect(full.pill).toEqual(DEFAULT_UI.pill)
  })
})

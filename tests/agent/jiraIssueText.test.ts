import { describe, expect, it } from 'vitest'
import { jiraIssueText } from '../../src/shared/agent/jiraIssueText'
import type { JiraIssue } from '../../src/shared/jira'

const issue = (over: Partial<JiraIssue> = {}): JiraIssue => ({
  key: 'AB-1',
  summary: 'Поле ввода',
  status: 'К выполнению',
  category: 'new',
  project: { key: 'AB', name: 'Проект' },
  type: 'История',
  mine: false,
  updated: 0,
  ...over,
})

describe('jiraIssueText: a task as an agent reads it', () => {
  it('names each person by role — the one who does it is not the one who set it', () => {
    const t = jiraIssueText(issue({ assignee: 'Исполнитель Один', reporter: 'Автор Два', creator: 'Автор Два' }), { list: [], total: 0 })
    expect(t).toContain('Исполнитель: Исполнитель Один')
    expect(t).toContain('Постановщик (автор задачи): Автор Два')
    // the same person made it — not said twice
    expect(t).not.toContain('Создал в Jira')
    expect(jiraIssueText(issue({ reporter: 'А', creator: 'Б' }), { list: [], total: 0 })).toContain('Создал в Jira: Б')
    expect(jiraIssueText(issue(), { list: [], total: 0 })).toContain('Исполнитель: не назначен')
  })
  it('the description whole, the parent as a link', () => {
    const long = 'x'.repeat(9000)
    const t = jiraIssueText(issue({ description: long, parent: { key: 'AB-0', summary: 'Эпик' } }), { list: [], total: 0 })
    expect(t).toContain(long)
    expect(t).toContain('Родитель: [AB-0 Эпик](qvarch://jira/AB-0)')
  })
  it('comments with author and time; the latest of many said so; a failure said why', () => {
    const at = new Date(2026, 11, 22, 18, 7).getTime()
    const t = jiraIssueText(issue(), { list: [{ author: 'Ревьюер', created: at, text: 'Уточнить формат' }], total: 5 })
    expect(t).toContain('## Комментарии (последние 1 из 5)')
    expect(t).toContain('**Ревьюер** · 2026-12-22 18:07\nУточнить формат')
    expect(jiraIssueText(issue(), { list: [], total: 0 })).toContain('## Комментарии\n(нет)')
    expect(jiraIssueText(issue(), { error: 'Jira не подключена' })).toContain('(не прочитаны: Jira не подключена)')
  })
})

import type { JiraComment, JiraIssue } from '../jira'
import { noteLinkUrl } from '../noteEvents'

/** A task's link as a note writes it (opens as a card, for every reader). */
export const jiraIssueLink = (key: string, title: string): string => `[${`${key} ${title === key ? '' : title}`.replace(/[[\]]/g, ' ').trim()}](${noteLinkUrl({ kind: 'jira', key })})`

/** A task's comments as read: the latest ones and how many there are, or why they could not be read. */
export type JiraCommentsRead = { list: JiraComment[]; total: number } | { error: string }

const two = (n: number) => String(n).padStart(2, '0')
/** A moment as the person's clock shows it: `2026-12-22 18:07`. */
const when = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** A task's people by their roles — each named for what they do (one who set the task is not one who does it). */
function people(i: JiraIssue): string[] {
  return [
    `Исполнитель: ${i.assignee ?? 'не назначен'}`,
    i.reporter ? `Постановщик (автор задачи): ${i.reporter}` : '',
    i.creator && i.creator !== i.reporter ? `Создал в Jira: ${i.creator}` : '',
  ]
}

/** The comments part: each with its author and time, the latest ones when there are more. */
function commentsPart(c: JiraCommentsRead): string[] {
  if ('error' in c) return ['## Комментарии', `(не прочитаны: ${c.error})`]
  if (!c.list.length) return ['## Комментарии', '(нет)']
  const head = c.total > c.list.length ? `## Комментарии (последние ${c.list.length} из ${c.total})` : `## Комментарии (${c.list.length})`
  return [head, ...c.list.map((x) => `**${x.author || 'без имени'}** · ${when(x.created)}\n${x.text || '(пусто)'}\n`)]
}

/**
 * A task as an AI agent reads it: what it is, who is who on it, its description and its discussion. The roles are
 * named in words — a person's name alone reads as «the one who set it» when it is the one who does it.
 */
export function jiraIssueText(i: JiraIssue, comments: JiraCommentsRead): string {
  const facts = [
    `Статус: ${i.status} · ${i.type}${i.priority ? ` · ${i.priority}` : ''}${i.due ? ` · срок ${i.due}` : ''}`,
    ...people(i),
    i.parent ? `Родитель: ${jiraIssueLink(i.parent.key, i.parent.summary || i.parent.key)}` : '',
    i.labels?.length ? `Метки: ${i.labels.join(', ')}` : '',
    i.components?.length ? `Компоненты: ${i.components.join(', ')}` : '',
    i.versions?.length ? `Релизы: ${i.versions.join(', ')}` : '',
    `Ссылка для документа: ${jiraIssueLink(i.key, i.summary)}`,
  ]
  return [`${i.key} — ${i.summary}`, ...facts.filter(Boolean), '', '## Описание', i.description ?? '(без описания)', '', ...commentsPart(comments)].join('\n').trimEnd()
}

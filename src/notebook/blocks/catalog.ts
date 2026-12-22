import type { CommandContext } from '../commands/command'
import { ALL_BLOCK_SPECS } from './specs'
import type { BlockSpec } from '../domain/blockSpec'
import { aiGuide, forAi } from '../../shared/agent/aiPart'

/**
 * The note's components as an AI agent is told of them — from the registry: each kind's name, what it is for, a
 * sample (what its «@» command inserts) and how to set it (its spec's `ai`). A kind whose `ai` says none (a
 * recording, a picture, a chat) is not the agent's to write.
 */
export interface ComponentEntry {
  kind: string
  title: string
  hint: string
  sample?: string
  guide?: string
}
/** What a command is given when its sample is taken (no note, no values yet). */
const SAMPLE_CTX: CommandContext = {
  latin: false,
  notePath: '',
  freeName: (base, numbered) => (numbered ? `${base}1` : base),
  newestListName: () => 'rows',
  firstDbConnection: () => 'db',
  currentSiteUrl: () => 'https://example.com',
  now: () => new Date(),
  dateFormat: () => 'dd.MM.yyyy',
  newId: () => 'id1',
}

/** What a kind's «@» command inserts (none — it has no command, or the command does something else). */
export function sampleOf(spec: BlockSpec): string | undefined {
  const effect = spec.commands?.[0]?.run(SAMPLE_CTX)
  return effect?.kind === 'insertBlock' ? effect.markdown : undefined
}

export function componentCatalog(): ComponentEntry[] {
  return ALL_BLOCK_SPECS.flatMap((spec) => {
    if (!forAi(spec.ai)) return []
    const sample = sampleOf(spec)
    const guide = aiGuide(spec.ai)
    return [{ kind: spec.kind, title: spec.title, hint: spec.commands?.[0]?.hint ?? '', ...(sample ? { sample } : {}), ...(guide ? { guide } : {}) }]
  })
}
/** The components in a line each — kind, name, what for (an agent knows what there is; in full — `componentsGuide`). */
export const componentsList = (): string =>
  componentCatalog()
    .map((c) => `${c.kind} — ${c.title}${c.hint ? `: ${c.hint}` : ''}`)
    .join('\n')
/** A component written out (one kind, or all): what it is for, how to set it, its sample. */
export function componentsGuide(kind?: string): string {
  const list = componentCatalog().filter((c) => !kind || c.kind === kind.trim().toLowerCase())
  if (!list.length) return `Компонента «${kind}» нет. Есть: ${componentCatalog().map((c) => c.kind).join(', ')}`
  // (a guide with an example of its own — the sample would say it twice)
  const sampleOf = (c: ComponentEntry) => (c.sample && !c.guide?.includes('```') ? `Образец:\n${c.sample}` : '')
  return list.map((c) => [`## ${c.title} (${c.kind})`, c.hint, c.guide, sampleOf(c)].filter(Boolean).join('\n')).join('\n\n')
}

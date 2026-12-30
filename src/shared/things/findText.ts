import type { FeatureHit } from './feature'
import type { FindGroup, FindResult, FoundFeatures, FoundInside, ThingHit } from './thing'
import { thingKind } from './things'

/** The app-wide search's answer as the AI reads it: the functions and the things by kinds, each by its id; what the best one is tied to. */

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim()
const hitLine = (h: ThingHit): string => `- ${[h.id, oneLine(h.title), h.ref, h.snippet && oneLine(h.snippet)].filter(Boolean).join(' · ')}`
const groupText = (g: FindGroup): string => [`${thingKind(g.kind).many}${more(g.more)}:`, ...g.hits.map(hitLine)].join('\n')
const insideText = (i: FoundInside): string => [`В тексте «${oneLine(i.of.title)}»${more(i.more)}:`, ...i.hits.map((h) => `- ${h.ref} · ${oneLine(h.snippet ?? '')}`)].join('\n')
const more = (n: number): string => (n ? ` (ещё ${n})` : '')
const featureLine = (f: FeatureHit): string => `- ${[f.id, f.place ? `${f.place} → ${f.title}` : f.title, oneLine(f.hint), f.uses ? `заметок: ${f.uses}` : ''].filter(Boolean).join(' · ')}`
const actionLine = (f: FeatureHit): string => `- ${[f.id, f.title, oneLine(f.hint), f.how].filter(Boolean).join(' · ')}`
const actionsText = (f: FoundFeatures): string => [`Действия (выполнить — app_do)${more(f.more)}:`, ...f.hits.map(actionLine)].join('\n')
const featuresText = (f: FoundFeatures): string => [`Функции приложения${more(f.more)}:`, ...f.hits.map(featureLine)].join('\n')

function relatedText({ of, ties }: NonNullable<FindResult['related']>): string {
  const head = `Связано с ${oneLine(of.title)}:`
  return ties.length ? [head, ...ties.map((t) => `${hitLine(t.hit)} — ${oneLine(t.why)}`)].join('\n') : `${head} ничего`
}

const BEHIND = 'Индекс ещё обновляется после запуска: найдено может быть не всё — повтори чуть позже'

export function findText(r: FindResult): string {
  const things = r.groups.length ? [r.groups.map(groupText).join('\n')] : []
  const both = [...(r.features ? [featuresText(r.features)] : []), ...(r.actions ? [actionsText(r.actions)] : [])]
  const functions = r.actions?.first ? both.reverse() : both
  const found = [...(r.inside ?? []).map(insideText), ...(r.features?.below ? [...things, ...functions] : [...functions, ...things])]
  return [...(found.length ? found : ['Ничего не найдено — попробуй другие слова']), ...(r.related ? [relatedText(r.related)] : []), ...(r.behind ? [BEHIND] : [])].join('\n\n')
}

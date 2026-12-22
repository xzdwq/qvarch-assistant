import type { PageChanges, PageLayer, PageScrolled } from './pageAgent'

/** What the layers are called in the agent's report. */
const KIND_WORDS: Record<string, string> = { dialog: 'диалог', menu: 'меню', tooltip: 'подсказка', notice: 'сообщение', listbox: 'список' }
const kindWord = (k: string) => KIND_WORDS[k] ?? k
/** A text past this many signs of new text is a page drawn anew — not retold, read again. */
const REDRAWN_CHARS = 4000

/** The network around an action, by main: requests still going when the wait gave up. */
export interface NetState {
  pending: number
}

const layerLine = (l: PageLayer) =>
  `- ${kindWord(l.kind)}${l.name ? ` «${l.name}»` : ''}${l.items?.length ? `: ${l.items.join(' · ')}` : l.text && l.text !== l.name ? `: ${l.text}` : ''} → ${l.loc}`

/**
 * What an action changed, in a few lines: what appeared (a dialog, a menu with its items, a hint), went, opened, where
 * the address and the focus went, the new text. Nothing changed — said so (the action may have missed).
 */
export function pageChangesText(c: PageChanges, net?: NetState): string {
  const lines = [
    c.url ? `Адрес сменился: ${c.url}` : '',
    c.title ? `Заголовок страницы: ${c.title}` : '',
    c.appeared.length ? 'Появилось:' : '',
    ...c.appeared.map(layerLine),
    c.gone.length ? `Закрылось: ${c.gone.map((g) => `${kindWord(g.kind)}${g.name ? ` «${g.name}»` : ''}`).join(', ')}` : '',
    ...c.toggled.map((t) => `${t.what}: ${t.open ? 'раскрыт' : 'свёрнут'}`),
    c.hint ? `Подсказка элемента: ${c.hint}` : '',
    c.addedChars > REDRAWN_CHARS
      ? `Страница перерисована: ≈${c.addedChars} знаков нового текста — прочитай её (page_read)`
      : c.added.length
        ? `Новый текст (≈${c.addedChars} знаков): ${c.added.map((a) => `«${a}»`).join(' · ')}`
        : '',
    c.removedChars > 0 && !c.addedChars ? `Убрано ≈${c.removedChars} знаков текста` : '',
    c.focus ? `Фокус: ${c.focus}` : '',
  ].filter(Boolean)
  const still = [
    !c.settled ? 'страница ещё меняется (ждали до предела) — page_wait, если ждёшь результата' : '',
    net?.pending ? `идут запросы: ${net.pending}` : '',
  ].filter(Boolean)
  if (!lines.length) lines.push('Видимых изменений нет (если ждал реакции — проверь, то ли нажато, или подожди: page_wait)')
  return [...lines, ...(still.length ? [`(${still.join('; ')})`] : [])].join('\n')
}

/** Where a scroll left the page: what scrolled, how far, at an end or not. */
export function scrolledText(s: PageScrolled): string {
  const pos = s.atEnd ? 'конец' : s.atStart ? 'начало' : `${Math.round(((s.top + s.view) / Math.max(1, s.height)) * 100)}%`
  return `Прокручено: ${s.where} — ${pos} (высота ${s.height}px, экран ${s.view}px)`
}

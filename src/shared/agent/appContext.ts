import { APP_SECTION_LABEL, type AppSection } from '../appSections'

/** Where the person is in the app now, as an agent is told of it (a section and what is open there). */
export type AppContextSnapshot =
  | { section: 'notebook'; note?: { path: string; title: string; selection?: string } }
  | { section: 'browser'; tab?: { id: string; url: string; title: string } }
  | { section: 'work'; day: string }
  | { section: 'http'; request?: { id: string; title: string } }
  | { section: 'terminal' | 'release' | 'tools' | 'settings' }

const TEXT_MAX = 600
const SELECTION_MAX = 300
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

/** What is open in the section, in a line (none — nothing said). */
function openThere(s: AppContextSnapshot): string | undefined {
  switch (s.section) {
    case 'notebook':
      return s.note ? `открыта заметка «${s.note.title}» (${s.note.path})${s.note.selection ? `, выделено: «${cut(s.note.selection, SELECTION_MAX)}»` : ''}` : 'заметка не открыта'
    case 'browser':
      return s.tab ? `вкладка ${s.tab.id}: «${cut(s.tab.title, 120)}» ${s.tab.url}` : 'вкладок нет'
    case 'work':
      return `день ${s.day}`
    case 'http':
      return s.request ? `запрос «${s.request.title}» (${s.request.id})` : undefined
    case 'terminal':
    case 'release':
    case 'tools':
    case 'settings':
      return undefined
    default: {
      const never: never = s
      return never
    }
  }
}

/** The context as the agent reads it (one block, short: it is given anew each step it changes). */
export function appContextText(s: AppContextSnapshot): string {
  const there = openThere(s)
  const body = cut(`Пользователь сейчас в разделе «${APP_SECTION_LABEL[s.section]}»${there ? `: ${there}` : ''}.`, TEXT_MAX - '<app-context></app-context>'.length)
  return `<app-context>${body}</app-context>`
}

/** The same place (nothing to tell the agent anew). */
export const sameContext = (a?: AppContextSnapshot, b?: AppContextSnapshot): boolean => !!a && !!b && JSON.stringify(a) === JSON.stringify(b)

/** What an agent can do in each section, a line each (its tools are loaded by `tools_load`). */
export const SECTION_BRIEF: Record<AppSection, string> = {
  work: 'учёт времени: плашки занятости за день, взять задачи в работу, свои задачи, история активности за день',
  notebook: 'заметки с исполняемыми блоками: чтение, правка, запуск, поиск по базе знаний',
  release: 'релизы: проекты, ветки и план выпуска (только смотреть)',
  browser: 'встроенный браузер: сайт, вкладки, текст и снимок страницы, клик и ввод, «Проверка» (ошибки страницы и сети), инспектор, карта API, расширения',
  http: 'HTTP-клиент: коллекция запросов — создать, изменить, выполнить',
  terminal: 'терминалы: вывод, выполнение команд (с подтверждением), SSH, базы данных',
  tools: 'инструменты: доска, кодировки, PDF',
  settings: 'настройки приложения (агент их не меняет)',
}

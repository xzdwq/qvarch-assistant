import type { ActionSaid, ActionSet } from '../../../../shared/actions/action'

/** An item of the header's menu: an action of the app itself. */
interface MenuAction extends ActionSaid {
  /** Begins another part of the menu. */
  separated?: true
  /** What is worth knowing before it is pressed, beside its name. */
  note?: string
}

/** The header's menu after «Настройки», in its order: an item added here is in the menu and in the search at once. */
export const MENU: Readonly<Record<string, MenuAction>> = {
  reload: {
    title: 'Обновить приложение',
    words: ['обновить', 'перезагрузить', 'reload', 'refresh'],
    about: 'как обновление страницы: несохранённое сохраняется',
    icon: 'refresh',
    risk: 'write',
    ai: { none: 'обновление окна прервало бы работу самого ИИ' },
  },
  island: {
    title: 'Показать / скрыть island',
    words: ['island', 'остров', 'мини-остров', 'скрыть остров', 'показать остров'],
    about: 'остров поверх других окон',
    icon: 'layers',
    risk: 'write',
    ai: true,
    relates: ['setting:ui'],
    separated: true,
  },
  islandHome: {
    title: 'Вернуть island наверх по центру',
    words: ['island', 'остров', 'вернуть остров', 'сбросить остров'],
    about: 'если остров уехал или потерялся на другом экране',
    icon: 'move',
    risk: 'write',
    ai: true,
    relates: ['setting:ui'],
  },
  dataFolder: {
    title: 'Открыть папку с данными',
    words: ['папка данных', 'данные', 'data folder', 'проводник'],
    about: 'файлы приложения в проводнике Windows',
    icon: 'external',
    risk: 'write',
    ai: { none: 'окно проводника нужно только человеку' },
    separated: true,
  },
  devtools: {
    title: 'Инструменты разработчика',
    words: ['devtools', 'отладка окна', 'консоль разработчика', 'developer tools'],
    about: 'отладчик самого окна приложения: показать или скрыть',
    icon: 'code',
    risk: 'write',
    ai: { none: 'отладчик окна нужен только человеку' },
  },
  guide: {
    title: 'Инструкция',
    words: ['инструкция', 'справка', 'помощь', 'руководство', 'help', 'guide', 'manual'],
    about: 'как пользоваться приложением, по разделам',
    icon: 'book',
    risk: 'read',
    ai: { none: 'окно инструкции открывает человек' },
    separated: true,
  },
  info: {
    title: 'Свойства',
    words: ['свойства', 'о программе', 'версия', 'about', 'version'],
    about: 'версия приложения, система, где лежат файлы',
    icon: 'info',
    risk: 'read',
    ai: { none: 'окно свойств открывает человек' },
  },
  quit: {
    title: 'Выход',
    words: ['выход', 'выйти', 'закрыть приложение', 'завершить', 'quit', 'exit'],
    about: 'приложение закрывается, трекинг остановится',
    icon: 'x',
    // (from the search one Enter too many must not stop the tracking: asked about first)
    risk: 'risky',
    ai: { none: 'закрыть приложение решает человек' },
    separated: true,
    note: '(трекинг остановится)',
  },
}

/** The window itself. */
export const actions: ActionSet = { order: 80, of: 'section:settings', actions: MENU }

import { BUILTIN_VARS, SCRIPT_PRESET_CMD } from './terminal'

/** What an insert may call besides the variables (`main/terminal/presetVariables.ts` gives them): the name — what it does. */
export const INSERT_HELPERS: Readonly<Record<string, string>> = {
  ask: "ask('Вопрос', 'по умолчанию') — спросить у пользователя внутри формулы",
  quote: 'quote(cwd) — значение одним аргументом PowerShell, в кавычках',
  note: "note('Имя заметки') — путь к файлу заметки блокнота",
  sh: "sh('git describe --tags') — вывод команды PowerShell (до 5 секунд)",
  script: 'script — файл со скриптом пресета (только в его команде)',
}
/** A variable of one's own by this name would stand in for the app's one in every command. */
export const isBuiltinName = (name: string): boolean => name in INSERT_HELPERS || BUILTIN_VARS.some((b) => b.name === name)

/** How a preset's command and a variable's value are written, for an agent (the variables — from their registry). */
export const insertGuide = (): string =>
  [
    'Как писать вставки (в команде пресета и в тексте переменной):',
    '- {{ выражение }} — JavaScript над переменными: {{ branch }}, {{ pkg.version }}; без вставок команда идёт как есть.',
    '- {{?имя}} — значение спросит окно перед запуском; {{?port=5432}} — со значением по умолчанию; {{?opts=}} — можно оставить пустым. Пароли — только так, не текстом в команде.',
    `- Функции: ${Object.values(INSERT_HELPERS).join('; ')}.`,
    `- Встроенные переменные: ${BUILTIN_VARS.map((b) => `${b.name} — ${b.desc}`).join('; ')}.`,
    `- Пресет только со скриптом выполняется так: ${SCRIPT_PRESET_CMD}`,
  ].join('\n')

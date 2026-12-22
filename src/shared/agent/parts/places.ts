import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { listLines, tag } from '../spec/text'

/** The folders of the owner's computer given to the chat. */
export const part: ContextPart = {
  tag: 'places',
  side: 'system',
  order: 50,
  rules: [
    { id: 'places.read', when: { places: true, access: WITH_TOOLS }, text: 'Папки из <places> — только чтение: fs_list (содержимое), fs_find (поиск по имени), fs_read (файл по частям); вне них файлы компьютера недоступны.' },
    { id: 'places.commands', when: { places: true, access: WITH_TOOLS }, text: 'История git, ветки, сборка и другие команды в этих папках — term_run (пользователь подтверждает).' },
    { id: 'places.paths', when: { places: true }, text: 'Ссылаясь на файл, пиши его путь целиком.' },
  ],
  say: ({ p }) => (p.places?.length ? tag('places', listLines(p.places)) : ''),
}

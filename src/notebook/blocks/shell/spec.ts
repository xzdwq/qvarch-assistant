import { shellKindOf } from '../../../shared/shell/shells'
import type { RunnableBlockSpec } from '../../domain/blockSpec'
import { heightPerLine } from '../detectors'
import { SHELL_GUIDE } from './ai'

/**
 * A script run in a shell (```powershell run / ```cmd run / ```bash run): on this PC, or on a saved SSH session's
 * server (ssh=…); its output — the value under its name (exit code, stdout, lines, matches).
 */
export const spec: RunnableBlockSpec<'shell'> = {
  kind: 'shell',
  safe: true,
  title: 'Оболочка',
  detect: { by: 'fence', matches: ({ info }) => !!shellKindOf(info.lang) && info.run },
  estimateHeight: heightPerLine(150, 20),
  runnable: true,
  chip: 'shell',
  serialInLoop: false,
  test: false,
  rawEditable: true,
  ai: { guide: SHELL_GUIDE },
  commands: [
    {
      id: 'shell',
      order: 160,
      group: 'run',
      title: 'Оболочка — PowerShell / cmd / bash',
      hint: 'Команды на этом ПК или на сервере по SSH; вывод — значение по имени: {{имя.stdout}}, {{имя.lines}}',
      icon: 'terminal',
      words: ['оболочка', 'shell', 'powershell', 'pwsh', 'cmd', 'bash', 'терминал', 'terminal', 'команда', 'скрипт', 'ssh', 'сервер', 'консоль'],
      run: (c) => ({ kind: 'insertBlock', markdown: `\`\`\`powershell run name=${c.freeName('out')}\n\n\`\`\`` }),
    },
  ],
}

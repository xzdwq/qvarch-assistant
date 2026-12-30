import type { RunnableBlockSpec } from '../../domain/blockSpec'
import { heightPerLine } from '../detectors'
import { SQL_GUIDE } from './ai'

/** A new query block: its connection, name and text. */
const sqlMd = (db: string, name: string, query: string) => [`\`\`\`sql db=${db} name=${name}`, query, '```'].join('\n')

/** A read-only database query (```sql db=<connection>); plain ```sql is code to read. */
export const spec: RunnableBlockSpec<'sql'> = {
  kind: 'sql',
  title: 'Запрос к БД',
  detect: { by: 'fence', matches: ({ info }) => info.lang === 'sql' && info.db !== undefined },
  estimateHeight: heightPerLine(140, 20),
  runnable: true,
  chip: 'db',
  serialInLoop: false,
  test: false,
  rawEditable: true,
  ai: { guide: SQL_GUIDE },
  commands: [
    {
      id: 'sql',
      order: 50,
      group: 'run',
      title: 'Запрос к БД',
      hint: 'SQL к PostgreSQL / MySQL / SQLite: только чтение, соединение на каждый запрос; строки — в переменную блока, план запроса с узкими местами; запросы всего блокнота — библиотекой',
      icon: 'database',
      words: ['бд', 'db', 'sql', 'база', 'база данных', 'запрос', 'query', 'select', 'postgres', 'postgresql', 'mysql', 'sqlite', 'explain', 'план'],
      // the first connection there is (none yet — chosen in the block); no title line (one is written only when the person names the query)
      run: (c) => ({ kind: 'insertBlock', markdown: sqlMd(c.firstDbConnection(), c.freeName('rows'), 'select ') }),
      // «@select * from t where …» — the query itself
      withArg: {
        pattern: /^((?:select|with|explain)\s+\S.*)$/i,
        title: (m) => `Запрос к БД: ${m[1].length > 48 ? `${m[1].slice(0, 48)}…` : m[1]}`,
        run: (c, m) => ({ kind: 'insertBlock', markdown: sqlMd(c.firstDbConnection(), c.freeName('rows'), m[1]) }),
      },
    },
  ],
}

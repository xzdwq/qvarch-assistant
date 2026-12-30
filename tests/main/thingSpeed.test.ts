import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AppGraph } from '../../src/main/things/appGraph'
import { GraphStore } from '../../src/main/vault/graphStore'
import { kbMatch } from '../../src/shared/notebook/kbQuery'
import type { Thing } from '../../src/shared/things/thing'
import type { GraphEdge } from '../../src/shared/notebook/graph'
import { testDir } from '../testTemp'

/**
 * The limits hold on a free computer: `QA_SPEED=1 npx vitest run tests/main/thingSpeed.test.ts`. Among all the tests
 * (every core busy) they are this many times wider — what grows with the square of the data is caught still.
 */
const SLACK = process.env.QA_SPEED ? 1 : 5
const NOTES = 5000
const THINGS = 50_000
const WORDS = ['отчёт', 'экспорт', 'встреча', 'клиент', 'проверка', 'сервер', 'таблица', 'запрос', 'настройка', 'релиз', 'ошибка', 'график', 'договор', 'письмо', 'оплата', 'склад']
/** The same words each run (no chance in a measurement). */
const wordAt = (i: number) => WORDS[(i * 7 + (i >> 4) * 3) % WORDS.length] + (i % 5 ? '' : String(i % 997))

const best = (fn: () => void): number => {
  let ms = Infinity
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now()
    fn()
    ms = Math.min(ms, performance.now() - t0)
  }
  return ms
}
const edge = (kind: GraphEdge['kind'], name: string): GraphEdge => ({ type: 'mentions', kind, name, label: name, line: 0 })

describe('the speed of the app-wide search', () => {
  it('names and ties — under 50 ms, the notes’ text — under 200 ms', { timeout: 60_000 }, () => {
    const s = new GraphStore(join(testDir('speed-'), 'graph.db'))
    try {
      for (let n = 0; n < NOTES; n++) {
        const text = Array.from({ length: 250 }, (_, i) => wordAt(n * 31 + i)).join(' ')
        s.put(`Папка/Заметка ${n}.md`, String(n), String(n), undefined, [edge('jira', `ABC-${n % 3000}`)], [{ heading: wordAt(n), lineFrom: 1, lineTo: 20, text }])
      }
      const things = Array.from({ length: THINGS }, (_, i): Thing => ({
        id: `entry:${i}`,
        title: `${wordAt(i)} ${wordAt(i + 3)} ${i}`,
        words: `${wordAt(i + 5)} ${wordAt(i + 9)}`,
        at: i,
        edges: [edge('jira', `ABC-${i % 3000}`), edge('endpoint', `/api/${i % 5000}`), edge('host', `site${i % 20}.example.com`)],
      }))
      s.things.putBatch('entry', 'all', things)
      const took = {
        match: best(() => s.things.match(['отче', 'экспо'], undefined, 500)),
        // (nothing found — every row is looked at)
        matchNone: best(() => s.things.match(['нетта'], undefined, 500)),
        ties: best(() => {
          for (let i = 0; i < 20; i++) {
            s.things.holders('host', `site${i}.example.com`, 51)
            s.things.holders('jira', `ABC-${i}`, 51)
          }
          // (the newest of a popular one — only of the thing asked about)
          s.things.holders('host', 'site1.example.com', 200, true)
        }),
        text: best(() => s.kbSearch(kbMatch('отчёт экспорт клиента')!, 40)),
      }
      // the whole question, as the AI asks it: words found, the best one's ties walked
      const files = Array.from({ length: NOTES }, (_, n) => `Папка/Заметка ${n}.md`)
      const graph = new AppGraph({ index: () => s, files: () => files, flush: () => undefined })
      const whole = { find: best(() => graph.find({ query: 'отчёт экспорт' })), related: best(() => graph.related('entry:7')) }
      expect(graph.related('entry:7').length).toBeGreaterThan(0)
      console.info('[speed]', Object.entries(whole).map(([k, v]) => `${k} ${v.toFixed(1)} ms`).join(', '))
      expect(whole.find).toBeLessThan(400 * SLACK)
      expect(whole.related).toBeLessThan(200 * SLACK)
      console.info('[speed]', Object.entries(took).map(([k, v]) => `${k} ${v.toFixed(1)} ms`).join(', '))
      expect(took.match).toBeLessThan(50 * SLACK)
      expect(took.matchNone).toBeLessThan(50 * SLACK)
      expect(took.ties).toBeLessThan(50 * SLACK)
      expect(took.text).toBeLessThan(200 * SLACK)
    } finally {
      s.close()
    }
  })
})

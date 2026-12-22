import type { ContextPart } from '../spec/part'

/** Where the person is in the app (`appContextText` says it in its tag). */
export const part: ContextPart = {
  tag: 'app-context',
  side: 'system',
  order: 100,
  rules: [{ id: 'app.place', when: { surface: 'app' }, text: '<app-context> — где пользователь сейчас; сменит место — придёт новый.' }],
  say: ({ p, s }) => (s.surface === 'app' && p.app ? p.app : ''),
}

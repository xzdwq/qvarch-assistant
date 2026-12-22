/** How anything is said to the model: tagged parts, lists in lines (no imports — every part module uses them). */

/** A part of the context: `<name attrs>` its body `</name>`; nothing in it — nothing said. */
export function tag(name: string, body: string, attrs: Record<string, string | undefined> = {}): string {
  const b = body.trim()
  if (!b) return ''
  const a = Object.entries(attrs)
    .filter((e): e is [string, string] => !!e[1])
    .map(([k, v]) => ` ${k}="${v.replace(/"/g, '&quot;')}"`)
    .join('')
  return `<${name}${a}>\n${b}\n</${name}>`
}
/** A list in lines. */
export const listLines = (items: readonly string[]): string => items.map((i) => `- ${i}`).join('\n')

/** Parts joined: the empty ones left out. */
export const parts = (...p: Array<string | false | 0 | null | undefined>): string => p.filter((x): x is string => !!x).join('\n\n')

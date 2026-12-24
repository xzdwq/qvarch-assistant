/**
 * Values put into a JSON template ("id-{{ x }}", {"n": {{ n }}}) — a request's body: of the HTTP section, of a note's
 * block. A value inside a string literal is escaped (its quotes, line breaks stay the string's), elsewhere it goes as
 * it is (a number, a list, an object).
 */

/** The placeholders (their offsets) that stand inside a string literal of the template. */
function placesInStrings(template: string, placeholder: RegExp): Set<number> {
  const places = new Map([...template.matchAll(placeholder)].map((m) => [m.index, m[0].length]))
  const inside = new Set<number>()
  let inString = false
  for (let i = 0; i < template.length; ) {
    // (a placeholder's own quotes — h["content-type"] — are not the template's)
    const place = places.get(i)
    if (place !== undefined) {
      if (inString) inside.add(i)
      i += place
      continue
    }
    if (inString && template[i] === '\\' && !places.has(i + 1)) {
      i += 2
      continue
    }
    if (template[i] === '"') inString = !inString
    i++
  }
  return inside
}

/** How a value's text goes into a JSON template at a placeholder's offset (`placeholder` — what one looks like there, global). */
export function jsonWriter(template: string, placeholder: RegExp): (value: string, at: number) => string {
  const inside = placesInStrings(template, placeholder)
  return (value, at) => (inside.has(at) ? JSON.stringify(String(value)).slice(1, -1) : value)
}

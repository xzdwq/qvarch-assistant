/**
 * The layer's markup brought to the new frame's in place: only what changed is touched — the elements stay the same
 * (their hover, their scroll, their transitions go on), an attribute or a text changed — only it. Elements are matched
 * by their place (a popover's markup keeps its shape from frame to frame). A field's value is put only where
 * `takes` says so (the field being typed in keeps what is typed); `put` — told of each value put.
 */
export interface FieldValues {
  takes: (el: Element, value: string) => boolean
  put: (el: Element) => void
}
let fields: FieldValues = { takes: () => true, put: () => undefined }
export function morphInto(into: Element, html: string, values: FieldValues): void {
  fields = values
  const t = document.createElement('template')
  t.innerHTML = html
  morphChildren(into, t.content)
}

function morphChildren(from: Node, to: Node): void {
  const a = from.childNodes
  const b = to.childNodes
  for (let i = 0; i < b.length; i++) {
    const want = b[i]
    const have = a[i]
    if (!have) from.appendChild(want.cloneNode(true))
    else if (!sameKind(have, want)) from.replaceChild(want.cloneNode(true), have)
    else if (have instanceof Element) morphElement(have, want as Element)
    else if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue
  }
  while (a.length > b.length) from.removeChild(from.lastChild!)
}
const sameKind = (x: Node, y: Node) => x.nodeType === y.nodeType && (!(x instanceof Element) || x.tagName === (y as Element).tagName)

function morphElement(have: Element, want: Element): void {
  for (const at of [...have.attributes]) if (!want.hasAttribute(at.name)) have.removeAttribute(at.name)
  for (const at of [...want.attributes]) if (have.getAttribute(at.name) !== at.value) have.setAttribute(at.name, at.value)
  // (a field's value: the attribute is only where it starts — the value itself set)
  if (have instanceof HTMLInputElement) {
    setValue(have, want.getAttribute('value') ?? '')
    have.checked = want.hasAttribute('checked')
  } else if (have instanceof HTMLTextAreaElement) return setValue(have, want.textContent ?? '')
  morphChildren(have, want)
  if (have instanceof HTMLSelectElement) {
    const i = [...want.querySelectorAll('option')].findIndex((o) => o.hasAttribute('selected'))
    if (i >= 0 && have.selectedIndex !== i) have.selectedIndex = i
  }
}
function setValue(el: HTMLInputElement | HTMLTextAreaElement, v: string): void {
  if (el.value === v || !fields.takes(el, v)) return
  el.value = v
  fields.put(el)
}

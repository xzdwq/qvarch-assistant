import type { HtmlNode } from '@shared/web/htmlMd'

function nodeOf(n: Node): HtmlNode[] {
  if (n instanceof Text) return [n.data]
  if (!(n instanceof Element)) return []
  return [{ tag: n.localName, attrs: Object.fromEntries([...n.attributes].map((a) => [a.name, a.value])), kids: [...n.childNodes].flatMap(nodeOf) }]
}

/** An HTML text read into plain data (its scripts never run, nothing of it is loaded: the document is not shown). */
export const htmlTree = (html: string): HtmlNode[] => [...new DOMParser().parseFromString(html, 'text/html').body.childNodes].flatMap(nodeOf)

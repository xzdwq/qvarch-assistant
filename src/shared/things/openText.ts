/**
 * A text with its addresses cut to the path: what follows (`?token=…`, `#access_token=…`) and a login before the site
 * may be secret. A word is an address by its look — a site, a path, a template before the mark — or by a `key=` after it.
 */
export const withoutParams = (text: string): string =>
  text
    .replace(/\/\/[^/\s@]*@/g, '//')
    .replace(/\S+/g, (word) => {
      const at = word.search(/[?#&]/)
      if (at < 0) return word
      return /[/.:}]/.test(word.slice(0, at)) || word.includes('=', at) ? word.slice(0, at) : word
    })

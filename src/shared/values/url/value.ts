import { toUrl } from '../../browser/tabs'
import type { ValueType } from '../value'

/** Names of files written alone: not a site («имя.md», «main.ts» — though such domains there are). */
const FILE = /\.(md|ts|tsx|js|mjs|json|vue|py|rb|rs|go|cs|java|kt|php|sql|sh|bat|ps1|txt|log|csv|xml|yml|yaml|html?|css|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|svg|webp|zip|exe|qboard)$/i
const SITE = /^(?:[\p{L}\p{N}_-]+\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/u
const LOCAL = /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:[/?#]\S*)?$/i

/** Something after the site: a page of it, whatever its name ends with. */
const hasPath = (s: string): boolean => /[/?#]/.test(s)

/** A web page's address, with a scheme or without. */
export const value: ValueType = {
  title: 'адрес',
  example: 'https://example.com',
  spotted: true,
  read: (t) => {
    const s = t.trim()
    if (/^https?:\/\/[^\s/]+\S*$/i.test(s)) return s
    if (LOCAL.test(s)) return `http://${s}`
    if (!SITE.test(s) || (FILE.test(s) && !hasPath(s))) return undefined
    const url = toUrl(s)
    return url.endsWith(s) ? url : `https://${s}`
  },
  show: (v) => String(v).replace(/^https?:\/\//i, '').replace(/\/$/, ''),
}

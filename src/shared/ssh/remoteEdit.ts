import { pad2 } from '../timeText'

/** A server's text file opened in the explorer's editor: what may be opened, how it is highlighted, its backup's name. */

/** A file larger than this is not opened for editing (it is brought over and opened by Windows instead). */
export const TEXT_EDIT_MAX = 5 * 1024 * 1024

/** The backup's path: next to the file, `name.backup-YYYY-MM-DD_HH-MM-SS`. */
export function backupPath(path: string, now: Date): string {
  return `${path}.backup-${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}_${pad2(now.getHours())}-${pad2(now.getMinutes())}-${pad2(now.getSeconds())}`
}

/** A whole file is text that the editor gives back byte for byte: no zero byte, valid UTF-8 to its end. */
export function isText(file: Uint8Array): boolean {
  if (file.includes(0)) return false
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(file)
    return true
  } catch {
    return false
  }
}

/** A file's line ends: \n (none too), \r\n on every line, or some of each (a lone \r counts here). */
export const LINE_ENDS = ['lf', 'crlf', 'mixed'] as const
export type LineEnds = (typeof LINE_ENDS)[number]
export function lineEndsOf(text: string): LineEnds {
  if (!text.includes('\r')) return 'lf'
  return /\r(?!\n)|(?<!\r)\n/.test(text) ? 'mixed' : 'crlf'
}
/** A file's text as the editor holds it: \r\n on every line — as \n (given back at saving); mixed ones stay as they are. */
export const toEditor = (text: string, ends: LineEnds) => (ends === 'crlf' ? text.replace(/\r\n/g, '\n') : text)
/** The editor's text as the file keeps it. */
export const fromEditor = (text: string, ends: LineEnds) => (ends === 'crlf' ? text.replace(/\r?\n/g, '\r\n') : text)

/** The editor's highlighting by a file's extension (CodeArea's kinds); by a whole name for the ones without one. */
const BY_EXT: Readonly<Record<string, string>> = {
  yaml: 'yaml',
  yml: 'yaml',
  json: 'json',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  env: 'bash',
  ps1: 'powershell',
  psm1: 'powershell',
  xml: 'xml',
  html: 'html',
  htm: 'html',
  css: 'css',
  sql: 'sql',
  js: 'js',
  mjs: 'js',
  cjs: 'js',
  ts: 'typescript',
  md: 'markdown',
}
const BY_NAME: Readonly<Record<string, string>> = { dockerfile: 'bash', makefile: 'bash', '.bashrc': 'bash', '.profile': 'bash', '.zshrc': 'bash', '.env': 'bash' }
export function editorLang(name: string): string {
  const n = name.toLowerCase()
  if (Object.hasOwn(BY_NAME, n)) return BY_NAME[n]
  const ext = n.includes('.') ? n.slice(n.lastIndexOf('.') + 1) : ''
  return Object.hasOwn(BY_EXT, ext) ? BY_EXT[ext] : 'text'
}

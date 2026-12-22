import { describe, expect, it } from 'vitest'
import { dirLink, dirOfItem, dirsOfProps, DIRS_PROP, withBindingsOf, withDocDirs } from '../../src/shared/agent/docBindings'
import { chatsOfProps, withChatDoc } from '../../src/shared/agent/chatDoc'
import { dirUrl, parseDirLink } from '../../src/shared/notebook/links'
import { isLinkList, propMap, propsOf } from '../../src/shared/notebook/noteProps'

const room = { id: 'room-a', title: 'Проект' }
const WIN = 'C:\\work\\app (new)'
const UNIX = '/home/me/work app'

describe('a folder’s link', () => {
  it('reads back the same path, Windows and Unix ones, brackets and spaces too', () => {
    for (const p of [WIN, UNIX, '\\\\server\\share\\dir', 'D:\\', 'C:\\a%b#c']) expect(parseDirLink(dirUrl(p))).toBe(p)
  })
  it('is one Markdown link: no space or bracket breaks it', () => {
    const l = dirLink(WIN)
    expect(l).toMatch(/^\[app \(new\)\]\(qvarch:\/\/dir\/\S+\)$/)
    expect(dirUrl(WIN)).not.toMatch(/[()\s\\]/)
    expect(isLinkList([l])).toBe(true)
  })
  it('is not some other address', () => {
    expect(parseDirLink('qvarch://chat/abcd')).toBeUndefined()
    expect(parseDirLink('https://x.y')).toBeUndefined()
  })
  it('as an item: the link, the address bare, a path written as is; a word is no folder', () => {
    expect(dirOfItem(dirLink(WIN))).toBe(WIN)
    expect(dirOfItem(dirUrl(UNIX))).toBe(UNIX)
    expect(dirOfItem('C:\\work\\app\\')).toBe('C:\\work\\app')
    expect(dirOfItem('проект')).toBeUndefined()
    expect(dirOfItem('[x](https://a.b)')).toBeUndefined()
  })
})

describe('a note’s folders (dirs): only added to', () => {
  it('makes the properties when there are none, the folders right after the chats', () => {
    const text = withDocDirs(withChatDoc('# Doc\n', room), [WIN, UNIX])
    expect(propsOf(text).map((p) => p.key)).toEqual(['chats', DIRS_PROP])
    expect(dirsOfProps(propMap(text))).toEqual([WIN, UNIX])
    expect(chatsOfProps(propMap(text))).toEqual(['room-a'])
    expect(text).toContain('# Doc')
  })
  it('writes no folder twice: any case, any separators, a path the person wrote as is', () => {
    const once = withDocDirs('---\ndirs:\n  - c:/WORK/app (new)\n---\n', [WIN])
    expect(once).toBe('---\ndirs:\n  - c:/WORK/app (new)\n---\n')
    const twice = withDocDirs(withDocDirs('', [UNIX]), [UNIX, UNIX])
    expect(dirsOfProps(propMap(twice))).toEqual([UNIX])
  })
  it('keeps every other property and item as they were', () => {
    const text = '---\nstatus: draft # mine\ndirs:\n  - заметка себе\n---\nbody'
    const next = withDocDirs(text, [WIN])
    expect(propMap(next).status).toBe('draft')
    expect(propMap(next)[DIRS_PROP]).toEqual(['заметка себе', dirLink(WIN)])
    expect(next.endsWith('---\nbody')).toBe(true)
  })
  it('makes one line of text a list with it; leaves a value of another kind alone', () => {
    expect(propMap(withDocDirs('---\ndirs: D:\\x\n---\n', [WIN]))[DIRS_PROP]).toEqual(['D:\\x', dirLink(WIN)])
    const num = '---\ndirs: 5\n---\n'
    expect(withDocDirs(num, [WIN])).toBe(num)
  })
  it('no folder — the text as it is', () => {
    expect(withDocDirs('# x', [])).toBe('# x')
    expect(withDocDirs('# x', ['  '])).toBe('# x')
  })
})

describe('a note written anew whole: its bindings kept', () => {
  const bound = withDocDirs(withChatDoc('---\nstatus: draft\n---\n# Old\n', room), [WIN])
  it('puts back the chats and folders the new text left out', () => {
    const next = withBindingsOf(bound, '# New\n')
    expect(chatsOfProps(propMap(next))).toEqual(['room-a'])
    expect(dirsOfProps(propMap(next))).toEqual([WIN])
    expect(propsOf(next).map((p) => p.key)).toEqual(['chats', DIRS_PROP])
    expect(next).toContain('# New')
  })
  it('keeps what the new text has and adds only what is missing', () => {
    const other = withChatDoc('---\nstatus: done\n---\n# New\n', { id: 'room-b', title: 'Другой' })
    const next = withBindingsOf(bound, other)
    expect(chatsOfProps(propMap(next))).toEqual(['room-b', 'room-a'])
    expect(propMap(next).status).toBe('done')
  })
  it('the text that kept them — as written', () => {
    expect(withBindingsOf(bound, bound)).toBe(bound)
  })
  it('does not bring back a plain item the writer dropped', () => {
    const before = '---\ndirs:\n  - заметка себе\n---\n'
    expect(withBindingsOf(before, '# x')).toBe('# x')
  })
})

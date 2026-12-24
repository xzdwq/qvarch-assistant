import { describe, expect, it } from 'vitest'
import { listDir, removePath } from '../../src/main/ssh/sftpService'
import { DENIED, fakeSftp, LINK_TO } from './fakeSftp'

describe('a server\'s folder listed and removed', () => {
  it('names with a backslash are the server\'s own: nothing outside the folder is removed', async () => {
    const f = fakeSftp({ x: { 'conf\\app.yml': 'a', '..\\keep': 'b', conf: { 'app.yml': 'c' } }, keep: 'd' })
    expect((await listDir(f.sftp, '/x')).entries.map((e) => e.path).sort()).toEqual(['/x/..\\keep', '/x/conf', '/x/conf\\app.yml'])
    await removePath(f.sftp, '/x/conf\\app.yml')
    expect(f.removed).toEqual(['/x/conf\\app.yml'])
    await removePath(f.sftp, '/x/..\\keep')
    expect(f.removed.at(-1)).toBe('/x/..\\keep')
    await removePath(f.sftp, '/x')
    expect(f.removed).not.toContain('/keep')
    expect(f.removed.at(-1)).toBe('/x')
  })
  it('«.» and «..» a server lists are left alone; a path going up is refused', async () => {
    const f = fakeSftp({ x: { '.': 'self', '..': 'up', a: 'a' } })
    expect((await listDir(f.sftp, '/x')).entries.map((e) => e.name)).toEqual(['a'])
    await removePath(f.sftp, '/x')
    expect(f.removed).toEqual(['/x/a', '/x'])
    await expect(removePath(f.sftp, '/x/../keep')).rejects.toThrow('Недопустимый путь')
    await expect(removePath(f.sftp, '/')).rejects.toThrow('Корень')
  })
  it('a folder with a lot in it: files several at once, a link — itself, the folder last', async () => {
    const files = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`f${i}`, 'x']))
    const f = fakeSftp({ big: { ...files, sub: { deep: 'y' }, link: LINK_TO } })
    await removePath(f.sftp, '/big')
    expect(f.removed).toHaveLength(64)
    expect(f.removed).toContain('/big/link')
    expect(f.removed.slice(-3)).toEqual(['/big/sub/deep', '/big/sub', '/big'])
    expect(f.seen.most).toBeGreaterThan(4)
    expect(f.seen.most).toBeLessThanOrEqual(16)
  })
  it('a failure says the path it failed at', async () => {
    const f = fakeSftp({ x: { a: 'a', priv: DENIED } })
    await expect(removePath(f.sftp, '/x')).rejects.toThrow(/^\/x\/priv: /)
    expect(f.removed).not.toContain('/x')
  })
})

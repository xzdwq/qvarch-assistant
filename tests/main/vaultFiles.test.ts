import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { VaultFiles } from '../../src/main/vault/vaultFiles'
import { isGoneError } from '../../src/shared/vault'
import { testDir } from '../testTemp'

describe('vault files: a note written in place', () => {
  it('writes the text and leaves nothing beside it', () => {
    const root = testDir('vault-')
    const files = new VaultFiles(root)
    files.write('Заметка.md', 'один')
    files.write('Заметка.md', 'два')
    expect(readFileSync(join(root, 'Заметка.md'), 'utf8')).toBe('два')
    expect(existsSync(join(root, 'Заметка.md.tmp'))).toBe(false)
  })
  it('a file with \\r\\n is read with \\n, and reading does not rewrite it', () => {
    const root = testDir('vault-')
    const files = new VaultFiles(root)
    writeFileSync(join(root, 'Заметка.md'), 'один\r\nдва')
    expect(files.read('Заметка.md')).toBe('один\nдва')
    expect(readFileSync(join(root, 'Заметка.md'), 'utf8')).toBe('один\r\nдва')
  })
  it('changed outside, then put back to our own save: a change again', () => {
    const root = testDir('vault-')
    const files = new VaultFiles(root)
    files.write('Заметка.md', 'один')
    expect(files.isOwnText('Заметка.md')).toBe(true)
    writeFileSync(join(root, 'Заметка.md'), 'другое')
    expect(files.isOwnText('Заметка.md')).toBe(false)
    // (what the watcher does with a change it tells of)
    files.forget('Заметка.md')
    writeFileSync(join(root, 'Заметка.md'), 'один')
    expect(files.isOwnText('Заметка.md')).toBe(false)
  })
  it('another text than the one a save is made over is told, before anyone watched it change', () => {
    const root = testDir('vault-')
    const files = new VaultFiles(root)
    files.write('Заметка.md', 'один')
    expect(files.changedSince('Заметка.md', 'один')).toBeUndefined()
    writeFileSync(join(root, 'Заметка.md'), 'другое снаружи')
    expect(files.changedSince('Заметка.md', 'один')).toBe('другое снаружи')
    // (gone: nothing to bring together — the save makes it again)
    expect(files.changedSince('Нет такой.md', 'один')).toBeUndefined()
  })
  it('a file that is gone and one that cannot be read are told apart', () => {
    const root = testDir('vault-')
    const files = new VaultFiles(root)
    mkdirSync(join(root, 'Папка.md'))
    const why = (rel: string) => {
      try {
        files.read(rel)
      } catch (e) {
        // (as it comes to the window)
        return isGoneError(new Error(`Error invoking remote method 'qa:vaultRead': ${String(e)}`))
      }
      return undefined
    }
    expect(why('Нет такой.md')).toBe(true)
    expect(why('Папка.md')).toBe(false)
  })
  it('a save cut short in place: the next read puts the text being saved back', () => {
    const root = testDir('vault-')
    const files = new VaultFiles(root)
    files.write('Заметка.md', 'старый текст')
    // what a crash leaves: the whole new text beside, the note itself cut
    writeFileSync(join(root, 'Заметка.md.tmp'), 'новый текст целиком')
    writeFileSync(join(root, 'Заметка.md'), 'новый те')
    files.forget('Заметка.md')
    expect(files.read('Заметка.md')).toBe('новый текст целиком')
    expect(readFileSync(join(root, 'Заметка.md'), 'utf8')).toBe('новый текст целиком')
    expect(existsSync(join(root, 'Заметка.md.tmp'))).toBe(false)
  })
})

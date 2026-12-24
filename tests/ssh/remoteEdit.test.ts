import { describe, expect, it } from 'vitest'
import { backupPath, editorLang, fromEditor, isText, lineEndsOf, TEXT_EDIT_MAX, toEditor } from '../../src/shared/ssh/remoteEdit'

describe('a server\'s text file edited in place', () => {
  it('the backup sits next to it, named by the moment', () => {
    expect(backupPath('/etc/app/config.yaml', new Date(2026, 10, 7, 9, 5, 3))).toBe('/etc/app/config.yaml.backup-2026-11-07_09-05-03')
  })
  it('text is told from binary: no zero bytes, valid UTF-8 (Cyrillic too)', () => {
    expect(isText(new TextEncoder().encode('key: значение\nport: 8080\n'))).toBe(true)
    expect(isText(new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x01]))).toBe(false)
    expect(isText(new Uint8Array([0xff, 0xfe, 0xfd]))).toBe(false)
    expect(isText(new Uint8Array([]))).toBe(true)
  })
  it('the whole file is judged: one byte of another encoding far from its start — not text', () => {
    const start = Buffer.from('a=1\n'.repeat(5000))
    expect(isText(Buffer.concat([start, Buffer.from('# привет\n')]))).toBe(true)
    expect(isText(Buffer.concat([start, Buffer.from([0x23, 0xcf, 0xf0, 0x0a])]))).toBe(false)
    expect(isText(Buffer.concat([start, Buffer.from([0])]))).toBe(false)
  })
  it('the line ends go back as they were', () => {
    const back = (t: string) => fromEditor(toEditor(t, lineEndsOf(t)), lineEndsOf(t))
    expect(lineEndsOf('a\nb')).toBe('lf')
    expect(lineEndsOf('a\r\nb\r\n')).toBe('crlf')
    expect(lineEndsOf('a\r\nb\n')).toBe('mixed')
    expect(lineEndsOf('a\rb\r\n')).toBe('mixed')
    expect(toEditor('a\r\nb\r\n', 'crlf')).toBe('a\nb\n')
    for (const t of ['', 'a', 'a\nb\n', 'a\r\nb\r\n', 'a\r\nb\nc\r']) expect(back(t)).toBe(t)
    // a line added in the editor gets the file's end
    expect(fromEditor('a\nnew\nb\n', 'crlf')).toBe('a\r\nnew\r\nb\r\n')
  })
  it('the highlighting by the file\'s name', () => {
    expect(editorLang('docker-compose.yml')).toBe('yaml')
    expect(editorLang('package.JSON')).toBe('json')
    expect(editorLang('deploy.sh')).toBe('bash')
    expect(editorLang('.bashrc')).toBe('bash')
    expect(editorLang('nginx.conf')).toBe('text')
    expect(editorLang('Dockerfile')).toBe('bash')
    expect(editorLang('app.ps1')).toBe('powershell')
  })
  it('files over the limit are not opened for editing', () => {
    expect(TEXT_EDIT_MAX).toBe(5 * 1024 * 1024)
  })
})

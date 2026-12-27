import { openAsBlob, statSync } from 'node:fs'
import { basename } from 'node:path'
import { mimeOfFile } from '../../shared/httpAnswer'
import type { BodyFile } from '../../shared/http'

/** The files a request sends, by their paths: read as they go out (a big one is not held in memory). */
export async function openBodyFiles(paths: readonly string[]): Promise<Map<string, BodyFile>> {
  const out = new Map<string, BodyFile>()
  for (const path of paths) {
    if (!path.trim()) throw new Error('В теле запроса не выбран файл')
    if (!statSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error(`Файл не найден: ${path}`)
    out.set(path, { name: basename(path), data: await openAsBlob(path, { type: mimeOfFile(path) }) })
  }
  return out
}

import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { AGENT_RULE_DIRS, keptRules, RULES_MAX, rulesToRead, type AgentRuleFile, type PlaceRule, type PlaceRuleDir, type PlaceRules } from '../../shared/agent/placeRules'

/** A rule file larger than this is not read whole (only its start is given anyway). */
const READ_MAX = 256 * 1024

/** A file's text, if it is there and a file (unreadable — none). */
async function textOf(file: string): Promise<string | undefined> {
  try {
    const s = await stat(file)
    if (!s.isFile()) return undefined
    const buf = await readFile(file)
    return buf.subarray(0, READ_MAX).toString('utf8')
  } catch {
    return undefined
  }
}
/** A rule folder's files (its .md / .mdc ones, sorted), if it is there. */
async function filesIn(dir: string): Promise<string[]> {
  try {
    const all = await readdir(dir, { withFileTypes: true })
    return all
      .filter((d) => d.isFile() && /\.(md|mdc)$/i.test(d.name))
      .map((d) => d.name)
      .sort()
      .slice(0, RULES_MAX.dirFiles)
  } catch {
    return []
  }
}

/** The rules for AI agents in the chat's folders, but the files its AI reads by itself (`own`). */
export async function readPlaceRules(places: readonly string[], own: readonly AgentRuleFile[]): Promise<PlaceRules> {
  const wanted = rulesToRead(own)
  const found: PlaceRule[] = []
  const dirs: PlaceRuleDir[] = []
  for (const place of places) {
    for (const file of wanted) {
      const text = await textOf(join(place, file))
      if (text !== undefined) found.push({ place, file, text })
    }
    for (const dir of AGENT_RULE_DIRS) {
      const files = await filesIn(join(place, dir))
      if (files.length) dirs.push({ place, dir, files })
    }
  }
  return { files: keptRules(found), dirs }
}

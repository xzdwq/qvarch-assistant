import type { Ref } from 'vue'
import { isRunnableKind } from '@nb/blocks/specs'
import { TEXT_VALUE_SOURCES, TRIGGER_NAME, type BlockInfo } from '@nb/domain/blockInfo'
import { loopAt } from '@nb/domain/loop'
import { blockRunKey, fencedBlocksOf } from '@nb/domain/noteBlocks'
import { noteParseOf } from '@nb/domain/noteParse'
import { noteRun } from '@nb/engine'
import { doc } from '@nb/workspace/noteDocs'
import type { RunOnSetting } from './blockSettings'

/** The names a note's runs give: its runnable blocks', then what code set or gathered (never its data and tables — they do not run; nor what the block `own` gives itself). */
function givenNames(path: string, own: string): string[] {
  const blocks = fencedBlocksOf(doc(path).text).flatMap((b) => (isRunnableKind(b.kind) && !b.info.lib && b.info.name ? [b.info.name] : []))
  const values = Object.entries(noteRun(path).ctx).flatMap(([name, v]) => (TEXT_VALUE_SOURCES.has(v.from) || name === TRIGGER_NAME || v.block === own ? [] : [name]))
  return [...new Set([...blocks, ...values])]
}

/** What a block is run by (`on=`), read and written in its info line. */
export function runOnSetting(fence: { info: Ref<BlockInfo>; body: Ref<string>; patchInfo(p: Partial<BlockInfo>): void }, at: { path: string; line: number }): RunOnSetting {
  return {
    names: fence.info.value.on ?? [],
    set: (names) => fence.patchInfo({ on: names.length ? [...names] : undefined }),
    offered() {
      const words = new Set(fence.body.value.match(/[A-Za-z_$][\w$]*/g))
      const own = fence.info.value.name
      return givenNames(at.path, blockRunKey(own, '', at.line, fence.info.value.id))
        .filter((n) => n !== own)
        .map((name) => ({ name, used: words.has(name) }))
        .sort((a, b) => Number(b.used) - Number(a.used))
    },
    get inLoop() {
      return !!loopAt(noteParseOf(doc(at.path).text).loops, at.line)
    },
  }
}

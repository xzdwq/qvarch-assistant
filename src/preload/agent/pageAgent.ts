import type { PageAgentAnswer, PageAgentCmd, PageAgentOp } from '../../shared/browser/pageAgent'
import { onMain, sendMain } from '../pageIpc'
import { readEach, readPage } from './pageRead'
import { scrollPage } from './pageScroll'
import { focusOn, targetOf } from './pageTarget'
import { changesSince, markPage, waitFor } from './pageWatch'

/** An AI agent's commands to this page, each answered by its part (what went wrong — said as the answer). */
type Answer<O extends PageAgentOp> = (cmd: Extract<PageAgentCmd, { op: O }>) => PageAgentAnswer<O> | Promise<PageAgentAnswer<O>>
const ANSWER: { [O in PageAgentOp]: Answer<O> } = {
  here: () => ({ ok: true }),
  read: (c) => (c.each ? readEach(c.each, c.within) : readPage(c.within)),
  target: (c) => targetOf(c.locator),
  focus: (c) => focusOn(c.locator, c.choose, c.keep),
  mark: (c) => markPage(c.id),
  changes: (c) => changesSince(c.id, c.quietMs, c.maxMs, c.target),
  scroll: (c) => scrollPage(c.locator, c.to),
  wait: (c) => waitFor(c),
}

async function answer(cmd: PageAgentCmd): Promise<unknown> {
  try {
    return await (ANSWER[cmd.op] as (c: PageAgentCmd) => unknown)(cmd)
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

onMain('agentCmd', (id, cmd) => void answer(cmd).then((a) => sendMain('agentReply', id, a)))

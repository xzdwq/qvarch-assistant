import { computed } from 'vue'
import { aiPulse, type PulseTurn, type PulseWait } from '@shared/agent/aiPulse'
import { harnessWantsPerson } from '@shared/agent/harness/docSignals'
import { turnStatusText } from '@shared/agent/steer'
import { agentSteps, agentWork } from '../agentTurns'
import { chatRooms, roomOf } from '../chat'
import { harnessRunOf } from '../harness/harnessDriver'
import { approvalsIn } from './approvals'

/** What every chat's AI waits for and does now — the status bar's light. */
export const aiPulseNow = computed(() => {
  const waits: PulseWait[] = []
  for (const r of chatRooms.value) {
    const run = harnessRunOf(r.id)
    const why = approvalsIn(r.id).length ? 'разрешить шаг' : run && harnessWantsPerson(run) ? 'ответить по плану' : ''
    if (why) waits.push({ room: r.id, title: r.title, why })
  }
  const turns: PulseTurn[] = [...agentWork.value.values()].map((w) => ({ room: w.room, title: roomOf(w.room)?.title ?? 'чат', agent: w.name, doing: turnStatusText(agentSteps.value.get(w.turn)) }))
  return aiPulse(waits, turns)
})

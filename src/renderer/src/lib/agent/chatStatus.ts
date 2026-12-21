import { computed } from 'vue'
import { chatStatusOf, statusCounts, type ChatStatus } from '@shared/agent/chatStatus'
import { harnessWantsPerson } from '@shared/agent/harness/docSignals'
import { unreadOf, type ChatRoom } from '@shared/transport/chat'
import { roomsAtWork } from '../agentTurns'
import { chatRooms } from '../chat'
import { harnessRunOf } from '../harness/harnessDriver'
import { approvalsIn } from './approvals'

/** A chat's status now: waiting for the person, an agent at work, news, nothing. */
export function chatStatus(room: ChatRoom): ChatStatus {
  const run = harnessRunOf(room.id)
  return chatStatusOf({ approvals: approvalsIn(room.id).length, harnessWaits: !!run && harnessWantsPerson(run), working: roomsAtWork.value.has(room.id), unread: unreadOf(room) })
}

/** Every chat's status counted (the logo's badge: the person needed, the agents at work). */
export const chatAttention = computed(() => statusCounts(chatRooms.value.map(chatStatus)))

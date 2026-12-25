import { onScopeDispose, shallowRef, watch } from 'vue'
import type { AgentWorking } from '@shared/agent/steer'
import { nextWorkOrb, ORB_HOLD_MS, ORB_TURN_MS, workOrbPhase, type WorkOrbPhase, type WorkOrbState } from '@shared/agent/workOrb'

/** The orb shown while an agent works (none — nobody does): changed with its step, and by itself while a step lasts. */
export function useWorkOrb(working: () => AgentWorking | undefined) {
  const orb = shallowRef<{ phase: WorkOrbPhase; state: WorkOrbState }>()
  let since = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const phaseNow = (): WorkOrbPhase | undefined => {
    const w = working()
    return w && workOrbPhase(w)
  }
  function turn(): void {
    clearTimeout(timer)
    const phase = phaseNow()
    if (!phase) return void (orb.value = undefined)
    orb.value = { phase, state: nextWorkOrb(phase, orb.value?.state) }
    since = Date.now()
    timer = setTimeout(turn, ORB_TURN_MS)
  }
  watch(
    phaseNow,
    (phase) => {
      // (over or just begun — at once; another step — once the one shown has had its least time)
      if (!phase || !orb.value) return turn()
      clearTimeout(timer)
      const shown = Date.now() - since
      timer = setTimeout(turn, phase === orb.value.phase ? Math.max(0, ORB_TURN_MS - shown) : Math.max(0, ORB_HOLD_MS - shown))
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(timer))
  return orb
}

import { computed, onScopeDispose, ref, shallowRef, type Ref } from 'vue'
import type { Plan } from '@shared/actions/action'
import { doneText, planRisk, withoutWords } from '@shared/actions/plan'
import { remoteError } from '@shared/remoteError'
import { withoutRecent, withRecent } from '@shared/search/recent'
import type { SearchLabel, SearchPick } from '@shared/search/rows'
import { thingId } from '@shared/things/thing'
import { appAction } from './actions/appActions'
import { doPlan } from './actions/doActions'
import { openFeature } from './features/featureViews'
import { openThing } from './things/thingViews'

/** What is picked: a row, or a variant in it. */
export interface Picked {
  key: string
  pick: SearchPick
  label?: SearchLabel
}

/** What picking does: opens, holds the search, does a chain; what it came to is said in the line. */
export function useSearchPicks(o: { recent: Ref<string[]>; addLabel: (l: SearchLabel) => void; fold: (key: string) => void; renew: () => Promise<void>; done: () => void }) {
  const { recent, addLabel, done } = o
  /** What went wrong, what was done (till the words change). */
  const wrong = ref('')
  const said = ref('')
  /** A chain that may do harm, waiting to be confirmed. */
  const unsure = shallowRef<Plan>()
  /** The chain going on now. */
  const going = shallowRef<AbortController>()
  /** The line is closed: what was still waited for opens nothing. */
  let left = false
  onScopeDispose(() => (left = true))

  function clear(): void {
    wrong.value = ''
    said.value = ''
    unsure.value = undefined
  }
  async function doChain(plan: Plan, sure: boolean): Promise<void> {
    if (!sure && planRisk(plan, appAction) === 'risky') return void (unsure.value = plan)
    clear()
    const now = (going.value = new AbortController())
    try {
      const r = await doPlan(plan, 'person', now.signal)
      const words = doneText(r, plan, appAction)
      if (r.failed) return void (wrong.value = words)
      if (plan.length === 1) recent.value = withRecent(recent.value, thingId('action', plan[0].do))
      const last = appAction(plan[plan.length - 1].do)
      if (!last?.stays) return void (left || done())
      // (what was made by words is made: Enter again makes no second one)
      if (withoutWords(plan, appAction) !== plan) await o.renew()
      said.value = words
    } finally {
      going.value = undefined
    }
  }
  const PICK: { [K in SearchPick['do']]: (p: Extract<SearchPick, { do: K }>, of: Picked) => unknown } = {
    feature: ({ id }) => {
      recent.value = withRecent(recent.value, id)
      done()
      openFeature(id)
    },
    thing: async ({ hit }, of) => {
      // (found a moment ago, remembered since yesterday — it may be gone)
      const { things } = await window.qa.appKnown([hit.id])
      if (left) return
      if (things.length) {
        // (no screen of its own — what is tied to it)
        if ((await openThing(hit)) === false) return of.label && addLabel(of.label)
        recent.value = withRecent(recent.value, hit.id)
        return done()
      }
      recent.value = withoutRecent(recent.value, hit.id)
      wrong.value = `«${hit.title}» уже нет`
    },
    label: (_p, of) => of.label && addLabel(of.label),
    plan: ({ plan, sure }) => doChain(plan, !!sure),
    fold: (_p, of) => o.fold(of.key),
  }
  async function pick(of: Picked | undefined): Promise<void> {
    // (Enter pressed again while a chain goes on — not twice)
    if (!of || left || going.value) return
    try {
      await (PICK[of.pick.do] as (p: SearchPick, x: Picked) => unknown)(of.pick, of)
    } catch (e) {
      wrong.value = remoteError(e)
    }
  }
  return {
    pick,
    clear,
    wrong,
    said,
    unsure,
    busy: computed(() => !!going.value),
    /** What goes on is stopped, what waits for a yes — given up; nothing such — false. */
    stop: (): boolean => {
      const had = !!going.value || !!unsure.value
      going.value?.abort()
      unsure.value = undefined
      return had
    },
  }
}
